# Headers and `mergeHeaders` (deep dive)

**What this is.** How the response headers of a React Router page come together, and the exact rules of
`mergeHeaders()`, `tagHeaders()` and `tagHeaderName()`. **When to use it.** Writing `headers` exports, setting
lifetimes, and debugging a page that is cached too long, too short, or not at all.

Quick example:

```ts
import { mergeHeaders } from '@exponentialcms/react-router';

// import type { Route } from './+types/$';
export const headers: Route.HeadersFunction = ({ loaderHeaders, parentHeaders }) => mergeHeaders(parentHeaders, loaderHeaders);
```

## How React Router builds the headers of a document

For a document request, React Router runs the loaders of every matched route, then calls the `headers` export of the
**deepest** route that has one, with:

| Argument | Holds |
|---|---|
| `loaderHeaders` | the headers that route's loader returned (`data(value, { headers })`) |
| `parentHeaders` | the headers its parent routes produced (their `headers` exports, or nothing) |
| `actionHeaders` | the headers of an action, on a POST |
| `errorHeaders` | the headers of a thrown response, when an error boundary renders |

Without `mergeHeaders`, a page's own headers replace its layout's: the tags of a menu in the layout are lost, and the
page would not be purged when the menu changes. Put the same one-line `headers` export in every route that has a
loader, and in the root.

## The merge rules

| Step | Rule |
|---|---|
| 1. private | `private` or `no-store` in any `Cache-Control` or any CDN cache header, or any `Set-Cookie`: the result is `private, no-store`, with no tag header and no CDN cache header, and `Vary: Cookie`; cookies are kept. Nothing else applies |
| 2. `Cache-Control` | the strictest of all values, see the next table |
| 3. CDN cache headers | `CDN-Cache-Control`, `Cloudflare-CDN-Cache-Control`, `Vercel-CDN-Cache-Control`, `Netlify-CDN-Cache-Control`, `Surrogate-Control`, `Edge-Control`: each by the same rule; a part without the header counts with its `Cache-Control` (the CDN falls back to it). `X-Accel-Expires`: the shortest number |
| 4. tags | the tags of each tag header (`Cache-Tag`, `Surrogate-Key`, `Netlify-Cache-Tag`, `Edge-Cache-Tag`, `X-Exponential-Cache-Tags`) are joined without duplicates; if they do not fit one header: `Cache-Control: no-store`, no tag and no CDN cache header |
| 5. `Vary` | the names of every part, without duplicates (case-insensitive); `*` wins |
| 6. anything else | the later part wins |

The strictest `Cache-Control`:

| Directive | Result |
|---|---|
| `no-cache` | if any part has it, the result is exactly `no-cache` |
| `public` | only when every part has it: one part's `public` never makes a page with other parts public |
| `max-age` | the shortest of the parts that have one |
| `s-maxage` | when any part has one: the shortest shared lifetime, where a part without `s-maxage` counts with its `max-age`; left out when equal to `max-age` |
| `stale-while-revalidate`, `stale-if-error` | only when every part has it; the shortest |
| `must-revalidate`, `proxy-revalidate` | when any part has it |
| `immutable` | only when every part has it |
| anything else (`no-transform`, extensions) | dropped |

Examples:

| Parent | Page | Result |
|---|---|---|
| `public, max-age=5, s-maxage=3600` | `public, s-maxage=60` | `public, max-age=5, s-maxage=60` |
| `public, max-age=5, s-maxage=3600` | `s-maxage=60` | `max-age=5, s-maxage=60` (the page did not say `public`) |
| `public, s-maxage=600` | `no-cache` | `no-cache` |
| `max-age=60, stale-while-revalidate=10` | `max-age=30` | `max-age=30` |
| `public, s-maxage=3600` | `private, no-store` | `private, no-store` (no tags) |
| `public, s-maxage=3600` + `Set-Cookie` | anything | `private, no-store`, cookie kept |

## Tag headers on their own

```ts
import { tagHeaderName, tagHeaders } from '@exponentialcms/react-router';

tagHeaderName('netlify'); // 'Netlify-Cache-Tag'
const headers = tagHeaders(['ez-all', 'c312'], 'netlify', 'site-');
headers.get('Netlify-Cache-Tag'); // 'site-ez-all,site-c312'
```

`tagHeaders` is what `exponentialLoaderQuery` uses. It is built on the client's `applyCacheTags`, so tags are never cut
and only tags of letters, digits and `_ . -` are written.

## Setting the lifetime

The package never invents a lifetime: a tagged page has no `Cache-Control` until you set one. Set it in the loader:

```ts
import { data } from 'react-router';
import { exponentialLoaderQuery } from '@exponentialcms/react-router';

// import type { Route } from './+types/news';
export async function loader({ request }: Route.LoaderArgs) {
  const page = await exponentialLoaderQuery({ request }, client, '{ node(urlAlias: "news") { name } }', undefined, { cdn: 'cloudflare' });
  if (!page.preview) page.headers.set('Cache-Control', 'public, max-age=0, s-maxage=600, stale-while-revalidate=60');
  return data(page.data, { headers: page.headers });
}
```

Do not set a public `Cache-Control` on a preview's headers (check `page.preview`). `mergeHeaders` would still keep the
page private if another part is private, but the loader's own headers are the first line of defense.

| Content | Suggested `Cache-Control` |
|---|---|
| pages purged by webhooks | `public, max-age=0, s-maxage=86400, stale-while-revalidate=60` |
| pages of search results (tag `dq`) | `public, max-age=0, s-maxage=60` |
| without webhooks | `public, max-age=0, s-maxage=300` |
| previews, signed-in pages | nothing: the helpers make them `private, no-store` |

`max-age=0` keeps browsers from holding a page the CDN can purge but the browser cannot.

## Debugging

```bash
curl -sI https://www.example.com/news | grep -iE 'cache-control|cache-tag|surrogate|vary|cdn-cache'
```

| You see | Cause |
|---|---|
| no tag header | the route has no `headers` export, or the CDN strips it (Cloudflare does not pass `Cache-Tag` to the browser) |
| `Cache-Control: no-store` | the tags overflowed, or a part was private |
| the layout's lifetime, not the page's | the page has no `headers` export; React Router used the layout's |
| `private, no-store` on a public page | a part set a cookie (a session middleware), or the preview cookie is present |
