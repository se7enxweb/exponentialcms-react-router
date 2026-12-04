# 05: Private pages stay private

**Shows:** the private rules of `mergeHeaders()`.

```bash
npm run build && npm run examples -- 05
```

| Any part has | Result |
|---|---|
| `Cache-Control` with `private` or `no-store` | `private, no-store`, no tag header, no CDN cache header, `Vary: Cookie` |
| a `Set-Cookie` header | the same, and the cookie is kept |
| a CDN cache header (`Surrogate-Control`, `CDN-Cache-Control` ...) with `private` or `no-store` | the same |
| more tags than one header holds, after merging | `Cache-Control: no-store`, no tag and no CDN cache header |

A public parent can never make a draft or a signed-in page public again.
