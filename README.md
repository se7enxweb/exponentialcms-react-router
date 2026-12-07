# @exponentialcms/react-router

[![CI](https://github.com/se7enxweb/exponentialcms-react-router/actions/workflows/ci.yml/badge.svg)](https://github.com/se7enxweb/exponentialcms-react-router/actions/workflows/ci.yml) [![Live integration](https://github.com/se7enxweb/exponentialcms-react-router/actions/workflows/live.yml/badge.svg)](https://github.com/se7enxweb/exponentialcms-react-router/actions/workflows/live.yml) [![License: MIT OR LGPL-2.1-or-later OR GPL-2.0-or-later](https://img.shields.io/badge/license-MIT%20OR%20LGPL--2.1--or--later%20OR%20GPL--2.0--or--later-blue)](LICENSING.md) ![npm: not published yet](https://img.shields.io/badge/npm-not%20published%20yet-lightgrey)

[Exponential CMS](https://github.com/se7enxweb/exponential) integration for **React Router 7** (framework mode) and
**Remix**: queries in loaders that return the purge tags of the page as headers, header merging for the `headers`
export of a route, the webhook action of a resource route, and the draft preview loaders. TypeScript, ESM and
CommonJS, no runtime dependencies (`@exponentialcms/client` is a peer). The types are structural, so the package does
not depend on react-router.

> Status: 1.0.0, not published yet. Peer: `@exponentialcms/client` ^1.0.0.

> New here? The [5-minute Hello World](https://github.com/se7enxweb/create-exponentialcms/blob/main/docs/getting-started.md) runs Exponential 6 in a container and puts a typed query on a page.

```sh
npm install @exponentialcms/client @exponentialcms/react-router
```

## Loaders

```ts
// app/lib/exponential.server.ts
import { createClient } from '@exponentialcms/client';

export const client = createClient({ url: process.env['EXPONENTIAL_URL'] ?? 'https://www.example.com', siteaccess: 'site' });
```

```ts
// app/routes/$.tsx
import { data } from 'react-router';
import { exponentialLoaderQuery, mergeHeaders } from '@exponentialcms/react-router';
import { client } from '~/lib/exponential.server';
// import type { Route } from './+types/$';   (React Router's typegen)

const PAGE_QUERY = 'query ($alias: String!) { node(urlAlias: $alias) { name } }';
const PREVIEW_QUERY = 'query ($alias: String!, $token: String!) { node: preview(token: $token) { name } }';

export async function loader({ request, params }: Route.LoaderArgs) {
  const page = await exponentialLoaderQuery({ request }, client, PAGE_QUERY, { alias: params['*'] ?? '' }, {
    cdn: 'cloudflare',
    previewDocument: PREVIEW_QUERY,
  });
  return data(page.data, { headers: page.headers });
}

export const headers: Route.HeadersFunction = ({ loaderHeaders, parentHeaders }) => mergeHeaders(parentHeaders, loaderHeaders);
```

The page gets `Cache-Tag: ez-all,c312,l868` (or `Surrogate-Key`, `Netlify-Cache-Tag`, `Edge-Cache-Tag`,
`X-Exponential-Cache-Tags` by `cdn`). With the preview cookie, the loader runs `previewDocument` with the variables plus
`token`, and the page gets `Cache-Control: private, no-store`, no tags, no CDN cache header and `Vary: Cookie`. The
preview query aliases `preview` as `node`, so the page reads the same shape either way. In Remix, return
`json(page.data, { headers: page.headers })` ([docs/remix.md](docs/remix.md)).

## Webhook and previews (resource routes)

```ts
// app/routes/api.revalidate.ts
import { webhookAction } from '@exponentialcms/react-router';

export const action = webhookAction({
  secret: process.env['EXPONENTIAL_WEBHOOK_SECRET'] ?? 'set-me',
  invalidate: (tags) => cdn.purgeTags(tags),
});
```

```ts
// app/routes/api.preview.ts: /api/preview?token=<preview token>&to=/news/a
import { previewLoader } from '@exponentialcms/react-router';
import { client } from '~/lib/exponential.server';

export const loader = previewLoader({ client });
```

```ts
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

## Features

- **Tagged loaders**: `exponentialLoaderQuery()` returns the data and the CDN tag header of the page (Cloudflare,
  Fastly, Netlify, Akamai, or the server's own header), with prefixes for shared zones and a safe overflow.
- **Draft previews** in the same loader: a preview document with the token as a variable, the page private.
- **`mergeHeaders()`** for the `headers` export: the strictest caching rule of all routes, tags joined, private wins.
- **Resource routes**: the webhook action that purges by tag (raw-byte signature check, body limit, de-duplication)
  and the two preview loaders.
- **No framework dependency**: structural types, so React Router 7 and Remix 2 both work.

## Compatibility

| | Supported | Tested in CI |
|---|---|---|
| Node.js | 20, 22, 24 | yes |
| React Router 7 (framework mode) | yes | no (a stand-in that follows its rules) |
| Remix 2 | yes | no |
| Edge templates (Cloudflare, Vercel, Netlify) | yes: Web APIs only | no |
| `@exponentialcms/client` | ^1.0.0 (peer) | yes |
| ESM and CommonJS | yes | yes |

## Documentation

Start at **[docs/README.md](docs/README.md)** (reading paths for beginners, framework developers, ops and
maintainers): [getting started](docs/getting-started.md), [installation](docs/installation.md),
[configuration](docs/configuration.md), [API reference](docs/api-reference.md), [loaders](docs/loaders.md),
[headers](docs/headers.md), [resource routes](docs/resource-routes.md), [caching](docs/caching.md),
[SSR, prerendering and edge](docs/rendering-ssr-ssg-edge.md), [security](docs/security.md),
[testing](docs/testing.md), [troubleshooting](docs/troubleshooting.md), and 8 runnable [examples](examples/README.md).

## Development

```bash
npm ci
npm run lint && npm run typecheck && npm test && npm run build && npm run docs:check && npm run examples
```

See [docs/maintainers.md](docs/maintainers.md).

## License

Available under the MIT License, the GNU Lesser General Public License v2.1 or later, or the GNU General Public
License v2.0 or later, at your choice: `MIT OR LGPL-2.1-or-later OR GPL-2.0-or-later`.

Copyright (c) 2026 7x (se7enx.com); Copyright (C) Exponential Foundation and 7x. See [LICENSING.md](LICENSING.md)
and the license texts [LICENSE-MIT](LICENSE-MIT), [LICENSE-LGPL-2.1-or-later](LICENSE-LGPL-2.1-or-later) and
[LICENSE-GPL-2.0-or-later](LICENSE-GPL-2.0-or-later).
