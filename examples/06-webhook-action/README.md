# 06: The webhook action

**Shows:** `webhookAction()`, `WebhookActionOptions`, `DEFAULT_BODY_LIMIT`.

```bash
npm run build && npm run examples -- 06
```

| Answer | When |
|---|---|
| 204 | verified, new delivery, `invalidate(tags)` done |
| 200 | a delivery id seen before in this process |
| 400 | not JSON, or no `data.contentEvent` (use `Payload=event`) |
| 401 | missing headers, stale timestamp, bad signature |
| 405 | not `POST` (with `Allow: POST`) |
| 413 | the body is larger than `limitBytes` |
| 500 | the body was read before the action (a middleware consumed it), or `invalidate` threw |

Put it in a resource route (no default export) such as `app/routes/api.revalidate.ts`.
