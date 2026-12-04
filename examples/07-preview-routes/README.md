# 07: Preview routes

**Shows:** `previewLoader()` and `previewExitLoader()`.

```bash
npm run build && npm run examples -- 07
```

1. An editor gets a link `/api/preview?token=<token>&to=/news` (the token comes from `createPreviewToken`).
2. `previewLoader` asks the site whether the token is valid, sets an `HttpOnly; SameSite=Lax` cookie and redirects to
   the path, never to another host.
3. Loaders see the cookie and read the draft (example 03).
4. `/api/preview/exit` drops the cookie.

| Status | When |
|---|---|
| 307 | entered or left |
| 400 | no token, or a malformed one |
| 401 | the site refused the token |
| 405 | not `GET` or `HEAD` |
| 503 | the site could not be asked |
