# @exponentialcms/react-router

[![CI](https://github.com/se7enxweb/exponentialcms-react-router/actions/workflows/ci.yml/badge.svg)](https://github.com/se7enxweb/exponentialcms-react-router/actions/workflows/ci.yml) [![Live integration](https://github.com/se7enxweb/exponentialcms-react-router/actions/workflows/live.yml/badge.svg)](https://github.com/se7enxweb/exponentialcms-react-router/actions/workflows/live.yml) [![License: MIT OR LGPL-2.1-or-later OR GPL-2.0-or-later](https://img.shields.io/badge/license-MIT%20OR%20LGPL--2.1--or--later%20OR%20GPL--2.0--or--later-blue)](LICENSING.md)

[Exponential CMS](https://github.com/se7enxweb/exponential) integration for **React Router 7** (framework mode) and
**Remix**, for developers who render an Exponential site with them: queries in loaders that return the purge tags of
the page as headers, header merging for the `headers` export of a route, the webhook action of a resource route, the
draft preview loaders, and the rich text and image components. TypeScript, ESM and CommonJS. The types are
structural, so the package does not depend on react-router.

## Install

```bash
npm i @exponentialcms/react-router @exponentialcms/client @exponentialcms/react @exponentialcms/richtext
```

> Not on npm yet: until the first release, install from GitHub instead:
> `npm i github:se7enxweb/exponentialcms-react-router github:se7enxweb/exponentialcms-client github:se7enxweb/exponentialcms-react github:se7enxweb/exponentialcms-richtext`.

Peer dependencies: `@exponentialcms/client` ^1.0.0, `@exponentialcms/react` ^1.0.0 and `@exponentialcms/richtext`
^1.0.0 (the components), `react` 18 or later. React Router 7 or Remix 2 (not a dependency). Exponential 6.0 or later
with the GraphQL API switched on. More: [docs/installation.md](docs/installation.md).

New here? The [5-minute Hello World](https://github.com/se7enxweb/create-exponentialcms/blob/main/docs/getting-started.md)
runs Exponential 6 in a container and puts a typed query on a page.

## Quick start

### Loaders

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

### Webhook and previews (resource routes)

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

### Rich text and images

`RichText` and `ExpImage` are the components of [@exponentialcms/react](https://github.com/se7enxweb/exponentialcms-react),
re-exported; `routerLink` makes links into the site client-side navigations:

```tsx
// app/routes/$.tsx (the component of the route)
import { ExpImage, RichText, routerLink, type ImageValue } from '@exponentialcms/react-router';

// RouterLinkTo stands for React Router's Link: import { Link as RouterLinkTo } from 'react-router';
const link = routerLink(RouterLinkTo);

export default function Page({ body, image }: { body: string | null; image: ImageValue | null }) {
  return (
    <article>
      <ExpImage image={image} alias="large" srcSetAliases={['small', 'large']} sizes="100vw" />
      <RichText xml={body} link={link} headingOffset={1} resolveLink={(l) => (l.nodeId ? `/node/${l.nodeId}` : undefined)} />
    </article>
  );
}
```

## Features

- **Tagged loaders**: `exponentialLoaderQuery()` returns the data and the CDN tag header of the page (Cloudflare,
  Fastly, Netlify, Akamai, or the server's own header), with prefixes for shared zones and a safe overflow.
- **Draft previews** in the same loader: a preview document with the token as a variable, the page private.
- **`mergeHeaders()`** for the `headers` export: the strictest caching rule of all routes, tags joined, private wins.
- **Resource routes**: the webhook action that purges by tag (raw-byte signature check, body limit, de-duplication)
  and the two preview loaders.
- **Rich text and images**: `RichText`, `ExpImage` and `safeImageUrl` of `@exponentialcms/react` (no context, no
  hooks: they render in any route component), and `routerLink(Link)` so links into the site navigate on the client.
- **No react-router dependency**: structural types, so React Router 7 and Remix 2 both work.

## API reference

Every export with its signature and an example: [docs/api-reference.md](docs/api-reference.md) (generated from the
TSDoc of the source by `npm run docs:api`).

| Export | What it does |
| --- | --- |
| `exponentialLoaderQuery({ request }, client, document, variables, options?)` | `{ data, headers, cacheTags, preview }`; options `cdn`, `prefix`, `previewDocument`, `previewCookie`, `overflowCacheControl`, `varyOnCookie` |
| `mergeHeaders(...headers)` | the strictest of several parts: tags joined; `private`, `no-store` or a `Set-Cookie` make the page private (no tag or CDN cache header); Cache-Control and each CDN cache header by the strictest rule; Vary combined |
| `webhookAction(options)` | the `action` of the webhook route: POST only, raw body (1 MB, 413 beyond), signature, `invalidate(tags)` |
| `previewLoader({ client })` / `previewExitLoader()` | the `loader` of the preview routes |
| `tagHeaders(tags, cdn, prefix?)` / `tagHeaderName(cdn)` | the tag header of a CDN |
| `RichText`, `ExpImage`, `safeImageUrl` (and their prop types) | the components of `@exponentialcms/react`, re-exported |
| `routerLink(Link)`, `RouterLinkComponent` | React Router's `Link` as the link component of `RichText` |

## Configuration

The main options; every option with its full description: [docs/configuration.md](docs/configuration.md). The props
of `RichText` and `ExpImage` are those of
[@exponentialcms/react](https://github.com/se7enxweb/exponentialcms-react/blob/main/docs/configuration.md).

| Function | Option | Type | Default |
|---|---|---|---|
| `exponentialLoaderQuery` | `cdn` | `'cloudflare' \| 'fastly' \| 'netlify' \| 'akamai' \| 'exponential'` | `exponential` |
| `exponentialLoaderQuery` | `prefix` | `string` | `''` |
| `exponentialLoaderQuery` | `previewCookie` | `string` | `exp_preview` |
| `exponentialLoaderQuery` | `previewDocument` | `TypedDocument \| string` | none |
| `exponentialLoaderQuery` | `overflowCacheControl` | `string` | `no-store` |
| `exponentialLoaderQuery` | `varyOnCookie` | `boolean` | `false` |
| `exponentialLoaderQuery` | `signal` | `AbortSignal` | the loader's `request.signal` |
| `webhookAction` | `secret`, `invalidate` | `string`, `(tags, event) => void \| Promise<void>` | (required) |
| `webhookAction` | `tagPrefix`, `toleranceSeconds`, `limitBytes` | `string`, `number`, `number` | `''`, `300`, `1048576` |
| `previewLoader` | `client` | `Pick<ExponentialClient, 'request'>` | (required) |
| `routerLink` | `Link` | `RouterLinkComponent` | (required) |

## Errors

The package defines no error classes of its own. More: [docs/errors-and-retries.md](docs/errors-and-retries.md).

| Error / answer | When |
|---|---|
| `TypeError` | a bad `prefix` (`tagHeaders`, `exponentialLoaderQuery`); building `webhookAction` with an empty secret or a bad `limitBytes`; building the preview loaders with a bad cookie name, path or max age |
| client errors (`ExponentialError` subclasses, `ExponentialAbortError` on cancel) | thrown by `exponentialLoaderQuery` as the client throws them: the route's `ErrorBoundary` gets them |
| `401` / `405` / `413` from `webhookAction` | a bad signature or stale timestamp; another method than POST; a body over the limit |
| `400` / `401` from `previewLoader` | no well-formed token; the site refused it or could not be reached |
| `XmlParseError` (of `@exponentialcms/richtext`) | `RichText` got XML that does not parse (during render) |

## Runtime compatibility

| Runtime | Supported | Tested in CI |
|---|---|---|
| Node.js 20, 22, 24 | yes | yes |
| React Router 7 (framework mode) | yes | not tested in CI: the tests use a stand-in that follows its rules; a daily live job runs against a real site |
| Remix 2 | yes | not tested in CI |
| Edge templates (Cloudflare, Vercel, Netlify) | yes: Web APIs only | not tested in CI |
| React 19 (`RichText`, `ExpImage`, `routerLink`) | yes (18 and later) | yes: the tests render them with `react-dom/server`; React 18 not tested in CI |
| ESM and CommonJS | yes | yes |

## Security

- **API keys stay on the server**: the client lives in a server-only module (`*.server.ts`) and runs in loaders and
  actions; the webhook secret is read from the environment there. Nothing of them reaches the browser bundle.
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

- `RichText` builds React elements (no HTML string, unsafe link addresses become text, `rel="noopener noreferrer"` on
  `_blank`); `ExpImage` uses only `http(s):` addresses and site paths.

See [docs/security.md](docs/security.md) and [docs/guide.md](docs/guide.md) for the longer how-to.

## Related packages

- [@exponentialcms/client](https://github.com/se7enxweb/exponentialcms-client): the GraphQL client, cache tags, webhooks, previews.
- [@exponentialcms/react](https://github.com/se7enxweb/exponentialcms-react): the provider, `useQuery` and the components re-exported here.
- [@exponentialcms/richtext](https://github.com/se7enxweb/exponentialcms-richtext): the rich text parser.
- [@exponentialcms/next](https://github.com/se7enxweb/exponentialcms-next): the same for the Next.js App Router.

## Documentation

Start at **[docs/README.md](docs/README.md)** (reading paths for beginners, framework developers, ops and
maintainers): [getting started](docs/getting-started.md), [installation](docs/installation.md),
[configuration](docs/configuration.md), [API reference](docs/api-reference.md), [loaders](docs/loaders.md),
[headers](docs/headers.md), [resource routes](docs/resource-routes.md), [caching](docs/caching.md),
[SSR, prerendering and edge](docs/rendering-ssr-ssg-edge.md), [security](docs/security.md),
[testing](docs/testing.md), [troubleshooting](docs/troubleshooting.md), and 8 runnable [examples](examples/README.md).

Exponential itself: [doc.exponential.earth](https://doc.exponential.earth/) and
[github.com/se7enxweb/exponential](https://github.com/se7enxweb/exponential).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) and [docs/maintainers.md](docs/maintainers.md). The checks CI runs:

```bash
npm ci
npm run lint && npm run typecheck && npm test && npm run build && npm run docs:check && npm run examples
```

## License

Available under the MIT License, the GNU Lesser General Public License v2.1 or later, or the GNU General Public
License v2.0 or later, at your choice: `MIT OR LGPL-2.1-or-later OR GPL-2.0-or-later`.

Copyright (c) 2026 7x (se7enx.com); Copyright (C) Exponential Foundation and 7x. See [LICENSING.md](LICENSING.md)
and the license texts [LICENSE-MIT](LICENSE-MIT), [LICENSE-LGPL-2.1-or-later](LICENSE-LGPL-2.1-or-later) and
[LICENSE-GPL-2.0-or-later](LICENSE-GPL-2.0-or-later).
