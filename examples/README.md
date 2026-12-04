# Examples

**What this is.** Runnable programs that cover every export of `@exponentialcms/react-router`. Each runs against the
mock site in [`_mock/site.ts`](_mock/site.ts) and a React Router stand-in in [`_mock/router.ts`](_mock/router.ts),
asserts its results, and runs in CI. **When to use it.** Copy the one closest to your route.

Quick example, run them all:

```bash
npm ci && npm run build && npm run examples
```

| # | Example | Shows |
|---|---|---|
| 01 | [loader-query](01-loader-query/) | `exponentialLoaderQuery`, `LoaderArgsLike`, `LoaderQueryResult`, a 404 with headers |
| 02 | [cdn-tag-headers](02-cdn-tag-headers/) | `tagHeaderName`, `tagHeaders`, `cdn`, `prefix`, `overflowCacheControl` |
| 03 | [previews-in-loaders](03-previews-in-loaders/) | `previewDocument`, `previewCookie`, `varyOnCookie` |
| 04 | [merge-headers](04-merge-headers/) | `mergeHeaders` for public pages |
| 05 | [private-pages](05-private-pages/) | `mergeHeaders` keeping drafts and cookies private |
| 06 | [webhook-action](06-webhook-action/) | `webhookAction`, `WebhookActionOptions`, `DEFAULT_BODY_LIMIT` |
| 07 | [preview-routes](07-preview-routes/) | `previewLoader`, `previewExitLoader` |
| 08 | [route-tree](08-route-tree/) | a layout and a page route, merged headers, a preview under a public layout |

In an app, import `data` from `react-router` (or `json` from `@remix-run/node` in Remix) instead of the stand-in.
