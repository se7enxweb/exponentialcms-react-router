# Loaders (deep dive)

**What this is.** Everything about `exponentialLoaderQuery()`: what it returns in each case, several queries in one
loader, 404s, errors, typed data, and previews. **When to use it.** Writing the loaders of pages.

Quick example:

```ts
import { data } from 'react-router';
import { exponentialLoaderQuery } from '@exponentialcms/react-router';

// import type { Route } from './+types/news';
export async function loader({ request }: Route.LoaderArgs) {
  const page = await exponentialLoaderQuery({ request }, client, '{ node(urlAlias: "news") { name } }', undefined, { cdn: 'cloudflare' });
  return data(page.data, { headers: page.headers });
}
```

## What it does, step by step

1. Reads the `Cookie` header of the request for the preview cookie (`previewCookie`, default `exp_preview`).
2. **No preview cookie:** runs `document` with `variables` through `client.execute()`, and builds headers with the
   answer's cache tags in the tag header of `cdn` (prefixed). If the tags do not fit one header: no tag header and
   `Cache-Control: no-store` (or `overflowCacheControl`). With `varyOnCookie`, adds `Vary: Cookie`.
3. **Preview cookie present (any value):** if the value is a well-formed token and `previewDocument` is set, runs
   `previewDocument` with `{ ...variables, token }`; otherwise runs `document`. Headers: `private, no-store`, no tag or
   CDN cache header, `Vary: Cookie`. `cacheTags` is `[]`.
4. Returns `{ data, headers, cacheTags, preview }`.

The request's cookies and headers are never forwarded to the API. The client sends only its own credentials.

## Several queries in one loader

Run them in parallel and merge their headers:

```ts
import { data } from 'react-router';
import { exponentialLoaderQuery, mergeHeaders } from '@exponentialcms/react-router';

// import type { Route } from './+types/news';
export async function loader({ request }: Route.LoaderArgs) {
  const [page, related] = await Promise.all([
    exponentialLoaderQuery({ request }, client, '{ node(urlAlias: "news") { name } }', undefined, { cdn: 'cloudflare' }),
    exponentialLoaderQuery({ request }, client, '{ children(parentId: 60, limit: 5) { nodes { name } } }', undefined, { cdn: 'cloudflare' }),
  ]);
  return data({ page: page.data, related: related.data }, { headers: mergeHeaders(page.headers, related.headers) });
}
```

One GraphQL document with two root fields is cheaper still: the server batches it, and you get one set of tags.

## Not found

A query answers `node: null` when the content is missing or not readable. Throw a 404 that keeps the headers, so the
404 page is tagged too and is purged when the content appears:

```ts
import { data } from 'react-router';
import { exponentialLoaderQuery } from '@exponentialcms/react-router';

// import type { Route } from './+types/$';
export async function loader({ request, params }: Route.LoaderArgs) {
  const page = await exponentialLoaderQuery<{ node: { name: string } | null }>({ request }, client, 'query ($a: String!) { node(urlAlias: $a) { name } }', { a: params['*'] ?? '' });
  if (!page.data.node) throw data(null, { status: 404, headers: page.headers });
  return data(page.data, { headers: page.headers });
}
```

React Router passes thrown responses' headers to `headers` as `errorHeaders`; merge them in your `headers` export if
your error pages should be cached: `mergeHeaders(parentHeaders, errorHeaders ?? loaderHeaders)`.

## Errors

The helper does not catch the client's errors. A network failure, a timeout, a rate limit or a GraphQL error throws an
`ExponentialError` out of the loader, which React Router shows in the nearest `ErrorBoundary`. Catch what you can
handle:

```ts
import { data } from 'react-router';
import { ExponentialError } from '@exponentialcms/client';
import { exponentialLoaderQuery } from '@exponentialcms/react-router';

// import type { Route } from './+types/news';
export async function loader({ request }: Route.LoaderArgs) {
  try {
    const page = await exponentialLoaderQuery({ request }, client, '{ node(urlAlias: "news") { name } }');
    return data(page.data, { headers: page.headers });
  } catch (error) {
    if (error instanceof ExponentialError && (error.kind === 'network' || error.kind === 'timeout' || error.kind === 'rate-limited')) {
      throw data({ message: 'The content is not available right now.' }, { status: 503, headers: { 'Cache-Control': 'no-store', 'Retry-After': '30' } });
    }
    throw error;
  }
}
```

Never cache an error page that came from a failure of the CMS: `no-store`.

## Typed data

Pass the answer's type as the first type parameter, or a `TypedDocument` made with `gql` of the client (or generated
by `@exponentialcms/codegen`):

```ts
import { gql } from '@exponentialcms/client';
import { exponentialLoaderQuery } from '@exponentialcms/react-router';

const Page = gql<{ node: { name: string; published: string | null } | null }, { alias: string }>`
  query Page($alias: String!) { node(urlAlias: $alias) { name published } }
`;
const page = await exponentialLoaderQuery({ request }, client, Page, { alias: 'news' });
page.data.node?.published; // string | null | undefined
```

`useLoaderData<typeof loader>()` in the component then has the same type.

## Previews

Give `previewDocument` the same shape as `document`, by aliasing the preview field:

```ts
const PAGE_QUERY = 'query Page($alias: String!) { node(urlAlias: $alias) { name } }';
const DRAFT_QUERY = 'query Draft($alias: String!, $token: String!) { node: preview(token: $token) { name } }';
```

The draft query gets every variable of the page query plus `token`. It must declare `$token`; variables it does not
declare are ignored by GraphQL, so it may leave out the ones it does not need. See [resource-routes.md](resource-routes.md) for the routes that set the cookie.

## Cancelling

The query gets the loader's `request.signal`: when the visitor leaves, or React Router replaces the navigation, the
request to Exponential stops and the loader throws the client's `ExponentialAbortError` (React Router ignores a
cancelled loader). Pass `signal` to use another one, for example a deadline:

```ts
import { exponentialLoaderQuery } from '@exponentialcms/react-router';

const page = await exponentialLoaderQuery({ request }, client, 'query ($alias: String!) { node(urlAlias: $alias) { name } }', { alias: 'news' }, {
  signal: AbortSignal.any([request.signal, AbortSignal.timeout(5_000)]),
});
```

## Limits

- Any value of the preview cookie makes the page private. A visitor who has a stale cookie gets private pages until it
  expires (10 minutes by default) or `/api/preview/exit` drops it.
- `cacheTags` of a preview is empty by design: a draft must never be tagged in a shared cache.
