# Authentication

**What this is.** Which credentials the loaders and resource routes of a React Router app should use against
Exponential, and how the visitor's own session relates to them. **When to use it.** Before reading anything the
role *Anonymous* may not read, or rendering pages for signed-in visitors.

Quick example, an anonymous client for public pages and a key client for a server-only task:

```ts
import { apiKey, createClient } from '@exponentialcms/client';

export const publicClient = createClient({ url: 'https://cms.example.com', siteaccess: 'site' });
export const keyClient = createClient({ url: 'https://cms.example.com', auth: apiKey(process.env['EXPONENTIAL_API_KEY'] ?? 'expk_missing') });
```

## The package itself does no authentication

`exponentialLoaderQuery`, `previewLoader` and `webhookAction` use the client you give them. They never forward the
visitor's cookies or `Authorization` header to the API. Authentication is the client's (`auth`), and its choice
decides what every page shows.

## Which client for which route

| Route | Client | Why |
|---|---|---|
| public pages a CDN caches | anonymous | the page shows what every visitor may see; a key could leak restricted content into the CDN |
| the preview loader | anonymous | a preview token is its own permission |
| page loaders reading drafts (`previewDocument`) | anonymous | `preview(token:)` needs no sign-in |
| pages for signed-in visitors | a client per request with the visitor's OAuth token (`bearerToken`) | the visitor's own policies; mark the page private |
| server-only tasks (sitemaps, search indexes) | a key with `graphql:read` | the key owner's policies; never in a CDN-cached page |

## Signed-in visitors

If your app signs visitors in with Exponential's OAuth flow, read their token from your session in the loader and make
a client for that request. Mark the page private: set `Cache-Control: private, no-store` on the loader headers;
`mergeHeaders` then keeps it private whatever the layout says.

```ts
import { data } from 'react-router';
import { bearerToken } from '@exponentialcms/client';
import { exponentialLoaderQuery } from '@exponentialcms/react-router';

declare function tokenFromSession(request: Request): Promise<string | undefined>;

// import type { Route } from './+types/account';
export async function loader({ request }: Route.LoaderArgs) {
  const token = await tokenFromSession(request);
  const asVisitor = client.with({ auth: bearerToken(token ?? '') });
  const page = await exponentialLoaderQuery({ request }, asVisitor, '{ currentUser { name } }');
  page.headers.set('Cache-Control', 'private, no-store');
  return data(page.data, { headers: page.headers });
}
```

## Keys

- A personal API key (`expk_...`) only in a `*.server.ts` module and your host's secrets, never in client code.
- React Router bundles `.server` modules only for the server; a key read from `process.env` in such a module stays
  there.
- Give the key's owner only read policies, and limit the key to the siteaccesses it reads.

## The webhook secret

The webhook action's `secret` is not a credential for the API: it only proves that a request came from your site.
Keep it in your host's secrets; it is shown once when the end point is made.

The background of keys, tokens and scopes is in [exponential-background.md](exponential-background.md#signing-in-anonymous-keys-tokens).
