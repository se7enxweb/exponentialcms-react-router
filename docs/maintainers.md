# Maintainer guide

**What this is.** How `@exponentialcms/react-router` is built, tested and released, and how to extend it.
**When to use it.** Before a pull request or a release.

Quick example, everything CI runs:

```bash
npm ci
npm run lint && npm run typecheck && npm test && npm run build && npm run check:cjs && npm run docs:check && npm run examples && npm pack --dry-run
```

## Architecture

```text
src/
  index.ts     the public API
  loader.ts    exponentialLoaderQuery: data, tag headers, previews
  headers.ts   tagHeaderName, tagHeaders, mergeHeaders and its strictest-rule parser
  routes.ts    webhookAction, previewLoader, previewExitLoader (thin wrappers of the client's receiver and handlers)
test/          node:test unit tests with a fake fetch
contract/      tests against a demo site
examples/      runnable examples; _mock/site.ts (the API) and _mock/router.ts (a React Router stand-in)
scripts/       build, tests, API reference, doc check, examples
```

Design rules:

- **No import of react-router or Remix.** Types are structural (`LoaderArgsLike`), so the package works with both
  and with every version whose loaders get a Web `Request`.
- **Private wins.** Nothing in the package may make an answer more public than one of its parts: `public` survives a
  merge only when every part has it.
- **The client does the security work.** Signatures, body limits, token checks, safe redirects and tag rules live in
  `@exponentialcms/client`; this package wires them into routes. Fix such things there.

## Scripts

| Script | Does |
|---|---|
| `build` | ESM and CommonJS builds into `dist/` |
| `typecheck`, `lint`, `test` | as usual; tests in `test/` |
| `test:contract` | against `EXPONENTIAL_CONTRACT_URL` |
| `check:cjs` | requires the CommonJS build |
| `docs:api` | writes `docs/api-reference.md` from the TSDoc |
| `docs:check` | fails on a stale API reference or an export without an example; type-checks every code block against the build, with `scripts/doc-globals.d.ts` and `scripts/doc-shims.d.ts` |
| `examples` | compiles and runs `examples/*/main.ts` |

Run builds niced on shared hosts (`nice -n 15`).

## CI

`ci.yml`: lint, typecheck, test, build, `check:cjs`, `docs:check`, `examples`, pack, on Node 20, 22 and 24; contract
tests against a demo site. `live.yml`: a daily run against a live Exponential 6 site.

## Documentation rules

- Every export has a TSDoc summary and a ```` ```ts ```` `@example`; `docs:check` enforces it.
- `docs/api-reference.md` is generated: never edit it by hand.
- Blocks that need React Router's typegen show `// import type { Route } from './+types/<route>'` as a comment and
  get `Route` from `scripts/doc-globals.d.ts`; React Router and Remix themselves are declared in
  `scripts/doc-shims.d.ts`. Keep those declarations in line with the frameworks' real types.
- The README's top block belongs to the SDK's quick-start tooling; add content below it.

## Adding things

**A CDN.** CDN names and headers come from the client (`CdnName`, `cdnCacheTagHeaders`). Add the CDN there first, then
add it to `TAG_HEADERS` in `src/headers.ts`, test `mergeHeaders` with its header, and document it in
[headers.md](headers.md) and [caching.md](caching.md).

**A Cache-Control directive in the merge.** Extend `strictest()` in `src/headers.ts`, decide whether "any" or "every"
part must have it, add a row to the table in [headers.md](headers.md), and test it.

**An option of `exponentialLoaderQuery`.** Add it to `LoaderQueryOptions` with a TSDoc comment stating the default,
keep the default behavior unchanged, test it, and add a row to [configuration.md](configuration.md).

**A new datatype or field of the server.** Nothing to do here: the package passes queries and data through. Types for
fields come from `@exponentialcms/codegen`; regenerate them from the site's schema there when `schemaHash` changes.

## Release checklist

A published version is permanent: never change, move or re-publish a version or a tag.

1. Choose the version by [upgrading.md](upgrading.md); check existing tags (`git tag -l 'v*' --sort=version:refname`)
   and npm versions first.
2. Raise the peer range of `@exponentialcms/client` if the package needs newer client behavior.
3. Update `version` and the `CHANGELOG.md` heading in one commit; CI green on `main`.
4. `npm pack` and inspect the tarball.
5. A maintainer tags, publishes with the maintainers' credentials, and writes the GitHub release.
