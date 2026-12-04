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

/** The default limit of a webhook body: 1 MB. */
export const DEFAULT_BODY_LIMIT = 1_048_576;

export interface WebhookActionOptions extends WebhookReceiverOptions {
  /** The largest body read (default 1 MB, a positive integer checked when the action is built); 413 beyond. */
  limitBytes?: number;
}

function plain(status: number, text: string, extra: Record<string, string> = {}): Response {
  return new Response(text, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...extra } });
}

/**
 * The `action` of a resource route for Exponential's webhooks (POST only): reads the body raw (at most 1 MB), checks
 * the signature over those bytes and hands the cache tags of the event to `invalidate`. A resource route has no
 * default export, so nothing renders.
 *
 *   // app/routes/api.revalidate.ts
 *   export const action = webhookAction({ secret: process.env.EXPONENTIAL_WEBHOOK_SECRET!,
 *                                         invalidate: (tags) => cdn.purgeTags(tags) });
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
 * The `loader` of the preview resource route: /api/preview?token=<preview token>&to=/path. It checks the token with
 * the site, keeps it in an HttpOnly cookie and redirects to a path of this site only.
 *
 *   // app/routes/api.preview.ts
 *   export const loader = previewLoader({ client });
 */
export function previewLoader(options: PreviewHandlerOptions): (args: LoaderArgsLike) => Promise<Response> {
  const handle = createPreviewHandler(options);
  return ({ request }) => handle(request);
}

/**
 * The `loader` that ends a preview: drops the cookie and redirects to a path of this site.
 *
 *   // app/routes/api.preview.exit.ts
 *   export const loader = previewExitLoader();
 */
export function previewExitLoader(options: { cookieName?: string; path?: string } = {}): (args: LoaderArgsLike) => Promise<Response> {
  const handle = createPreviewExitHandler(options);
  return async ({ request }) => handle(request);
}
