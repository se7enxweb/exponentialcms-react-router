# Security

**What this is.** What the package does to keep drafts, cookies and keys safe in a React Router app, and what remains
your job. **When to use it.** Before going live, and in reviews of routes that use it.

Quick example, the safe defaults in one route module:

```ts
import { data } from 'react-router';
import { exponentialLoaderQuery, mergeHeaders } from '@exponentialcms/react-router';
import { client } from '~/lib/exponential.server';   // .server: never in the browser bundle

// import type { Route } from './+types/$';
export async function loader({ request, params }: Route.LoaderArgs) {
  const page = await exponentialLoaderQuery({ request }, client, 'query ($a: String!) { node(urlAlias: $a) { name } }', { a: params['*'] ?? '' }, {
    previewDocument: 'query ($a: String!, $token: String!) { node: preview(token: $token) { name } }',
  });
  return data(page.data, { headers: page.headers });   // private, no-store for previews
}
export const headers: Route.HeadersFunction = ({ loaderHeaders, parentHeaders }) => mergeHeaders(parentHeaders, loaderHeaders);
```

## What the package does

| Risk | Protection |
|---|---|
| a draft in a shared cache | a request with the preview cookie gets `private, no-store`, no tag or CDN cache header, `Vary: Cookie`; `mergeHeaders` keeps any page private when any part is private or sets a cookie |
| a public parent overriding a private page | `mergeHeaders` takes the strictest rule; private wins |
| a CDN caching by its own header despite `private` | every CDN cache header is removed from private pages |
| the visitor's session reaching the API | cookies and headers of the request are never forwarded |
| a preview token pasted into a query | the token goes in as a GraphQL variable; only a well-formed token is used |
| open redirects | the preview loaders redirect to paths of this site only |
| the preview cookie read by scripts | `HttpOnly; SameSite=Lax`, `Secure` on https |
| forged webhooks | signature over the raw bytes, 300 s timestamp window, 401 |
| huge webhook bodies | `limitBytes` (1 MiB), declared or streamed, 413 |
| a purge missing a page | tags are never cut; overflow means `no-store` |

## Your job

- Keep the client in a `*.server.ts` module. Never import a key into a module the browser loads.
- Use an anonymous client for every page a CDN caches.
- Set public `Cache-Control` only when `!page.preview`.
- Add a CDN rule that bypasses the cache when `exp_preview` is present (most CDNs ignore `Vary: Cookie`).
- Use `__Host-exp_preview` as the cookie name on domains whose subdomains you do not control.
- Behind a TLS-terminating proxy set `secure: true` on the preview loaders.
- Rich text HTML from the CMS is editors' HTML: render it with `@exponentialcms/react` or `@exponentialcms/richtext`,
  never with `dangerouslySetInnerHTML` on untrusted content.
- Keep the webhook secret in your host's secrets.

Report vulnerabilities privately to the maintainers (info@se7enx.com), not in a public issue.
