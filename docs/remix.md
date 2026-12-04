# Remix 2

**What this is.** How to use `@exponentialcms/react-router` in a Remix 2 app, and what differs from React Router 7.
**When to use it.** Your app is still on Remix (`@remix-run/*`).

Quick example:

```ts
import { json, type HeadersFunction, type LoaderFunctionArgs } from '@remix-run/node';
import { exponentialLoaderQuery, mergeHeaders } from '@exponentialcms/react-router';

export async function loader({ request }: LoaderFunctionArgs) {
  const page = await exponentialLoaderQuery({ request }, client, '{ node(urlAlias: "news") { name } }', undefined, { cdn: 'cloudflare' });
  return json(page.data, { headers: page.headers });
}

export const headers: HeadersFunction = ({ loaderHeaders, parentHeaders }) => mergeHeaders(parentHeaders, loaderHeaders);
```

## What is the same

The package imports nothing of either framework. Every export takes `{ request }` and returns data, `Headers` or a
`Response`, so the loaders, the `headers` export, and the three resource routes work unchanged.

## What differs

| | React Router 7 | Remix 2 |
|---|---|---|
| return data with headers | `data(value, { headers })` from `react-router` | `json(value, { headers })` from `@remix-run/node` (or `-cloudflare`, `-deno`) |
| route types | typegen: `Route.LoaderArgs`, `Route.HeadersFunction` | `LoaderFunctionArgs`, `HeadersFunction` from `@remix-run/node` |
| a server-only module | `*.server.ts` | `*.server.ts` |
| resource routes | a route file without a default export | the same |
| `headers` semantics | the deepest route's `headers` export | the same |

## Migrating to React Router 7

Remix's upgrade guide moves an app to React Router 7. For this package, change `json(...)` to `data(...)` and the
types to the generated `Route` ones; nothing else.
