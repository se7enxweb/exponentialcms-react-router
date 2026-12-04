/**
 * Cache headers of loaders and routes: the purge tags of a page in the header of the CDN, and drafts kept private.
 */

import { CacheTagOverflowError, cdnCacheTagHeaders, type CdnName } from '@exponentialcms/client';

/** The tag header of each CDN, and how its tags are joined. */
const TAG_HEADERS: { name: string; cdn: CdnName }[] = [
  { name: 'Cache-Tag', cdn: 'cloudflare' },
  { name: 'Surrogate-Key', cdn: 'fastly' },
  { name: 'Netlify-Cache-Tag', cdn: 'netlify' },
  { name: 'Edge-Cache-Tag', cdn: 'akamai' },
  { name: 'X-Exponential-Cache-Tags', cdn: 'exponential' },
];

export const PRIVATE = 'private, no-store';

/** The name of the tag header of a CDN. */
export function tagHeaderName(cdn: CdnName): string {
  return TAG_HEADERS.find((h) => h.cdn === cdn)?.name ?? 'X-Exponential-Cache-Tags';
}

/**
 * The headers of a page from the purge tags of its answers: the tag header of the CDN, or, when the tags do not fit
 * into one header, `Cache-Control: public, max-age=<fallbackMaxAge>` and no tags.
 */
export function tagHeaders(tags: Iterable<string>, cdn: CdnName, prefix = '', fallbackMaxAge = 60): Headers {
  try {
    return new Headers(cdnCacheTagHeaders(tags, cdn, prefix));
  } catch (error) {
    if (!(error instanceof CacheTagOverflowError)) throw error;
    return new Headers({ 'Cache-Control': `public, max-age=${Math.max(0, Math.floor(fallbackMaxAge))}` });
  }
}

function maxAge(control: string): number {
  const match = /(?:^|,)\s*(?:s-maxage|max-age)\s*=\s*(\d+)/i.exec(control);
  return match ? Number(match[1]) : Number.POSITIVE_INFINITY;
}

/**
 * Merges the headers of several loaders (or a route and its parents) for the `headers` export of a route:
 * - the tags of every tag header are joined (a page shows what all its loaders read);
 * - `private` or `no-store` anywhere wins, and then no tag header is sent (a draft never reaches a shared cache);
 * - otherwise the Cache-Control with the shortest max-age wins (the page is as fresh as its freshest part);
 * - other headers: the later one wins.
 *
 *   export const headers: HeadersFunction = ({ loaderHeaders, parentHeaders }) => mergeHeaders(parentHeaders, loaderHeaders);
 */
export function mergeHeaders(...all: (HeadersInit | null | undefined)[]): Headers {
  const out = new Headers();
  const tags = new Map<string, string[]>();
  const controls: string[] = [];
  for (const init of all) {
    if (!init) continue;
    new Headers(init).forEach((value, key) => {
      const known = TAG_HEADERS.find((h) => h.name.toLowerCase() === key);
      if (known) {
        tags.set(known.name, [...(tags.get(known.name) ?? []), ...value.split(/[\s,]+/).filter(Boolean)]);
      } else if (key === 'cache-control') {
        controls.push(value);
      } else if (key === 'set-cookie') {
        out.append(key, value);
      } else {
        out.set(key, value);
      }
    });
  }
  if (controls.some((c) => /\b(private|no-store)\b/i.test(c))) {
    out.set('Cache-Control', PRIVATE);
    return out;
  }
  const control = controls.reduce<string | undefined>((best, c) => (best === undefined || maxAge(c) < maxAge(best) ? c : best), undefined);
  if (control !== undefined) out.set('Cache-Control', control);
  for (const [name, values] of tags) {
    const cdn = TAG_HEADERS.find((h) => h.name === name)?.cdn ?? 'exponential';
    try {
      for (const [header, value] of Object.entries(cdnCacheTagHeaders(values, cdn))) out.set(header, value);
    } catch (error) {
      if (!(error instanceof CacheTagOverflowError)) throw error;
      const fallback = 'public, max-age=60';
      if (control === undefined || maxAge(control) > 60) out.set('Cache-Control', fallback);
    }
  }
  return out;
}
