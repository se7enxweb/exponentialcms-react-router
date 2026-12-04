/**
 * Queries in loaders of React Router 7 (framework mode) and Remix: the data, and the headers that tag the page for the
 * CDN or keep a draft private.
 */

import { PREVIEW_COOKIE, makePrivate, previewTokenFromRequest, readCookie, type CdnName, type ExponentialClient, type TypedDocument } from '@exponentialcms/client';
import { tagHeaders } from './headers.js';

/**
 * What the helpers read of React Router's `LoaderFunctionArgs` / `ActionFunctionArgs` (and Remix's): the
 * `request`, and optionally `params` and `context`. The type is structural, so this package imports nothing of
 * react-router: pass the loader's own argument as it is, or `{ request }`.
 *
 * @example
 * ```ts
 * import type { LoaderArgsLike } from '@exponentialcms/react-router';
 *
 * const args: LoaderArgsLike = { request: new Request('https://www.example.com/news'), params: { '*': 'news' } };
 * ```
 */
export interface LoaderArgsLike {
  request: Request;
  params?: Record<string, string | undefined>;
  context?: unknown;
}

/**
 * The options of {@link exponentialLoaderQuery}: which CDN tag header to write and with which prefix, the
 * preview cookie and draft document, what to do when the tags do not fit, and whether public answers vary on cookies.
 *
 * @example
 * ```ts
 * import type { LoaderQueryOptions } from '@exponentialcms/react-router';
 *
 * const options: LoaderQueryOptions = {
 *   cdn: 'cloudflare',
 *   prefix: 'blog-',
 *   previewCookie: 'exp_preview',
 *   previewDocument: 'query ($alias: String!, $token: String!) { preview(token: $token) { name } }',
 *   overflowCacheControl: 'public, max-age=60',
 *   varyOnCookie: false,
 *   signal: AbortSignal.timeout(5_000),
 * };
 * ```
 */
export interface LoaderQueryOptions<TPreviewVariables extends Record<string, unknown> = Record<string, unknown>> {
  /** The CDN whose tag header is written (default exponential: X-Exponential-Cache-Tags; cloudflare: Cache-Tag). */
  cdn?: CdnName;
  /** Put in front of every tag (several sites in one CDN zone). */
  prefix?: string;
  /** The preview cookie (default exp_preview). */
  previewCookie?: string;
  /**
   * The document that reads the draft while the preview cookie is there; it gets the variables plus `token`. Without
   * it, a preview request runs the normal document (still private, no-store).
   */
  previewDocument?: TypedDocument<unknown, TPreviewVariables> | string;
  /**
   * Cache-Control when the tags do not fit into one header (default no-store: nothing caches a page a purge cannot
   * reach). Give e.g. 'public, max-age=60' only if a minute of stale content is acceptable.
   */
  overflowCacheControl?: string;
  /**
   * Add Vary: Cookie to public answers too (default false). Previews always get it. Vary: Cookie keeps a browser or
   * proxy from answering a preview request with a stored public page, but splits a shared cache by every cookie;
   * most CDNs ignore it and need a rule that bypasses the cache for the preview cookie instead.
   */
  varyOnCookie?: boolean;
  /**
   * Cancels the query (default: the loader's `request.signal`, so a visitor who leaves or a navigation that is
   * replaced stops the request). A cancelled query throws the client's `ExponentialAbortError`.
   */
  signal?: AbortSignal;
}

/**
 * What {@link exponentialLoaderQuery} returns: the data, the headers of the page (return them from the route's
 * `headers` export, merged with {@link mergeHeaders}), the purge tags (empty for a preview), and whether the request
 * was a preview.
 *
 * @example
 * ```ts
 * import { exponentialLoaderQuery, type LoaderQueryResult } from '@exponentialcms/react-router';
 *
 * const page: LoaderQueryResult<{ node: { name: string } | null }> = await exponentialLoaderQuery(
 *   { request },
 *   client,
 *   'query ($alias: String!) { node(urlAlias: $alias) { name } }',
 *   { alias: 'news' },
 * );
 * if (page.preview) console.log('a draft, sent private');
 * else console.log('tagged with', page.cacheTags.join(' '));
 * ```
 */
