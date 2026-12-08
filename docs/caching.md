# Caching and revalidation

**What this is.** The whole caching story of a React Router app on Exponential: tags on pages, lifetimes, the CDN,
purging by webhook, and what keeps drafts out of every shared cache. **When to use it.** Putting a CDN in front of
the app.

Quick example, the three pieces:

```ts
import { data } from 'react-router';
import { exponentialLoaderQuery, mergeHeaders, webhookAction } from '@exponentialcms/react-router';

// 1. the loader tags the page and sets its lifetime
// import type { Route } from './+types/$';
export async function loader({ request }: Route.LoaderArgs) {
  const page = await exponentialLoaderQuery({ request }, client, '{ node(urlAlias: "news") { name } }', undefined, { cdn: 'cloudflare' });
  if (!page.preview) page.headers.set('Cache-Control', 'public, max-age=0, s-maxage=86400');
  return data(page.data, { headers: page.headers });
}
// 2. the headers export keeps the parents' tags
export const headers: Route.HeadersFunction = ({ loaderHeaders, parentHeaders }) => mergeHeaders(parentHeaders, loaderHeaders);
// 3. a resource route purges by tag when content changes
export const action = webhookAction({ secret: process.env['EXPONENTIAL_WEBHOOK_SECRET'] ?? 'set-me', invalidate: (tags) => cdn.purgeTags(tags) });
```

## How it fits together

```text
visitor ──> CDN ──(miss)──> React Router loader ──> Exponential /api/graphql
                 <── page + Cache-Tag: ez-all,c312,l868,pl556 ──┘
editor publishes ──> Exponential event journal ──> webhook ──> /api/revalidate ──> CDN purge c312 l868 pl556 l556 p556 dq
```

1. Every answer of the API names the purge tags of what it shows.
2. `exponentialLoaderQuery` writes them into the CDN's tag header; `mergeHeaders` joins those of every route.
3. The CDN keeps the page for its `s-maxage` (or its CDN cache header).
4. A publish makes the site send a webhook; `webhookAction` turns the event into tags and calls your purge.

## Tags

| Tag | Named for |
|---|---|
| `ez-all` | every answer |
| `c<object>` | a content object on the page |
| `l<node>`, `pl<node>`, `p<node>` | its location, the parent, the nodes of the path |
| `ct<class>`, `s<section>` | its class and section |
| `dq` | a search on the page |

An event purges `c<object>`, `l<node>`, `pl<parent>`, `l<parent>` and `p<parent>` (and `p<node>` for the nodes of its
paths when it names them), and `dq` for every kind that changes content, so pages with search results and lists deeper
than the children are purged too.

## CDN notes

| CDN | `cdn` | Purge by tag |
|---|---|---|
| Cloudflare | `cloudflare` | the purge API with `{ tags }` (Enterprise, or the plans that include tag purges) |
| Fastly | `fastly` | `POST /service/<id>/purge` with `Surrogate-Key` |
| Netlify | `netlify` | `purgeCache({ tags })` from `@netlify/functions` |
| Akamai | `akamai` | the Fast Purge API by cache tag |
| Varnish or a proxy reading the server's header | `exponential` | `xkey` or a ban on `X-Exponential-Cache-Tags` |

Several sites in one CDN zone: give each a `prefix` in the loaders and the same `tagPrefix` in the webhook action.

## Previews and private pages

- A request with the preview cookie gets `private, no-store`, `Vary: Cookie`, and no tag or CDN cache header.
- `mergeHeaders` keeps any page private when any part is private or sets a cookie.
- Most CDNs ignore `Vary: Cookie` for lookups: add a rule that bypasses the cache when the `exp_preview` cookie is
  present.

## Without a CDN

The tags are still useful for an application cache of your own: keep `page.cacheTags` with each cached entry and drop
entries in `invalidate`. React Router has no data cache of its own on the server.

## Overflow

A page that shows more tags than one header holds (16 000 characters) is never tagged in part. It gets
`Cache-Control: no-store` (or `overflowCacheControl`), because no purge could reach it. Long lists are the usual
cause: page them.

## Checklist

- [ ] every route with a loader exports `headers` with `mergeHeaders`
- [ ] loaders set `Cache-Control` only when `!page.preview`
- [ ] the webhook end point names `publish,update,move,hide,reveal,trash,delete,clear`
- [ ] `invalidate` throws when the purge fails
- [ ] the CDN bypasses its cache when `exp_preview` is present
- [ ] the same prefix in loaders and in the webhook action
