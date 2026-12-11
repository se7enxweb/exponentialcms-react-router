# Changelog

## 1.0.3 (2026-12-10)

- Updated: Published from GitHub Actions with npm provenance: the package page on npmjs.com links the commit
  and the workflow run that built this version. The code is the same as in 1.0.2.

## 1.0.2 (2026-12-09)

The first release on npm. The GitHub tag v1.0.0 marks an earlier state of this work and was never published
to npm; everything since the start of the package is listed here.

- Updated: The examples and the caching guides expect the purge tags Exponential sends with an event: besides
  `c<object>`, `l<node>`, `pl<parent>` and `l<parent>`, also `p<parent>` (lists deeper than the children) and `dq`
  (search answers), as the client's `tagsForEvent()` returns them.
- Updated: The development pin of @exponentialcms/client follows its main branch (378605d): a content event now
  also purges the tag `dq` (the client's `tagsForEvent()`), and the webhook test expects it.
- Added: `RichText`, `ExpImage` and `safeImageUrl`, the components of `@exponentialcms/react`, and `routerLink(Link)`,
  which renders links into the site with React Router's `Link` and every other link as a plain `<a>`.
  `@exponentialcms/react`, `@exponentialcms/richtext` and `react` are peers now.
- Updated: README follows the package standard (install, quick start, API reference, configuration, errors,
  runtime compatibility with what CI really tests, security, related packages, documentation, contributing).
- Updated: The license expression is `MIT OR LGPL-2.1-or-later OR GPL-2.0-or-later`, in that order everywhere.
  LICENSING.md explains the choice, the texts are in the root (LICENSE-*) and in LICENSES/ with REUSE.toml, so
  GitHub and npm both detect the licenses.
- Added: CONTRIBUTING.md, and the release workflow: a tag `v<version>` on main publishes the package to npm with
  provenance after the release gates (metadata, license, docs, npm pack contents, publint, Are the types wrong?).
- Added: `exponentialLoaderQuery` passes the loader's `request.signal` (or a `signal` option) to the query, so a visitor
  who leaves cancels it.
- Updated: `mergeHeaders` keeps `public` only when every part has it, in Cache-Control and in every CDN cache header: one
  part's `public` never makes a page with other parts public.
- Updated: documentation: a guide per topic, deep dives on loaders, headers and resource routes, Remix notes, an API
  reference generated from TSDoc with an example for every export, and 8 runnable examples against a mock site;
  CI type-checks every code block and runs the examples.
- Added: `exponentialLoaderQuery()`: data and headers of a loader, the purge tags in the tag header of the CDN, and the
  draft (`previewDocument` with the token as a variable) as `private, no-store` with the preview cookie.
- Added: `mergeHeaders()`, `tagHeaders()` and `tagHeaderName()` for the `headers` export of routes.
- Added: `webhookAction()`, `previewLoader()` and `previewExitLoader()` for resource routes.
- Updated: `mergeHeaders()` takes the strictest of all parts: a private part or a `Set-Cookie` makes the page private
  and drops every CDN cache header (`makePrivate` of the client); Cache-Control and each CDN cache header are merged
  with `no-cache` winning and `max-age`/`s-maxage` compared separately; Vary is combined.
- Updated: previews get `Vary: Cookie` and no CDN cache header; tags that do not fit give `no-store`
  (`overflowCacheControl` replaces `fallbackMaxAge`); `varyOnCookie` for public answers; the webhook action verifies
  over the exact bytes through the client's receiver and checks `limitBytes` when it is built.
