# Troubleshooting

**What this is.** Symptoms, causes and fixes for React Router apps using this package. **When to use it.** Something
is cached wrongly, a preview does not show, or webhooks do not purge.

Quick example, the headers of a page:

```bash
curl -sI https://www.example.com/news | grep -iE 'cache-control|cache-tag|surrogate|vary|cdn-cache|set-cookie'
```

## Caching

| Symptom | Cause | Fix |
|---|---|---|
| no tag header on the page | the route has no `headers` export | export `headers` with `mergeHeaders` in every route with a loader |
| tags of the layout only | the page route has no `headers` export, so React Router uses the layout's | add the export |
| `Cache-Control: no-store` on a public page | tags overflowed, or a part is private | page long lists; look for a `private` part |
| `private, no-store` on every page | a session middleware sets a cookie on every response | do not set cookies on public pages |
| the page is never cached by the CDN | no `Cache-Control` set | set one in the loader when `!page.preview` |
| the browser shows old content after a purge | `max-age` above 0 | `max-age=0, s-maxage=...` |

## Previews

| Symptom | Cause | Fix |
|---|---|---|
| the editor sees the published page | the CDN served its copy | a CDN rule that bypasses the cache with `exp_preview` |
| the preview link answers 401 | the token expired (1 hour by default), was changed, or the site's secret key rotated | a new token |
| the preview link answers 503 | the site could not be asked | check the site, the client's URL and network |
| the draft is empty | the draft query answers under `preview`, the page reads `node` | alias it: `node: preview(token: $token)` |
| the cookie is not set behind a proxy | the route sees `http:`, so no `Secure`; the browser refuses `__Host-` cookies without it | `secure: true` |
| pages stay private after the preview | the cookie lives `maxAgeSeconds` | link editors to `/api/preview/exit` |

## Webhooks

| Symptom | Cause | Fix |
|---|---|---|
| 401 `bad_signature` | wrong secret, or the body was changed by a proxy | check the secret; nothing may rewrite the body |
| 401 `stale_timestamp` | the server's clock is off | NTP |
| 500 "the request body was read" | a middleware read the body | exclude the route from body-parsing middleware |
| 400 "no event" | the end point sends `Payload=query` | use `Payload=event` |
| 413 | a body over `limitBytes` | raise `limitBytes` if your events are large |
| deliveries pile up on the site | the route answers non-2xx, or is unreachable | `./console exp:graphql:webhooks --log` on the site |

## Types

| Symptom | Fix |
|---|---|
| `Route.LoaderArgs` is not assignable to `LoaderArgsLike` | it is; check that `request` is a Web `Request` (React Router 7 or Remix 2) |
| `useLoaderData` is `unknown` | pass the answer's type to `exponentialLoaderQuery<T>`, or use a `TypedDocument` |
