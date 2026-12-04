# 02: CDN tag headers

**Shows:** `tagHeaderName()`, `tagHeaders()`, and the `cdn`, `prefix` and `overflowCacheControl` options of
`exponentialLoaderQuery()`.

```bash
npm run build && npm run examples -- 02
```

| `cdn` | Header | Separator |
|---|---|---|
| `cloudflare` | `Cache-Tag` | `,` |
| `fastly` | `Surrogate-Key` | space |
| `netlify` | `Netlify-Cache-Tag` | `,` |
| `akamai` | `Edge-Cache-Tag` | `,` |
| `exponential` (default) | `X-Exponential-Cache-Tags` | space |

Tags are never cut. When they do not fit one header, the page gets no tag header and `Cache-Control: no-store`, or the
value of `overflowCacheControl` if a short stale period is acceptable.
