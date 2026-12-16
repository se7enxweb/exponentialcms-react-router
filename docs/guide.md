# Guide: Exponential with React Router 7 and Remix

**What this is.** The one-page tour of the package: setup, loaders, the `headers` export, previews and revalidation.
**When to use it.** You want the whole picture in one read; the deep dives ([loaders.md](loaders.md),
[headers.md](headers.md), [resource-routes.md](resource-routes.md), [caching.md](caching.md)) have the details.

Quick example, the page route this guide builds:

```ts
import { data } from 'react-router';
import { exponentialLoaderQuery, mergeHeaders } from '@exponentialcms/react-router';

// import type { Route } from './+types/$';   (React Router's typegen)
export async function loader({ request, params }: Route.LoaderArgs) {
  const page = await exponentialLoaderQuery({ request }, client, PAGE, { alias: params['*'] ?? '' }, { cdn: 'cloudflare', previewDocument: PREVIEW });
  return data(page.data, { headers: page.headers });
}
export const headers: Route.HeadersFunction = ({ loaderHeaders, parentHeaders }) => mergeHeaders(parentHeaders, loaderHeaders);
```

## Setup

Keep the client in a server-only module (`*.server.ts`), so neither an API key nor the site's address of a private
end point reaches the browser bundle:

```ts
// app/lib/exponential.server.ts
import { createClient } from '@exponentialcms/client';
export const client = createClient({ url: process.env.EXPONENTIAL_URL!, siteaccess: 'site' });
```

Pages that a CDN caches should be rendered with an anonymous client.

## Queries in loaders

```ts
import { data } from 'react-router';
import { exponentialLoaderQuery } from '@exponentialcms/react-router';

// import type { Route } from './+types/$';
export async function loader({ request, params }: Route.LoaderArgs) {
  const page = await exponentialLoaderQuery<{ node: { name: string } | null }>({ request }, client, PAGE, { alias: params['*'] ?? '' }, { cdn: 'cloudflare' });
  if (!page.data.node) throw data(null, { status: 404, headers: page.headers });
  return data(page.data, { headers: page.headers });
}
```

`exponentialLoaderQuery` returns:

- `data`: the data of the answer;
- `headers`: the tag header of the CDN (`cdn`: `exponential` by default, `cloudflare`, `fastly`, `netlify`, `akamai`),
  or, for a preview, a private answer (`private, no-store`, no tag or CDN cache header, `Vary: Cookie`); tags that do
  not fit into one header give `no-store` (`overflowCacheControl` to opt in to a short public max-age);
- `cacheTags`: the purge tags (empty for a preview);
- `preview`: true when the request carried the preview cookie.

Several queries in one loader: run them all, then merge their headers with `mergeHeaders(a.headers, b.headers)`.

## The `headers` export

React Router takes the headers of the deepest route that exports `headers`. Merge the loader's headers with its
parents' so a page is tagged with everything it shows:

```ts
import { mergeHeaders } from '@exponentialcms/react-router';

// import type { Route } from './+types/$';
export const headers: Route.HeadersFunction = ({ loaderHeaders, parentHeaders }) => mergeHeaders(parentHeaders, loaderHeaders);
```

`mergeHeaders` takes the strictest of all parts:

- `private` or `no-store` in any Cache-Control (or in any CDN cache header), or any `Set-Cookie`, make the page
  private: `private, no-store`, no tag header, no CDN cache header, `Vary: Cookie`; the cookies are kept.
- Otherwise Cache-Control is the strictest value: `no-cache` wins; `max-age` (browsers) and the shared lifetime
  (`s-maxage`, or `max-age` where a part has none) are compared separately, so `public, max-age=5, s-maxage=3600` and
  `s-maxage=60` give `public, max-age=5, s-maxage=60`; `stale-while-revalidate` and `stale-if-error` stay only when
  every part allows them.
- Each CDN cache header (`CDN-Cache-Control`, `Cloudflare-CDN-Cache-Control`, `Vercel-CDN-Cache-Control`,
  `Netlify-CDN-Cache-Control`, `Surrogate-Control`, `Edge-Control`) follows the same rule; a part without it counts
  with its Cache-Control, which the CDN falls back to. `X-Accel-Expires` takes the shortest.
- The tags of every tag header are joined (too many: `no-store`); `Vary` is combined; other headers: the later wins. Set your own Cache-Control (for example
`public, s-maxage=3600, stale-while-revalidate=60`) in the loader headers or in a parent's `headers`.

## Previews

1. An editor gets a preview link from the admin: `/api/preview?token=<token>&to=/news/a` (the token comes from the
   mutation `createPreviewToken` of `@exponentialcms/write`).
2. `previewLoader({ client })` checks the token with the site, keeps it in an `HttpOnly; SameSite=Lax` cookie
   (`exp_preview`, 10 minutes, `Secure` on https) and redirects to `/news/a`; anything that is not a path of this site
   redirects to `/`.
3. Loaders see the cookie: with `previewDocument`, `exponentialLoaderQuery` runs it with the variables plus `token`
   (a variable, never pasted into the document); the answer is private and not tagged.
4. `/api/preview/exit` (`previewExitLoader()`) drops the cookie.

Options of `previewLoader`: `maxAgeSeconds`, `cookieName`, `path`, `secure`. Use the same `previewCookie` in
`exponentialLoaderQuery` when you change the cookie name.

## Revalidation via webhooks

In the admin of Exponential, add a webhook end point with `Payload=event` pointing to `/api/revalidate`, and keep its
signing secret in `EXPONENTIAL_WEBHOOK_SECRET`. The resource route:

```ts
import { webhookAction } from '@exponentialcms/react-router';

export const action = webhookAction({ secret: process.env.EXPONENTIAL_WEBHOOK_SECRET!, invalidate: (tags) => cdn.purgeTags(tags) });
```

reads the body raw (1 MB by default, `limitBytes`; 413 beyond), checks the signature and timestamp (401), drops a
repeated delivery and calls `invalidate` with the event's tags (`c<object>`, `l<node>`, `pl<parent>`, `p<parent>`, `dq`, or `ez-all`).
Anything but POST answers 405. An error of `invalidate` is thrown, so React Router answers 500 and the event is sent
again. Purge functions for Cloudflare and Netlify are in `@exponentialcms/edge` (`cloudflarePurgeTags`,
`netlifyPurge`).

## Troubleshooting

- **No tag header on the page.** The route (or a child) has no `headers` export; React Router then sends none of the
  loader's headers.
- **A draft was cached.** A parent route's `headers` replaced the loader's: merge with `mergeHeaders` instead.
- **Every webhook answers 401.** Wrong secret, or the server clock is off by more than 5 minutes.
- **500 "the request body was read before the webhook action".** Something read the body (a middleware); hand the
  untouched request to the action.