export interface LoaderQueryResult<TData> {
  data: TData;
  /** Return them from the route's `headers` export (see mergeHeaders). */
  headers: Headers;
  /** The purge tags of the answer (none for a preview). */
  cacheTags: string[];
  /** True when the request carried the preview cookie. */
  preview: boolean;
}

/**
 * Runs a query for a loader and returns its data with the headers of the page.
 *
 * - Without the preview cookie: the purge tags of the answer go into the tag header of the CDN (`cdn`, default
 *   `exponential`: `X-Exponential-Cache-Tags`), each with `prefix`. Tags that do not fit one header give no tag header
 *   and `Cache-Control: no-store` (or `overflowCacheControl`). `varyOnCookie` adds `Vary: Cookie`.
 * - With the preview cookie (present at all, `previewCookie`, default `exp_preview`): the answer is private
 *   (`private, no-store`, no tag or CDN cache header, `Vary: Cookie`), `cacheTags` is empty and `preview` is true. When
 *   the cookie holds a well-formed token and `previewDocument` is given, that document runs with the variables plus
 *   `token`; otherwise the normal document runs.
 * - The visitor's cookies never go to the API: the client sends only its own credentials.
 * - The query gets the loader's `request.signal` (or `signal`): a visitor who leaves cancels it.
 *
 * Errors of the client (`ExponentialError` and its subclasses) are not caught: let them reach your error boundary, or
 * catch them in the loader.
 *
 * @param args - The loader's argument (only `request` is read).
 * @param client - A client of the site (anything with `execute`).
 * @param document - The query.
 * @param variables - Its variables.
 * @param options - See {@link LoaderQueryOptions}.
 *
 * @example
 * ```ts
 * import { data } from 'react-router';
 * import { exponentialLoaderQuery } from '@exponentialcms/react-router';
 *
 * const PAGE = 'query ($alias: String!) { node(urlAlias: $alias) { name } }';
 * const DRAFT = 'query ($alias: String!, $token: String!) { preview(token: $token) { name } }';
 *
 * // import type { Route } from './+types/$';   (React Router's typegen)
 * export async function loader({ request, params }: Route.LoaderArgs) {
 *   const page = await exponentialLoaderQuery<{ node: { name: string } | null }>({ request }, client, PAGE, { alias: params['*'] ?? '' }, {
 *     cdn: 'cloudflare',
 *     previewDocument: DRAFT,
 *   });
 *   if (!page.data.node) throw data(null, { status: 404, headers: page.headers });
 *   return data(page.data, { headers: page.headers });
 * }
 * ```
 */
export async function exponentialLoaderQuery<TData = unknown, TVariables extends Record<string, unknown> = Record<string, unknown>>(
  args: LoaderArgsLike,
  client: Pick<ExponentialClient, 'execute'>,
  document: TypedDocument<TData, TVariables> | string,
  variables?: TVariables,
  options: LoaderQueryOptions = {},
): Promise<LoaderQueryResult<TData>> {
  const signal = options.signal ?? args.request.signal;
  const cookieName = options.previewCookie ?? PREVIEW_COOKIE;
  const cookiePresent = readCookie(args.request.headers.get('Cookie'), cookieName) !== undefined;
  if (cookiePresent) {
    const token = previewTokenFromRequest(args.request, cookieName);
    const result =
      token !== undefined && options.previewDocument !== undefined
        ? await client.execute<TData>(options.previewDocument as string, { ...(variables ?? {}), token }, { signal })
        : await client.execute<TData, TVariables>(document, variables, { signal });
    const headers = new Headers();
    makePrivate(headers);
    return { data: result.data, headers, cacheTags: [], preview: true };
  }
  const result = await client.execute<TData, TVariables>(document, variables, { signal });
  const headers = tagHeaders(result.cacheTags, options.cdn ?? 'exponential', options.prefix ?? '', options.overflowCacheControl);
  if (options.varyOnCookie) headers.append('Vary', 'Cookie');
  return {
    data: result.data,
    headers,
    cacheTags: result.cacheTags,
    preview: false,
  };
}
