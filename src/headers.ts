/**
 * Cache headers of loaders and routes: the purge tags of a page in the header of the CDN, drafts kept private, and the
 * merge of the headers of several loaders and parent routes by the strictest rule.
 */

import {
  CDN_CACHE_CONTROL_HEADERS,
  CDN_TAG_HEADERS,
  CacheTagOverflowError,
  applyCacheTags,
  cdnCacheTagHeaders,
  isPrivateCacheControl,
  makePrivate,
  type CdnName,
} from '@exponentialcms/client';

/** The tag header of each CDN. */
const TAG_HEADERS: { name: string; cdn: CdnName }[] = [
  { name: 'Cache-Tag', cdn: 'cloudflare' },
  { name: 'Surrogate-Key', cdn: 'fastly' },
  { name: 'Netlify-Cache-Tag', cdn: 'netlify' },
  { name: 'Edge-Cache-Tag', cdn: 'akamai' },
  { name: 'X-Exponential-Cache-Tags', cdn: 'exponential' },
];

/**
 * The name of the tag header of a CDN: `Cache-Tag` (cloudflare), `Surrogate-Key` (fastly), `Netlify-Cache-Tag`
 * (netlify), `Edge-Cache-Tag` (akamai), `X-Exponential-Cache-Tags` (exponential, and any unknown name).
 *
 * @param cdn - The CDN.
 *
 * @example
 * ```ts
 * import { tagHeaderName } from '@exponentialcms/react-router';
 *
 * tagHeaderName('cloudflare'); // 'Cache-Tag'
 * tagHeaderName('fastly');     // 'Surrogate-Key'
 * ```
 */
export function tagHeaderName(cdn: CdnName): string {
  return TAG_HEADERS.find((h) => h.cdn === cdn)?.name ?? 'X-Exponential-Cache-Tags';
}

/**
 * The headers of a page from the purge tags of its answers: the tag header of the CDN with every tag (prefixed),
 * or, when the tags do not fit one header (16 000 characters), no tag header and `Cache-Control: no-store` (or
 * `overflowCacheControl`). Built on the client's `applyCacheTags`.
 *
 * @param tags - The cache tags (ClientResult.cacheTags).
 * @param cdn - The CDN whose header is written.
 * @param prefix - Put in front of every tag (letters, digits, `_ . -`).
 * @param overflowCacheControl - Cache-Control when the tags do not fit (default `no-store`).
 *
 * @example
 * ```ts
 * import { tagHeaders } from '@exponentialcms/react-router';
 *
 * const headers = tagHeaders(['ez-all', 'c312', 'l868'], 'cloudflare');
 * headers.get('Cache-Tag'); // 'ez-all,c312,l868'
 * const prefixed = tagHeaders(['c1'], 'fastly', 'shop-');
 * prefixed.get('Surrogate-Key'); // 'shop-c1'
 * ```
 */
export function tagHeaders(tags: Iterable<string>, cdn: CdnName, prefix = '', overflowCacheControl?: string): Headers {
  const headers = new Headers();
  const options: { cdn: CdnName; prefix: string; overflowCacheControl?: string } = { cdn, prefix };
  if (overflowCacheControl !== undefined) options.overflowCacheControl = overflowCacheControl;
  applyCacheTags(headers, tags, options);
  return headers;
}

interface Directives {
  flags: Set<string>;
  values: Map<string, string>;
}

function parse(value: string): Directives {
  const flags = new Set<string>();
  const values = new Map<string, string>();
  for (const part of value.split(',')) {
    const [rawName, ...rest] = part.split('=');
    const name = (rawName ?? '').trim().toLowerCase();
    if (!name) continue;
    if (rest.length > 0) values.set(name, rest.join('=').trim().replace(/^"|"$/g, ''));
    else flags.add(name);
  }
  return { flags, values };
}

function seconds(d: Directives, name: string): number | undefined {
  const raw = d.values.get(name);
  if (raw === undefined || !/^\d+$/.test(raw)) return undefined;
  return Number(raw);
}

function min(values: (number | undefined)[]): number | undefined {
  const known = values.filter((v): v is number => v !== undefined);
  return known.length === 0 ? undefined : Math.min(...known);
}

/**
 * The strictest of several Cache-Control values (none of them private or no-store): no-cache wins; otherwise the
 * shortest max-age for browsers and, separately, the shortest shared lifetime (s-maxage, or max-age where a value has
 * none) for shared caches; stale-while-revalidate and stale-if-error only when every value allows them (the shortest);
 * must-revalidate and proxy-revalidate when any value asks for it; public and immutable only when every value says so.
 */
function strictest(values: string[]): string {
  const all = values.map(parse);
  if (all.some((d) => d.flags.has('no-cache'))) {
    return 'no-cache';
  }
  const out: string[] = [];
  // public only when every part says so: one part's public never makes the others shareable
  if (all.every((d) => d.flags.has('public'))) out.push('public');
  const browser = all.map((d) => seconds(d, 'max-age'));
  const shared = all.map((d) => seconds(d, 's-maxage') ?? seconds(d, 'max-age'));
  const maxAge = browser.every((v) => v === undefined) ? undefined : min(browser);
  const sMaxAge = all.some((d) => d.values.has('s-maxage')) ? min(shared) : undefined;
  if (maxAge !== undefined) out.push(`max-age=${maxAge}`);
  if (sMaxAge !== undefined && sMaxAge !== maxAge) out.push(`s-maxage=${sMaxAge}`);
  for (const name of ['stale-while-revalidate', 'stale-if-error']) {
    const each = all.map((d) => seconds(d, name));
    if (each.every((v) => v !== undefined)) out.push(`${name}=${min(each)}`);
  }
  for (const flag of ['must-revalidate', 'proxy-revalidate']) {
    if (all.some((d) => d.flags.has(flag))) out.push(flag);
  }
  if (all.every((d) => d.flags.has('immutable'))) out.push('immutable');
  return out.join(', ');
}

