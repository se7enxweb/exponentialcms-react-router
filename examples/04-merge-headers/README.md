# 04: Merging headers

**Shows:** `mergeHeaders()` for public pages: Cache-Control and CDN cache headers by the strictest rule, tags joined,
`Vary` combined, the later part winning for other headers.

```bash
npm run build && npm run examples -- 04
```

React Router uses the headers of the deepest route that exports `headers`. Merge its loader headers with the parents'
(`mergeHeaders(parentHeaders, loaderHeaders)`) so the page carries every tag and the shortest lifetime of everything it
shows. The full rule table is in [docs/headers.md](../../docs/headers.md); private pages are in example 05.
