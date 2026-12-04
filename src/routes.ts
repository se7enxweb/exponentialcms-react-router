/**
 * Resource routes: the webhook action and the preview loaders.
 */

import {
  createPreviewExitHandler,
  createPreviewHandler,
  createWebhookReceiver,
  webhookResponse,
  type PreviewHandlerOptions,
  type WebhookReceiverOptions,
} from '@exponentialcms/client';
import type { LoaderArgsLike } from './loader.js';

/**
 * The default limit of a webhook body in {@link webhookAction}: 1 048 576 bytes (1 MiB). Larger bodies are answered
 * 413.
 *
 * @example
 * ```ts
 * import { DEFAULT_BODY_LIMIT, webhookAction } from '@exponentialcms/react-router';
 *
 * export const action = webhookAction({
 *   secret: process.env['EXPONENTIAL_WEBHOOK_SECRET'] ?? 'set-me',
 *   invalidate: (tags) => cdn.purgeTags(tags),
 *   limitBytes: DEFAULT_BODY_LIMIT / 4, // 256 KiB is plenty for Payload=event
 * });
 * ```
 */
export const DEFAULT_BODY_LIMIT = 1_048_576;

/**
 * The options of {@link webhookAction}: every option of the client's webhook receiver (`secret`, `invalidate`,
 * `tagPrefix`, `onEvent`, `toleranceSeconds`, `rememberDeliveries`, `maxBodyBytes`), plus `limitBytes`, which wins
 * over `maxBodyBytes`.
 *
 * @example
 * ```ts
 * import type { WebhookActionOptions } from '@exponentialcms/react-router';
 *
 * const options: WebhookActionOptions = {
 *   secret: process.env['EXPONENTIAL_WEBHOOK_SECRET'] ?? 'set-me',
 *   invalidate: (tags) => cdn.purgeTags(tags),
 *   tagPrefix: 'blog-',
 *   limitBytes: 262_144,
 *   onEvent: (event, info) => console.log(info.name, event.objectId),
 * };
 * ```
 */
export interface WebhookActionOptions extends WebhookReceiverOptions {
  /** The largest body read (default 1 MB, a positive integer checked when the action is built); 413 beyond. */
  limitBytes?: number;
}

function plain(status: number, text: string, extra: Record<string, string> = {}): Response {
  return new Response(text, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...extra } });
}

/**
 * The `action` of a resource route for Exponential's webhooks. `POST` only (405 with `Allow: POST` otherwise); a
 * body that was already read answers 500; the body is read raw, at most `limitBytes` (413 beyond); the signature is
 * checked over those exact bytes and the timestamp within 300 s (401); a delivery seen before in this process answers
 * 200; then `invalidate` gets the event's cache tags and the action answers 204. A failure of `invalidate` is thrown,
 * so the route answers 500 and Exponential retries the delivery.
 *
 * @param options - See {@link WebhookActionOptions}.
 * @throws TypeError when `limitBytes` is not a positive integer, or the secret is empty (at build time).
 *
 * @example
 * ```ts
 * // app/routes/api.revalidate.ts (a resource route: no default export)
 * import { webhookAction } from '@exponentialcms/react-router';
 *
 * export const action = webhookAction({
 *   secret: process.env['EXPONENTIAL_WEBHOOK_SECRET'] ?? 'set-me',
 *   invalidate: (tags) => cdn.purgeTags(tags),
 * });
 * ```
 */
export function webhookAction(options: WebhookActionOptions): (args: LoaderArgsLike) => Promise<Response> {
  const limit = options.limitBytes ?? DEFAULT_BODY_LIMIT;
  if (!Number.isInteger(limit) || limit < 1) {
    throw new TypeError('limitBytes is a positive integer number of bytes');
  }
  const receive = createWebhookReceiver({ ...options, maxBodyBytes: limit });
  return async ({ request }) => {
    if (request.method !== 'POST') {
      return plain(405, 'POST only', { Allow: 'POST' });
    }
    if (request.bodyUsed) {
      return plain(500, 'the request body was read before the webhook action');
    }
    return webhookResponse(await receive(request));
  };
}


/**
 * The `loader` of the preview resource route, `/api/preview?token=<preview token>&to=/path`: checks the token with
 * the site, keeps it in an `HttpOnly; SameSite=Lax` cookie and redirects (307) to the path, only a path of this site.
 * 400 without a well-formed token, 401 when the site refuses it, 503 when the site cannot be asked, 405 for methods
 * other than GET and HEAD. Every answer is `no-store`. Built on the client's `createPreviewHandler`; the options are
 * the same.
 *
 * @param options - `client`, `maxAgeSeconds`, `cookieName`, `secure`, `path`.
 * @throws TypeError for an invalid cookie name, path or max age (at build time).
 *
 * @example
 * ```ts
 * // app/routes/api.preview.ts
 * import { previewLoader } from '@exponentialcms/react-router';
 * import { client } from '~/lib/exponential.server';
 *
 * export const loader = previewLoader({ client, maxAgeSeconds: 600 });
 * ```
 */
export function previewLoader(options: PreviewHandlerOptions): (args: LoaderArgsLike) => Promise<Response> {
  const handle = createPreviewHandler(options);
  return ({ request }) => handle(request);
}

/**
 * The `loader` that ends a preview: drops the cookie (`Max-Age=0`) and redirects (307) to `?to=`, only a path of this
 * site. Pass the same `cookieName` and `path` as to {@link previewLoader}.
 *
 * @param options - `cookieName` and `path`.
 *
 * @example
 * ```ts
 * // app/routes/api.preview.exit.ts
 * import { previewExitLoader } from '@exponentialcms/react-router';
 *
 * export const loader = previewExitLoader();
 * ```
 */
export function previewExitLoader(options: { cookieName?: string; path?: string } = {}): (args: LoaderArgsLike) => Promise<Response> {
  const handle = createPreviewExitHandler(options);
  return async ({ request }) => handle(request);
}