/**
 * Merges the headers of several loaders, or of a route and its parents, for the `headers` export of a route, by the
 * strictest rule:
 *
 * - `private` or `no-store` in any Cache-Control (or in any CDN cache header), or any `Set-Cookie`, makes the page
 *   private: `private, no-store`, no tag header, no CDN cache header, `Vary: Cookie`; the cookies are kept.
 * - Otherwise Cache-Control is the strictest of the values: `no-cache` wins; `public` stays only when every part has
 *   it (one part's `public` never makes the page public); `max-age` and the shared lifetime
 *   (`s-maxage`, or `max-age` where a part has none) are compared separately; `stale-while-revalidate` and
 *   `stale-if-error` stay only when every part has them (the shortest); `must-revalidate` and `proxy-revalidate` when
 *   any part has them; `immutable` only when every part has it.
 * - Each CDN cache header (`CDN-Cache-Control` and the others) follows the same rule; a part without it counts with
 *   its Cache-Control, so `public` again stays only when every part's value has it. `X-Accel-Expires` takes the
 *   shortest.
 * - The tags of every tag header are joined; tags that do not fit give `no-store` and drop every tag and CDN header.
 * - `Vary` is combined; any other header: the later part wins.
 *
 * @param all - Header sets in order, parents first (`null` and `undefined` are skipped).
 *
 * @example
 * ```ts
 * import { mergeHeaders } from '@exponentialcms/react-router';
 *
 * // import type { Route } from './+types/$';   (React Router's typegen)
 * export const headers: Route.HeadersFunction = ({ loaderHeaders, parentHeaders }) => mergeHeaders(parentHeaders, loaderHeaders);
 *
 * const merged = mergeHeaders(
 *   { 'Cache-Control': 'public, max-age=5, s-maxage=3600', 'Cache-Tag': 'c1' },
 *   { 'Cache-Control': 'public, s-maxage=60', 'Cache-Tag': 'c2' },
 * );
 * merged.get('Cache-Control'); // 'public, max-age=5, s-maxage=60'
 * merged.get('Cache-Tag');     // 'c1,c2'
 * ```
 */
export function mergeHeaders(...all: (HeadersInit | null | undefined)[]): Headers {
  const parts = all.filter((init): init is HeadersInit => !!init).map((init) => new Headers(init));
  const out = new Headers();
  const tags = new Map<string, string[]>();
  const vary = new Map<string, string>();
  let cookies = false;
  for (const headers of parts) {
    headers.forEach((value, key) => {
      const tagHeader = TAG_HEADERS.find((h) => h.name.toLowerCase() === key);
      if (tagHeader) {
        tags.set(tagHeader.name, [...(tags.get(tagHeader.name) ?? []), ...value.split(/[\s,]+/).filter(Boolean)]);
      } else if (key === 'set-cookie') {
        cookies = true;
        out.append(key, value);
      } else if (key === 'vary') {
        for (const name of value.split(',').map((n) => n.trim()).filter(Boolean)) if (!vary.has(name.toLowerCase())) vary.set(name.toLowerCase(), name);
      } else if (key === 'cache-control' || CDN_CACHE_CONTROL_HEADERS.some((h) => h.toLowerCase() === key)) {
        // merged below
      } else {
        out.set(key, value);
      }
    });
  }
  if (vary.size > 0) out.set('Vary', vary.has('*') ? '*' : [...vary.values()].join(', '));
  const controls = parts.map((h) => h.get('Cache-Control')).filter((v): v is string => v !== null);
  if (cookies || controls.some((c) => isPrivateCacheControl(c))) {
    makePrivate(out);
    return out;
  }
  if (controls.length > 0) {
    const merged = strictest(controls);
    if (merged) out.set('Cache-Control', merged);
  }
  for (const name of CDN_CACHE_CONTROL_HEADERS) {
    if (!parts.some((h) => h.has(name))) continue;
    if (name === 'X-Accel-Expires') {
      const values = parts.map((h) => h.get(name)).filter((v): v is string => v !== null && /^\s*\d+\s*$/.test(v)).map(Number);
      if (values.length > 0) out.set(name, String(Math.min(...values)));
      continue;
    }
    // a part without this header is cached by the CDN after its Cache-Control
    const values = parts.map((h) => h.get(name) ?? h.get('Cache-Control')).filter((v): v is string => v !== null);
    if (values.some((v) => isPrivateCacheControl(v))) {
      makePrivate(out);
      return out;
    }
    const merged = strictest(values);
    if (merged) out.set(name, merged);
  }
  for (const [name, values] of tags) {
    const cdn = TAG_HEADERS.find((h) => h.name === name)?.cdn ?? 'exponential';
    try {
      for (const [header, value] of Object.entries(cdnCacheTagHeaders(values, cdn))) out.set(header, value);
    } catch (error) {
      if (!(error instanceof CacheTagOverflowError)) throw error;
      // no purge could reach the page: nothing may keep it
      for (const header of [...CDN_CACHE_CONTROL_HEADERS, ...CDN_TAG_HEADERS]) out.delete(header);
      out.set('Cache-Control', 'no-store');
      return out;
    }
  }
  return out;
}
