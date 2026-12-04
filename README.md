# @exponentialcms/react-router

[![CI](https://github.com/se7enxweb/exponentialcms-react-router/actions/workflows/ci.yml/badge.svg)](https://github.com/se7enxweb/exponentialcms-react-router/actions/workflows/ci.yml) [![Live integration](https://github.com/se7enxweb/exponentialcms-react-router/actions/workflows/live.yml/badge.svg)](https://github.com/se7enxweb/exponentialcms-react-router/actions/workflows/live.yml)

[Exponential CMS](https://github.com/se7enxweb/exponential) integration for **React Router 7** (framework mode) and
**Remix**: queries in loaders that return the purge tags of the page as headers, header merging for the `headers`
export of a route, the webhook action of a resource route, and the draft preview loaders. TypeScript, ESM and
CommonJS, no runtime dependencies (`@exponentialcms/client` is a peer). The types are structural, so the package does
not depend on react-router.

> Status: 1.0.0, not published yet. Peer: `@exponentialcms/client` ^1.0.0.

```sh
npm install @exponentialcms/client @exponentialcms/react-router
```

## Loaders

```ts
// app/lib/exponential.server.ts
import { createClient } from '@exponentialcms/client';
export const client = createClient({ url: process.env.EXPONENTIAL_URL!, siteaccess: 'site' });

// app/routes/$.tsx
import { data } from 'react-router';
import { exponentialLoaderQuery, mergeHeaders } from '@exponentialcms/react-router';
import type { Route } from './+types/$';
import { client } from '~/lib/exponential.server';

const PAGE = 'query ($alias: String!) { node(urlAlias: $alias) { name } }';
const PREVIEW = 'query ($alias: String!, $token: String!) { preview(token: $token) { name } }';

export async function loader({ request, params }: Route.LoaderArgs) {
  const page = await exponentialLoaderQuery({ request }, client, PAGE, { alias: params['*'] ?? '' }, {
    cdn: 'cloudflare',
    previewDocument: PREVIEW,
  });
  return data(page.data, { headers: page.headers });
}

export const headers: Route.HeadersFunction = ({ loaderHeaders, parentHeaders }) => mergeHeaders(parentHeaders, loaderHeaders);
```

The page gets `Cache-Tag: ez-all,c312,l868` (or `Surrogate-Key`, `Netlify-Cache-Tag`, `Edge-Cache-Tag`,
`X-Exponential-Cache-Tags` by `cdn`). With the preview cookie, the loader runs `previewDocument` with the variables plus
`token`, and the page gets `Cache-Control: private, no-store`, no tags, no CDN cache header and `Vary: Cookie`. In Remix, return
`json(page.data, { headers: page.headers })`.

## Webhook and previews (resource routes)

```ts
// app/routes/api.revalidate.ts
import { webhookAction } from '@exponentialcms/react-router';
export const action = webhookAction({
  secret: process.env.EXPONENTIAL_WEBHOOK_SECRET!,
  invalidate: (tags) => cdn.purgeTags(tags),
});

// app/routes/api.preview.ts: /api/preview?token=<preview token>&to=/news/a
import { previewLoader } from '@exponentialcms/react-router';
export const loader = previewLoader({ client });

// app/routes/api.preview.exit.ts
import { previewExitLoader } from '@exponentialcms/react-router';
export const loader = previewExitLoader();
```

## API

| Export | What it does |
| --- | --- |
| `exponentialLoaderQuery({ request }, client, document, variables, options?)` | `{ data, headers, cacheTags, preview }`; options `cdn`, `prefix`, `previewDocument`, `previewCookie`, `overflowCacheControl`, `varyOnCookie` |
| `mergeHeaders(...headers)` | the strictest of several parts: tags joined; `private`, `no-store` or a `Set-Cookie` make the page private (no tag or CDN cache header); Cache-Control and each CDN cache header by the strictest rule; Vary combined |
| `webhookAction(options)` | the `action` of the webhook route: POST only, raw body (1 MB, 413 beyond), signature, `invalidate(tags)` |
| `previewLoader({ client })` / `previewExitLoader()` | the `loader` of the preview routes |
| `tagHeaders(tags, cdn, prefix?)` / `tagHeaderName(cdn)` | the tag header of a CDN |

## Security notes

- **Drafts never reach a shared cache**: a request with the preview cookie gets `Cache-Control: private, no-store`
  with no tag header and no CDN cache header (`CDN-Cache-Control`, `Surrogate-Control` ...), and `mergeHeaders` keeps it
  that way when a parent route is public or sets a CDN cache header. A page that sets a cookie is private too.
- **Vary**: previews get `Vary: Cookie`; public answers only with `varyOnCookie: true`, since `Vary: Cookie` splits a
  shared cache by every cookie and most CDNs ignore it. Behind a CDN, add a rule that bypasses the cache when the
  `exp_preview` cookie is present, so an editor never gets the stored public page.
- The preview token goes to the API as a GraphQL variable, never pasted into a document; only a well-formed token is
  used.
- The visitor's cookies are never sent to the API (the client runs on the server with its own credentials). Use an
  anonymous client for pages a CDN caches.
- The webhook body is read raw with a size limit, and the signature is checked before anything is purged.
- The preview route keeps the token in an `HttpOnly; SameSite=Lax` cookie and redirects to a path of this site only.
- Tags are never cut: too many for one header give `no-store` (opt in to a short public max-age with
  `overflowCacheControl`).

See [docs/guide.md](docs/guide.md) for the longer how-to.

## License

GNU General Public License v2.0 or (at your option) any later version. Copyright (C) Exponential Foundation and 7x.
