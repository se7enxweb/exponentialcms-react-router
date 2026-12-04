# Documentation of @exponentialcms/react-router

**What this is.** The map of every page about `@exponentialcms/react-router`: Exponential in React Router 7
(framework mode) and Remix, with tagged loaders, merged headers, webhook purges and draft previews. **When to use it.**
Start here.

Quick example:

```ts
import { data } from 'react-router';
import { exponentialLoaderQuery, mergeHeaders } from '@exponentialcms/react-router';

// import type { Route } from './+types/$';
export async function loader({ request }: Route.LoaderArgs) {
  const page = await exponentialLoaderQuery({ request }, client, '{ node(urlAlias: "news") { name } }', undefined, { cdn: 'cloudflare' });
  return data(page.data, { headers: page.headers });
}
export const headers: Route.HeadersFunction = ({ loaderHeaders, parentHeaders }) => mergeHeaders(parentHeaders, loaderHeaders);
```

## Start here

| You are | Read, in this order |
|---|---|
| **new to Exponential or this package** | [getting-started.md](getting-started.md), [exponential-background.md](exponential-background.md), [examples 01 to 03](../examples/README.md), [glossary.md](glossary.md) |
| **a framework developer** | [loaders.md](loaders.md), [headers.md](headers.md), [resource-routes.md](resource-routes.md), [caching.md](caching.md), [rendering-ssr-ssg-edge.md](rendering-ssr-ssg-edge.md), [testing.md](testing.md), [remix.md](remix.md) |
| **operations** | [caching.md](caching.md), [security.md](security.md), [performance.md](performance.md), [troubleshooting.md](troubleshooting.md), [errors-and-retries.md](errors-and-retries.md) |
| **a maintainer** | [maintainers.md](maintainers.md), [api-reference.md](api-reference.md), [upgrading.md](upgrading.md) |

## All pages

| Page | Covers |
|---|---|
| [getting-started.md](getting-started.md) | the first hour, step by step |
| [installation.md](installation.md) | package managers, dependencies, compatibility |
| [configuration.md](configuration.md) | every option and parameter |
| [api-reference.md](api-reference.md) | every export, generated from the source |
| [guide.md](guide.md) | the one-page tour |
| [loaders.md](loaders.md) | `exponentialLoaderQuery` in depth |
| [headers.md](headers.md) | the `headers` export and the merge rules |
| [resource-routes.md](resource-routes.md) | the webhook action and the preview loaders |
| [remix.md](remix.md) | Remix 2 |
| [authentication.md](authentication.md) | which client for which route |
| [errors-and-retries.md](errors-and-retries.md) | what fails where |
| [caching.md](caching.md) | tags, lifetimes, CDNs, purges |
| [rendering-ssr-ssg-edge.md](rendering-ssr-ssg-edge.md) | SSR, prerendering, edge |
| [i18n.md](i18n.md) | languages |
| [testing.md](testing.md) | tests without a site |
| [security.md](security.md) | protections and your part |
| [performance.md](performance.md) | costs and the checklist |
| [troubleshooting.md](troubleshooting.md), [faq.md](faq.md) | help |
| [exponential-background.md](exponential-background.md), [glossary.md](glossary.md) | the server and the terms |
| [upgrading.md](upgrading.md), [maintainers.md](maintainers.md) | policy and development |

Blocks that need React Router's generated route types show the typegen import as a comment; CI compiles every block.
