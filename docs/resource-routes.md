# Resource routes: webhooks and previews (deep dive)

**What this is.** The three resource routes the package provides: the webhook `action` that purges caches, and the
two preview `loader`s that let editors see drafts. **When to use it.** Setting up revalidation and draft previews.

Quick example, all three routes:

```ts
// app/routes/api.revalidate.ts
import { webhookAction } from '@exponentialcms/react-router';

export const action = webhookAction({
  secret: process.env['EXPONENTIAL_WEBHOOK_SECRET'] ?? 'set-me',
  invalidate: (tags) => cdn.purgeTags(tags),
});
```

```ts
// app/routes/api.preview.ts
import { previewLoader } from '@exponentialcms/react-router';
import { client } from '~/lib/exponential.server';

export const loader = previewLoader({ client });
```

```ts
// app/routes/api.preview.exit.ts
import { previewExitLoader } from '@exponentialcms/react-router';

export const loader = previewExitLoader();
```

A resource route is a route module without a default export: React Router returns its `Response` as it is, without
rendering a page.

## The webhook action

### Set up on the site

```bash
./console exp:graphql:webhooks --add=front --url=https://www.example.com/api/revalidate \
    --events=publish,update,move,hide,reveal,trash,delete,clear --apply
./console exp:graphql:webhooks --test=front --apply
```

`--add ... --apply` shows the signing secret once. Put it into your host's secrets
as `EXPONENTIAL_WEBHOOK_SECRET`.

### What happens to a request

| Step | Outcome |
|---|---|
| method is not `POST` | 405, `Allow: POST` |
| the body was already read (a middleware consumed it) | 500 |
| `Content-Length` over `limitBytes`, or the stream passes it | 413 |
| a header is missing, the timestamp is more than 300 s away, or the signature does not match | 401 with `missing`, `stale_timestamp` or `bad_signature` |
| not JSON, or no `data.contentEvent` | 400 |
| a delivery id this process has seen | 200 `duplicate` |
| otherwise | `invalidate(tags, event)`, then `onEvent`, then 204 |

The tags of an event are Exponential's own purge tags: `c<object>`, `l<node>` for its nodes, `pl<parent>`, `l<parent>`
and `p<parent>` for its parents (old and new for a move), `p<node>` for the nodes of its paths when it names them, and
`dq` (search answers) for every kind that changes content; `ez-all` for `clear` or an event without ids; none for
`ping`. Each gets `tagPrefix`.

### Purging

`invalidate` is yours: the CDN's purge API, a cache of your own, or both. Throw when the purge fails, so the site
retries the delivery:

```ts
import { webhookAction } from '@exponentialcms/react-router';

export const action = webhookAction({
  secret: process.env['EXPONENTIAL_WEBHOOK_SECRET'] ?? 'set-me',
  tagPrefix: 'blog-',
  invalidate: async (tags) => {
    const response = await fetch(`https://api.cloudflare.com/client/v4/zones/${process.env['CF_ZONE'] ?? ''}/purge_cache`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env['CF_TOKEN'] ?? ''}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ tags }),
    });
    if (!response.ok) throw new Error(`purge failed: ${response.status}`);
  },
});
```

Use the same `tagPrefix` as the loaders' `prefix`.

### Body handling

The action reads the body as raw bytes and verifies the signature over exactly those bytes. Do not put a middleware
in front of the route that parses or reads the body: the action then answers 500 (the body is gone). With the
current `@exponentialcms/client`, the limit applies to declared and streamed bodies alike.

### Several instances

Duplicate deliveries are remembered per process (`rememberDeliveries`, 1000). Behind a load balancer a retried
delivery can reach another instance and purge twice; purging is idempotent, so that is harmless.

## The preview loaders

### The flow

1. The editor gets a token from the site: the mutation `createPreviewToken(id, version, language, ttl)`
   (`@exponentialcms/write` has a typed call).
2. The editor opens `/api/preview?token=<token>&to=/news`.
3. `previewLoader` asks the site `preview(token:)`. If valid: 307 to `/news` with
   `Set-Cookie: exp_preview=<token>; Path=/; HttpOnly; SameSite=Lax; Max-Age=600; Secure`.
4. Page loaders with `previewDocument` read the draft and answer private ([loaders.md](loaders.md#previews)).
5. `/api/preview/exit?to=/news` drops the cookie.

| `previewLoader` answers | When |
|---|---|
| 307 | the token is valid |
| 400 | no token, or not well-formed (letters, digits, `_ . -`, up to 4096 characters) |
| 401 | the site refused the token: expired, changed, or the site's secret key rotated |
| 405 | not `GET` or `HEAD` |
| 503 | the site could not be asked (network, 5xx, rate limit, timeout) |

Every answer is `Cache-Control: no-store`. The redirect target is always a path of this site; anything else becomes
`/`.

### Options

| Option | Default | Notes |
|---|---|---|
| `client` | (required) | an anonymous client is enough: the token is its own permission |
| `maxAgeSeconds` | 600 | the token's own expiry (`PreviewTokenTtl`, 3600 s) still applies |
| `cookieName` | `exp_preview` | use the same name in `previewExitLoader` and as `previewCookie` of every loader |
| `secure` | on `https:` | `true` behind a TLS-terminating proxy, where the route sees `http:` |
| `path` | `/` | |

On a domain whose subdomains you do not control, use `__Host-exp_preview` everywhere: browsers then accept the cookie
only from your exact host.

### The CDN and previews

Page answers of a preview are `private, no-store` and `Vary: Cookie`, but most CDNs ignore `Vary: Cookie` when they
look up a cached page. Add a CDN rule that bypasses the cache when the `exp_preview` cookie is present, or an editor
may get the stored public page instead of the draft.
