# 08: A route tree

**Shows:** a document request through a root layout and a page route: both loaders use `exponentialLoaderQuery()`,
and the page's `headers` export merges with `mergeHeaders(parentHeaders, loaderHeaders)`.

```bash
npm run build && npm run examples -- 08
```

The visitor's page carries the tags of the menu and of the page, and the shorter shared lifetime. An editor with the
preview cookie gets the draft, and the page stays private although the layout is public. The request pipeline is a
stand-in (`examples/_mock/router.ts`) that follows React Router's rules for `headers`.
