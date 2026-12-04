/**
 * Queries in loaders of React Router 7 (framework mode) and Remix: the data, and the headers that tag the page for the
 * CDN or keep a draft private.
 */

import { PREVIEW_COOKIE, makePrivate, previewTokenFromRequest, readCookie, type CdnName, type ExponentialClient, type TypedDocument } from '@exponentialcms/client';
import { tagHeaders } from './headers.js';

/** What the helpers read of LoaderFunctionArgs / ActionFunctionArgs (structural: no import of react-router). */
export interface LoaderArgsLike {
  request: Request;
  params?: Record<string, string | undefined>;
  context?: unknown;
}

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
}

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
 * Runs a query for a loader and returns its data with the headers of the page: the purge tags in the tag header of
 * the CDN, or, with the preview cookie, a private answer (private, no-store, no tag or CDN cache header, Vary: Cookie)
 * and the draft (`previewDocument` with the token). The visitor's cookies never go to the API.
 *
 *   export async function loader({ request, params }: Route.LoaderArgs) {
 *     const page = await exponentialLoaderQuery({ request }, client, PAGE, { alias: params['*'] ?? '' }, {
 *       cdn: 'cloudflare', previewDocument: PREVIEW,
 *     });
 *     return data(page.data, { headers: page.headers });   // data() of react-router
 *   }
 */
export async function exponentialLoaderQuery<TData = unknown, TVariables extends Record<string, unknown> = Record<string, unknown>>(
  args: LoaderArgsLike,
  client: Pick<ExponentialClient, 'execute'>,
  document: TypedDocument<TData, TVariables> | string,
  variables?: TVariables,
  options: LoaderQueryOptions = {},
): Promise<LoaderQueryResult<TData>> {
  const cookieName = options.previewCookie ?? PREVIEW_COOKIE;
  const cookiePresent = readCookie(args.request.headers.get('Cookie'), cookieName) !== undefined;
  if (cookiePresent) {
    const token = previewTokenFromRequest(args.request, cookieName);
    const result =
      token !== undefined && options.previewDocument !== undefined
        ? await client.execute<TData>(options.previewDocument as string, { ...(variables ?? {}), token })
        : await client.execute<TData, TVariables>(document, variables);
    const headers = new Headers();
    makePrivate(headers);
    return { data: result.data, headers, cacheTags: [], preview: true };
  }
  const result = await client.execute<TData, TVariables>(document, variables);
  const headers = tagHeaders(result.cacheTags, options.cdn ?? 'exponential', options.prefix ?? '', options.overflowCacheControl);
  if (options.varyOnCookie) headers.append('Vary', 'Cookie');
  return {
    data: result.data,
    headers,
    cacheTags: result.cacheTags,
    preview: false,
  };
}
