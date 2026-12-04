# Errors and retries

**What this is.** What fails where in this package, what each route answers, and how errors of the client reach your
loaders. **When to use it.** Writing error boundaries and reading logs.

Quick example, turning an unreachable site into a 503 that nothing caches:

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
    if (error instanceof ExponentialError && error.kind !== 'graphql') {
      throw data(null, { status: 503, headers: { 'Cache-Control': 'no-store', 'Retry-After': '30' } });
    }
    throw error;
  }
}
```

## Errors by export

| Export | Throws | Answers |
|---|---|---|
| `exponentialLoaderQuery` | every `ExponentialError` of the client (network, timeout, rate limit, GraphQL errors) | |
| `tagHeaders`, `exponentialLoaderQuery` with a bad `prefix` | `TypeError` | |
| `mergeHeaders` | nothing | |
| `webhookAction(options)` (building) | `TypeError` for an empty secret or a `limitBytes` that is not a positive integer | |
| the webhook action (running) | what `invalidate` or `onEvent` throws | 405, 500, 413, 401, 400, 200, 204 ([resource-routes.md](resource-routes.md#what-happens-to-a-request)) |
| `previewLoader(options)` (building) | `TypeError` for an invalid cookie name, path or max age | |
| the preview loader (running) | nothing | 307, 400, 401, 405, 503 |
| `previewExitLoader(options)` (building) | `TypeError` for an invalid cookie name or path | |

## Errors of the client in loaders

`exponentialLoaderQuery` does not catch. The client already retried what is safe to retry (network errors, timeouts,
502/503/504, short rate limits). What reaches the loader:

| `error.kind` | Meaning | A page should |
|---|---|---|
| `graphql` with `codes` `VALIDATION`/`PARSE` | the query does not fit the schema (a deploy problem) | 500, alert |
| `graphql` with `FORBIDDEN` | the client may not read it | 403 or a sign-in page |
| `rate-limited` | over the site's rate limit | 503 with `Retry-After`, `no-store` |
| `shield-challenge` | the site's request shield wants a browser check | exempt `/api/**` on the site |
| `network`, `timeout`, `http` 5xx | the site is not reachable | 503, `no-store`; serve a stale copy if you have one |

Content that does not exist or is not readable is not an error: `node` is `null`. Throw a 404 for it
([loaders.md](loaders.md#not-found)).

## Retries

The package adds no retries of its own. Configure them on the client (`retry`, `timeoutMs`). For pages, prefer a short
timeout (a few seconds) and a stale CDN copy (`stale-if-error`) over long retries that keep the visitor waiting.

## The webhook action and retries

The site retries a delivery that did not get a 2xx answer, for hours. Let `invalidate` throw when a purge fails:
the action answers 500, the delivery is not remembered, and the retry runs the purge again.
