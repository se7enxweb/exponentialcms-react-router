# 03: Previews in loaders

**Shows:** the `previewDocument`, `previewCookie` and `varyOnCookie` options of `exponentialLoaderQuery()`, and
`LoaderQueryResult.preview`.

```bash
npm run build && npm run examples -- 03
```

| Request | Document run | Headers | `cacheTags` |
|---|---|---|---|
| no preview cookie | `document` | the tag header of the CDN (`Vary: Cookie` only with `varyOnCookie`) | the answer's tags |
| preview cookie with a well-formed token, `previewDocument` given | `previewDocument` with the variables plus `token` | `private, no-store`, `Vary: Cookie`, no tag or CDN cache header | `[]` |
| preview cookie, malformed token or no `previewDocument` | `document` | as above: private | `[]` |

Alias the preview field as the normal field (`node: preview(token: $token)`) so the page component reads the same
shape in both cases.
