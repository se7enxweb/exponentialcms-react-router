# 01: A loader query

**Shows:** `exponentialLoaderQuery()`, `LoaderArgsLike`, `LoaderQueryResult`, the `cdn` option, and a 404 that keeps
the headers.

```bash
npm run build && npm run examples -- 01
```

The loader runs the query with the client of the site, returns `data(page.data, { headers: page.headers })`, and the
page is tagged `Cache-Tag: ez-all,c58,...` for Cloudflare. The visitor's cookies are never sent to the API: the client
uses only its own credentials. React Router's `data()` comes from a stand-in in `examples/_mock/router.ts`; in an app,
import it from `react-router`.
