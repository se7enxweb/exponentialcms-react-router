# Getting started

**What this is.** A step-by-step first hour with `@exponentialcms/react-router`: a client module, a page loader with
cache tags, a `headers` export, a webhook route that purges, and draft previews. **When to use it.** You have a React
Router 7 app in framework mode (or a Remix 2 app) and an Exponential site with the GraphQL API switched on.

Quick example, a page route:

```ts
import { data } from 'react-router';
import { exponentialLoaderQuery, mergeHeaders } from '@exponentialcms/react-router';
import { client } from '~/lib/exponential.server';

// import type { Route } from './+types/$';   (React Router's typegen)
export async function loader({ request, params }: Route.LoaderArgs) {
  const page = await exponentialLoaderQuery({ request }, client, 'query ($alias: String!) { node(urlAlias: $alias) { name } }', { alias: params['*'] ?? '' }, { cdn: 'cloudflare' });
  return data(page.data, { headers: page.headers });
}

export const headers: Route.HeadersFunction = ({ loaderHeaders, parentHeaders }) => mergeHeaders(parentHeaders, loaderHeaders);
```

## Before you start

| You need | Check |
|---|---|
| React Router 7 in framework mode (`@react-router/dev`), or Remix 2 | `npx react-router --version` |
| Node.js 20 or later on the server | `node --version` |
| an Exponential 6 site with the GraphQL API on in a siteaccess | `curl -s https://<host>/api/graphql -H 'Content-Type: application/json' -d '{"query":"{siteaccess{name}}"}'` |
| (for revalidation) a webhook end point on the site and its signing secret | `./console exp:graphql:webhooks` |

No site yet? The examples run against a mock: `npm run build && npm run examples` in this repository.

## Step 1: install

```bash
npm install @exponentialcms/client @exponentialcms/react-router
```

The client is a peer dependency, so your app decides its version. React Router itself is not a dependency of this
package: its types are structural.

## Step 2: a server-only client module

Keep the client in a module whose name ends in `.server.ts`. React Router never bundles such a module for the
browser, so a key or a private site address cannot leak into it.

```ts
// app/lib/exponential.server.ts
import { createClient } from '@exponentialcms/client';

export const client = createClient({
  url: process.env['EXPONENTIAL_URL'] ?? 'https://www.example.com',
  siteaccess: process.env['EXPONENTIAL_SITEACCESS'] ?? 'site',
});
```

Use an anonymous client (no `auth`) for pages a CDN caches: the page then shows exactly what every visitor may see.

## Step 3: a page loader

```ts
// app/routes/$.tsx
import { data } from 'react-router';
import { exponentialLoaderQuery } from '@exponentialcms/react-router';
import { client } from '~/lib/exponential.server';

const PAGE_QUERY = 'query Page($alias: String!) { node(urlAlias: $alias) { name } }';

// import type { Route } from './+types/$';
export async function loader({ request, params }: Route.LoaderArgs) {
  const page = await exponentialLoaderQuery<{ node: { name: string } | null }>({ request }, client, PAGE_QUERY, { alias: params['*'] ?? '' }, { cdn: 'cloudflare' });
  if (!page.data.node) throw data(null, { status: 404, headers: page.headers });
  return data(page.data, { headers: page.headers });
}
```

The answer's purge tags (`ez-all c58 l60 ...`) go into the CDN's tag header (`Cache-Tag` for Cloudflare). See
[loaders.md](loaders.md).

## Step 4: the `headers` export

React Router sends the headers of the deepest route that exports `headers`. Merge so the page keeps the tags of its
parents (a menu in the layout) too:

```ts
import { mergeHeaders } from '@exponentialcms/react-router';

// import type { Route } from './+types/$';
export const headers: Route.HeadersFunction = ({ loaderHeaders, parentHeaders }) => mergeHeaders(parentHeaders, loaderHeaders);
```

Set your own `Cache-Control` in the loader (for example `public, max-age=0, s-maxage=300`); `mergeHeaders` keeps the
strictest of all parts. See [headers.md](headers.md).

## Step 5: purge on publish

A resource route (no default export) receives Exponential's webhooks:

```ts
// app/routes/api.revalidate.ts
import { webhookAction } from '@exponentialcms/react-router';

export const action = webhookAction({
  secret: process.env['EXPONENTIAL_WEBHOOK_SECRET'] ?? 'set-me',
  invalidate: (tags) => cdn.purgeTags(tags),
});
```

On the site:

```bash
./console exp:graphql:webhooks --add=front --url=https://www.example.com/api/revalidate \
    --events=publish,update,move,hide,reveal,trash,delete,clear --apply
```

## Step 6: previews

```ts
// app/routes/api.preview.ts
import { previewLoader } from '@exponentialcms/react-router';
import { client } from '~/lib/exponential.server';

export const loader = previewLoader({ client });
```

Then give the page loader a `previewDocument` (step 3). See [resource-routes.md](resource-routes.md).

## Where next

| You want to | Read |
|---|---|
| understand every option | [configuration.md](configuration.md) |
| caching and purging end to end | [caching.md](caching.md) |
| SSR, prerendering, edge deployments | [rendering-ssr-ssg-edge.md](rendering-ssr-ssg-edge.md) |
| Remix 2 | [remix.md](remix.md) |
| tests without a site | [testing.md](testing.md) |
| every export | [api-reference.md](api-reference.md) |
