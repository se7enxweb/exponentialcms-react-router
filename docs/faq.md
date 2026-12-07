# FAQ

**What this is.** Short answers about `@exponentialcms/react-router`. **When to use it.** Before opening an issue.

Quick example: *Do I need React Router installed for this package to build?* No; it imports nothing of it:

```ts
import { tagHeaderName } from '@exponentialcms/react-router';
console.log(tagHeaderName('cloudflare')); // works in any Node script
```

**Does it work with Remix 2?** Yes: see [remix.md](remix.md).

**Does it work in React Router's data or library mode?** The helpers take any Web `Request`, so yes, in any loader
that runs on a server. Headers matter only where a server answers.

**Does it cache data?** No. It tags pages for your CDN and purges them by webhook.

**Why are previews `private, no-store` even if the token is wrong?** The cookie's presence is enough: an editor's
browser must never get or store a public copy while previewing.

**Can I use it without a CDN?** Yes: the data works the same; keep `page.cacheTags` if you cache in your app.

**Why does a page get `no-store`?** Its tags did not fit one header, or a part was private. See
[troubleshooting.md](troubleshooting.md).

**Which client version?** A current `@exponentialcms/client` (peer `^1.0.0`).

**Is it free?** MIT, GNU LGPL v2.1 or later, or GNU GPL v2.0 or later, at your choice (see [LICENSING.md](../LICENSING.md)).
