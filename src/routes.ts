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
  /** The largest body read (default 1 MB); a larger one answers 413. */
  limitBytes?: number;
}

function plain(status: number, text: string): Response {
  return new Response(text, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
}

async function readLimited(request: Request, limit: number): Promise<Uint8Array<ArrayBuffer> | null> {
  const declared = Number(request.headers.get('Content-Length'));
  if (Number.isFinite(declared) && declared > limit) return null;
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

/**
 * The `action` of a resource route for Exponential's webhooks (POST only): reads the body raw, checks the signature
 * and hands the cache tags of the event to `invalidate`. A resource route has no default export, so nothing renders.
 *
 *   // app/routes/api.revalidate.ts
 *   export const action = webhookAction({ secret: process.env.EXPONENTIAL_WEBHOOK_SECRET!,
 *                                         invalidate: (tags) => cdn.purgeTags(tags) });
 */
export function webhookAction(options: WebhookActionOptions): (args: LoaderArgsLike) => Promise<Response> {
  const receive = createWebhookReceiver(options);
  const limit = options.limitBytes ?? DEFAULT_BODY_LIMIT;
  return async ({ request }) => {
    if (request.method !== 'POST') {
      return webhookResponse({ status: 405, reason: 'POST only' });
    }
    if (request.bodyUsed) {
      return plain(500, 'the request body was read before the webhook action');
    }
    const body = await readLimited(request, limit);
    if (body === null) {
      return plain(413, `the request body is larger than ${limit} bytes`);
    }
    return webhookResponse(await receive(new Request(request.url, { method: 'POST', headers: request.headers, body })));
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
