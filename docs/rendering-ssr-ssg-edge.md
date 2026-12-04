# SSR, prerendering and edge deployments

**What this is.** How the package behaves in each way React Router renders: server rendering per request,
prerendering at build time, client navigation, and edge runtimes. **When to use it.** Choosing a rendering mode and a
deployment target.

Quick example, a prerendered route list from the site's content:

```ts
// react-router.config.ts
import { createClient, gql } from '@exponentialcms/client';

const Aliases = gql<{ children: { nodes: { urlAlias: string | null }[] } }>`{ children(parentId: 2, depth: 3, limit: 100) { nodes { urlAlias } } }`;

export default {
  ssr: true,
  async prerender() {
    const site = createClient({ url: process.env['EXPONENTIAL_URL'] ?? 'https://www.example.com' });
    const { children } = await site.request(Aliases);
    return ['/', ...children.nodes.flatMap((n) => (n.urlAlias ? [`/${n.urlAlias}`] : []))];
  },
};
```

## Server rendering (the default)

Loaders run on the server for every document request. Everything in this package is made for it: tags and lifetimes
for the CDN, private headers for previews, the webhook route to purge.

## Client navigation

After the first page, React Router fetches loader data with `.data` requests. They run the same loaders on the server,
so they get the same headers; a CDN can cache them by the same tags. Previews stay private on both.

## Prerendering

With `prerender` in `react-router.config.ts`, the listed paths are rendered at build time:

- Loaders run during the build: use an anonymous client (or a key whose owner reads what visitors read).
- The preview cookie is never present at build time, so prerendered pages are always the published content.
- Headers do not matter for static files; a host serves them with its own rules.
- To update them, rebuild: point the webhook at a small route that verifies the signature, then calls your host's
  build hook. Never expose an unsigned build hook as the webhook URL.
- Walk more than 100 items with cursors (`first`/`after`); see `@exponentialcms/query`.

## Edge runtimes

The package uses only `Headers`, `Request`, `Response` and the client, which uses `fetch` and Web Crypto. It runs on
React Router's Cloudflare, Vercel Edge and Netlify Edge templates unchanged.

- Read secrets from the platform (`context.cloudflare.env` on Workers), not from a module-level `process.env`.
- The webhook action's duplicate memory lives per isolate; repeated purges are harmless.
- For an edge cache of API answers (not pages), see `@exponentialcms/edge`.

## Choosing

| Content changes | Mode |
|---|---|
| rarely, many pages | prerender, rebuild by webhook |
| often | SSR behind a CDN, purge by webhook |
| per visitor | SSR, private pages |
