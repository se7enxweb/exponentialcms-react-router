// The action of a resource route for Exponential's webhooks.
import assert from 'node:assert/strict';
import { signWebhook } from '@exponentialcms/client';
import { DEFAULT_BODY_LIMIT, webhookAction } from '@exponentialcms/react-router';
import { show } from '../_mock/site.js';

const secret = 'the-signing-secret';
const purged: string[][] = [];
// app/routes/api.revalidate.ts
const action = webhookAction({ secret, invalidate: (tags) => void purged.push(tags), limitBytes: 64 * 1024 });

async function delivery(body: string, id: string, at = Math.floor(Date.now() / 1000)): Promise<Request> {
  const timestamp = String(at);
  return new Request('https://www.example.com/api/revalidate', {
    method: 'POST',
    body,
    headers: { 'X-Exponential-Timestamp': timestamp, 'X-Exponential-Signature': await signWebhook(secret, timestamp, body), 'X-Exponential-Delivery': id },
  });
}
const body = JSON.stringify({
  data: { contentEvent: { id: 'e1', event: 'update', time: '2026-12-04T10:00:00Z', objectId: 312, nodeIds: [868], parentNodeIds: [556] } },
  extensions: { schema: 'exp-graphql-webhook/1', webhook: 'front', delivery: 'd1', attempt: 1 },
});

const ok = await action({ request: await delivery(body, 'd1') });
show(ok.status, purged);
assert.equal(ok.status, 204);
assert.deepEqual(purged[0], ['c312', 'l868', 'pl556', 'l556', 'p556', 'dq']);

// the same delivery again (the sender retried): 200, nothing purged
assert.equal((await action({ request: await delivery(body, 'd1') })).status, 200);
assert.equal(purged.length, 1);

// refusals
const get = await action({ request: new Request('https://www.example.com/api/revalidate') });
assert.equal(get.status, 405);
assert.equal(get.headers.get('Allow'), 'POST');
assert.equal((await action({ request: await delivery(body, 'd2', 1) })).status, 401, 'a stale timestamp');
assert.equal((await action({ request: await delivery('x'.repeat(70_000), 'd3') })).status, 413);
const read = await delivery(body, 'd4');
await read.text();
assert.equal((await action({ request: read })).status, 500, 'a body read before the action');

// limits are checked when the action is built
assert.equal(DEFAULT_BODY_LIMIT, 1_048_576);
assert.throws(() => webhookAction({ secret, invalidate: () => undefined, limitBytes: 0 }), TypeError);
assert.throws(() => webhookAction({ secret: '', invalidate: () => undefined }), TypeError);
