# Performance

**What this is.** What a React Router page on Exponential costs, and how to make it cheap. **When to use it.** Pages
are slow, or the CMS is busy.

Quick example, the biggest win after a CDN: queries in parallel, not one after another.

```ts
import { exponentialLoaderQuery, mergeHeaders } from '@exponentialcms/react-router';

const [page, menu] = await Promise.all([
  exponentialLoaderQuery({ request }, client, '{ node(urlAlias: "news") { name } }'),
  exponentialLoaderQuery({ request }, client, '{ children(parentId: 2) { nodes { name } } }'),
]);
const headers = mergeHeaders(menu.headers, page.headers);
```

## Where the time goes

| Step | Typical cost |
|---|---|
| a CDN hit | the CDN's latency; the app and the CMS do nothing |
| a page rendered with one ad-hoc query | the CMS answers in about 50 ms, the app renders |
| the same with a persisted query | about 1 ms at the CMS when cached |
| the package's own work (tags, merge) | microseconds |

## Checklist

1. **A CDN in front**, with tags and long `s-maxage`, purged by webhook ([caching.md](caching.md)).
2. **One query per page** where you can: aliases and fragments fetch the page, menu and footer in one request.
3. **Parallel loaders**: React Router runs the loaders of nested routes in parallel; inside one loader, use
   `Promise.all`.
4. **Persisted queries** for pages that are not cached by a CDN: store the queries on the site
   (`exp:graphql:persist --apply`) and give the loader helper a client whose `execute` calls them by name. Their
   answers come from the site's response cache in about a millisecond, and still carry cache tags.
5. **Ask only for what you render**; leave out `totalCount` when you do not show it.
6. **Short timeouts** on the page client (a few seconds) with `stale-if-error` on the CDN.
7. **Reuse one client** per site and siteaccess.

```ts
import type { ExponentialClient } from '@exponentialcms/client';
import { exponentialLoaderQuery } from '@exponentialcms/react-router';

// the "document" is the persisted query's name; GET requests the site can answer from its response cache
const byName: Pick<ExponentialClient, 'execute'> = {
  execute: (id, variables) => client.persisted(id, variables),
};
const page = await exponentialLoaderQuery({ request }, byName, 'news-page', { alias: 'news' });
```

## Rate limits

All anonymous requests from your server share its IP address's budget at the CMS (120 per minute by default). A CDN
keeps you far below it. Without one, ask the site for a higher `RateLimitAnonymous` for your server, or use a key
for server-side reads that are not cached publicly.

## Header size

Long pages can carry many tags. Paging long lists keeps the tag header short and the page purgeable; a page over the
limit is `no-store`.
