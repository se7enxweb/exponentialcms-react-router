# Configuration reference

**What this is.** Every option and parameter of `@exponentialcms/react-router`, with its type, default and an example.
**When to use it.** Whenever you set an option and want to know exactly what it does.

Quick example, a loader query with every option set:

```ts
import { exponentialLoaderQuery } from '@exponentialcms/react-router';

const page = await exponentialLoaderQuery({ request }, client, 'query ($alias: String!) { node(urlAlias: $alias) { name } }', { alias: 'news' }, {
  cdn: 'fastly',
  prefix: 'blog-',
  previewCookie: 'exp_preview',
  previewDocument: 'query ($alias: String!, $token: String!) { node: preview(token: $token) { name } }',
  overflowCacheControl: 'public, max-age=60',
  varyOnCookie: false,
  signal: AbortSignal.timeout(5_000),
});
```

## `exponentialLoaderQuery(args, client, document, variables?, options?)`

| Parameter | Type | Default | Description |
|---|---|---|---|
| `args` | `LoaderArgsLike` (`{ request, params?, context? }`) | (required) | the loader's argument; only `request` is read |
| `client` | `Pick<ExponentialClient, 'execute'>` | (required) | a client of the site; a stand-in with `execute` works in tests |
| `document` | `TypedDocument \| string` | (required) | the query |
| `variables` | `Record<string, unknown>` | none | its variables |
| `options` | `LoaderQueryOptions` | `{}` | below |

### `LoaderQueryOptions`

| Option | Type | Default | Description |
|---|---|---|---|
| `cdn` | `'cloudflare' \| 'fastly' \| 'netlify' \| 'akamai' \| 'exponential'` | `exponential` | which tag header is written: `Cache-Tag`, `Surrogate-Key`, `Netlify-Cache-Tag`, `Edge-Cache-Tag`, `X-Exponential-Cache-Tags` |
| `prefix` | `string` | `''` | put in front of every tag (several sites in one CDN zone); letters, digits, `_ . -`; anything else throws `TypeError` |
| `previewCookie` | `string` | `exp_preview` | the cookie that marks a preview request; must equal the `cookieName` of `previewLoader` |
| `previewDocument` | `TypedDocument \| string` | none | the query for a preview request, run with the variables plus `token`; without it, preview requests run `document` (still private) |
| `overflowCacheControl` | `string` | `no-store` | `Cache-Control` when the tags do not fit one header (16 000 characters) |
| `varyOnCookie` | `boolean` | `false` | add `Vary: Cookie` to public answers too (previews always get it) |
| `signal` | `AbortSignal` | the loader's `request.signal` | cancels the query; a cancelled query throws `ExponentialAbortError` |

Returns `LoaderQueryResult<TData>`:

| Field | Type | Description |
|---|---|---|
| `data` | `TData` | the data of the answer |
| `headers` | `Headers` | the tag header (or the private headers of a preview); return them from the loader and merge them in `headers` |
| `cacheTags` | `string[]` | the purge tags of the answer; `[]` for a preview |
| `preview` | `boolean` | `true` when the request carried the preview cookie (any value) |

## `mergeHeaders(...all)`

| Parameter | Type | Description |
|---|---|---|
| `all` | `(HeadersInit \| null \| undefined)[]` | header sets, parents first; `null` and `undefined` are skipped |

Returns a new `Headers`. The rules are in [headers.md](headers.md).

## `tagHeaders(tags, cdn, prefix?, overflowCacheControl?)` and `tagHeaderName(cdn)`

| Parameter | Type | Default | Description |
|---|---|---|---|
| `tags` | `Iterable<string>` | (required) | the cache tags |
| `cdn` | `CdnName` | (required) | the CDN |
| `prefix` | `string` | `''` | put in front of every tag |
| `overflowCacheControl` | `string` | `no-store` | `Cache-Control` when the tags do not fit |

## `webhookAction(options)`

`WebhookActionOptions` = the client's `WebhookReceiverOptions` plus `limitBytes`:

| Option | Type | Default | Description |
|---|---|---|---|
| `secret` | `string` | (required) | the end point's signing secret; empty throws `TypeError` when the action is built |
| `invalidate` | `(tags, event) => void \| Promise<void>` | (required) | purges the tags (your CDN, cache or `revalidate`); a throw answers 500 and the site retries |
| `tagPrefix` | `string` | `''` | put in front of every tag; use the same as `prefix` in loaders |
| `onEvent` | `(event, info) => void \| Promise<void>` | none | after `invalidate`, with `{ name, tags, delivery }` |
| `toleranceSeconds` | `number` | `300` | the timestamp window |
| `rememberDeliveries` | `number` | `1000` | delivery ids remembered per process to drop repeats; `0` remembers none |
| `limitBytes` | `number` | `DEFAULT_BODY_LIMIT` (1 048 576) | the largest body; a positive integer, checked when the action is built (`TypeError`); 413 beyond. Wins over `maxBodyBytes` |
| `maxBodyBytes` | `number` | | ignored here: `limitBytes` is passed as the receiver's `maxBodyBytes` |

## `previewLoader(options)` and `previewExitLoader(options?)`

The options of the client's `createPreviewHandler`:

| Option | Type | Default | Description |
|---|---|---|---|
| `client` | `Pick<ExponentialClient, 'request'>` | (required, `previewLoader` only) | checks the token; an anonymous client is enough |
| `maxAgeSeconds` | `number` | `600` | cookie lifetime (at least 1); the token's own expiry still applies |
| `cookieName` | `string` | `exp_preview` | letters, digits, `_`, `-`; `__Host-exp_preview` on shared domains; use the same in both loaders and as `previewCookie` |
| `secure` | `boolean` | `true` on `https:` | set `true` behind a proxy that ends TLS |
| `path` | `string` | `/` | the cookie's `Path` |

## Constants

| Export | Value |
|---|---|
| `DEFAULT_BODY_LIMIT` | `1048576` |

## Environment variables (by convention)

| Name | Holds |
|---|---|
| `EXPONENTIAL_URL` | the site address |
| `EXPONENTIAL_SITEACCESS` | the siteaccess |
| `EXPONENTIAL_API_KEY` | a key, only for loaders that read restricted content (never for CDN-cached pages) |
| `EXPONENTIAL_WEBHOOK_SECRET` | the webhook end point's signing secret |

The package reads none of them itself.
