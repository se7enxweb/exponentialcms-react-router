# Testing with the mock

**What this is.** How to test loaders, `headers` exports and resource routes that use this package, without a site
and without starting React Router. **When to use it.** Unit tests and CI.

Quick example, a loader tested with a fake fetch:

```ts
import assert from 'node:assert/strict';
import { createClient } from '@exponentialcms/client';
import { exponentialLoaderQuery } from '@exponentialcms/react-router';

const fake = createClient({
  url: 'https://cms.test',
  fetch: async () => new Response(JSON.stringify({ data: { node: { name: 'News' } } }), { headers: { 'Content-Type': 'application/json', 'X-Exponential-Cache-Tags': 'ez-all c58' } }),
});
const page = await exponentialLoaderQuery({ request: new Request('https://www.test/news') }, fake, '{ node(urlAlias: "news") { name } }', undefined, { cdn: 'cloudflare' });
assert.equal(page.headers.get('Cache-Tag'), 'ez-all,c58');
```

## Why it is easy

Every export takes a Web `Request` (or `{ request }`) and returns data, `Headers` or a `Response`. A test builds a
`Request`, calls the function, and checks the result. No server, no router, no browser.

## The mock site

[`examples/_mock/site.ts`](../examples/_mock/site.ts) is a fetch that answers like `/api/graphql`: by operation name,
with cache tags, request ids and the server's error shapes. Copy it into your tests. The examples show every case.

| To test | Do |
|---|---|
| a page loader | build a `Request`, call `loader({ request, params })`, check `data` and the headers |
| a preview | add `Cookie: exp_preview=exp1.x` to the request; check `private, no-store` and that the draft query ran |
| a `headers` export | call it with `{ loaderHeaders, parentHeaders }` built from plain objects |
| the webhook action | sign a body with the client's `signWebhook` and POST it (see example 06) |
| the preview loaders | a mock that answers `ExponentialPreviewCheck` (see example 07) |
| the whole route tree | the stand-in pipeline of [`examples/_mock/router.ts`](../examples/_mock/router.ts) (see example 08) |

## Testing a headers export

```ts
import assert from 'node:assert/strict';
import { mergeHeaders } from '@exponentialcms/react-router';

const headers = ({ loaderHeaders, parentHeaders }: { loaderHeaders: Headers; parentHeaders: Headers }) => mergeHeaders(parentHeaders, loaderHeaders);
const out = headers({
  parentHeaders: new Headers({ 'Cache-Control': 'public, s-maxage=3600', 'Cache-Tag': 'pl2' }),
  loaderHeaders: new Headers({ 'Cache-Control': 'public, s-maxage=300', 'Cache-Tag': 'c58' }),
});
assert.equal(out.get('Cache-Control'), 'public, s-maxage=300');
assert.equal(out.get('Cache-Tag'), 'pl2,c58');
```

## In a real app

React Router's own testing tools (`createRoutesStub`) render components with loaders. Pass the mock site's `fetch` to
the client your loaders import (a test module that exports a client made with `fetch: site.fetch`).

## Contract tests

Run a few tests against a test site (never production): the package's CI does so against a demo site in a container
(`npm run test:contract`).
