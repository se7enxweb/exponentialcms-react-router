import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClient, signWebhook } from '@exponentialcms/client';
import { exponentialLoaderQuery, mergeHeaders, previewExitLoader, previewLoader, tagHeaderName, tagHeaders, webhookAction } from '../src/index.js';

function siteClient(tags = 'ez-all, c1, l2') {
  const calls: { query: string; variables: Record<string, unknown>; headers: Record<string, string> }[] = [];
  const client = createClient({
    url: 'https://cms.example.com',
    retry: false,
    fetch: async (_url, init) => {
      const body = JSON.parse(String(init.body)) as { query: string; variables?: Record<string, unknown> };
      calls.push({ query: body.query, variables: body.variables ?? {}, headers: init.headers as Record<string, string> });
      return new Response(JSON.stringify({ data: { node: { name: body.query.includes('preview') ? 'draft' : 'live' } } }), {
        headers: { 'Content-Type': 'application/json', 'X-Exponential-Cache-Tags': tags },
      });
    },
  });
  return { client, calls };
}

const PAGE = 'query ($alias: String!) { node(urlAlias: $alias) { name } }';
const PREVIEW = 'query ($alias: String!, $token: String!) { preview(token: $token) { name } }';

test('a loader query: data, the tag header of the CDN, cookies never sent', async () => {
  const { client, calls } = siteClient();
  const request = new Request('https://www.example.com/news', { headers: { Cookie: 'theme=dark; eZSESSID=abc' } });
  const page = await exponentialLoaderQuery({ request, params: {} }, client, PAGE, { alias: 'news' }, { cdn: 'cloudflare' });
  assert.deepEqual(page.data, { node: { name: 'live' } });
  assert.equal(page.preview, false);
  assert.equal(page.headers.get('Cache-Tag'), 'ez-all,c1,l2');
  assert.deepEqual(page.cacheTags, ['ez-all', 'c1', 'l2']);
  assert.equal(calls[0]?.headers['Cookie'], undefined, 'the visitor cookies stay on the site');
  const plain = await exponentialLoaderQuery({ request: new Request('https://x/') }, client, PAGE, { alias: 'a' });
  assert.equal(plain.headers.get('X-Exponential-Cache-Tags'), 'ez-all c1 l2', 'default: the exponential header');
  const prefixed = await exponentialLoaderQuery({ request: new Request('https://x/') }, client, PAGE, { alias: 'a' }, { cdn: 'fastly', prefix: 's_' });
  assert.equal(prefixed.headers.get('Surrogate-Key'), 's_ez-all s_c1 s_l2');
});

test('with the preview cookie: the draft document with the token, private and no tags', async () => {
  const { client, calls } = siteClient();
  const request = new Request('https://www.example.com/news', { headers: { Cookie: 'exp_preview=tok.123' } });
  const page = await exponentialLoaderQuery({ request }, client, PAGE, { alias: 'news' }, { previewDocument: PREVIEW, cdn: 'cloudflare' });
  assert.equal(page.preview, true);
  assert.deepEqual(page.data, { node: { name: 'draft' } });
  assert.deepEqual(calls[0]?.variables, { alias: 'news', token: 'tok.123' }, 'the token is a variable, never pasted into the document');
  assert.equal(page.headers.get('Cache-Control'), 'private, no-store');
  assert.equal(page.headers.get('Cache-Tag'), null);
  assert.deepEqual(page.cacheTags, []);
  // no preview document, or a malformed token: the normal document, still private
  const without = await exponentialLoaderQuery({ request }, client, PAGE, { alias: 'news' });
  assert.equal(without.headers.get('Cache-Control'), 'private, no-store');
  const bad = await exponentialLoaderQuery(
    { request: new Request('https://x/', { headers: { Cookie: 'exp_preview=<script>' } }) },
    client,
    PAGE,
    { alias: 'x' },
    { previewDocument: PREVIEW },
  );
  assert.equal(bad.headers.get('Cache-Control'), 'private, no-store');
  assert.equal(calls.at(-1)?.query, PAGE);
  const custom = await exponentialLoaderQuery({ request: new Request('https://x/', { headers: { Cookie: 'p=t' } }) }, client, PAGE, { alias: 'x' }, { previewCookie: 'p' });
  assert.equal(custom.preview, true);
});

test('too many tags: no tag header and no-store, unless the caller opts in', async () => {
  const many = Array.from({ length: 3000 }, (_, i) => `c${i}`).join(' ');
  const { client } = siteClient(many);
  const page = await exponentialLoaderQuery({ request: new Request('https://x/') }, client, PAGE, { alias: 'a' }, { cdn: 'cloudflare' });
  assert.equal(page.headers.get('Cache-Tag'), null);
  assert.equal(page.headers.get('Cache-Control'), 'no-store');
  const optIn = await exponentialLoaderQuery({ request: new Request('https://x/') }, client, PAGE, { alias: 'a' }, { cdn: 'cloudflare', overflowCacheControl: 'public, max-age=20' });
  assert.equal(optIn.headers.get('Cache-Control'), 'public, max-age=20');
  assert.equal(tagHeaderName('akamai'), 'Edge-Cache-Tag');
  assert.equal(tagHeaders(['c1'], 'netlify').get('Netlify-Cache-Tag'), 'c1');
});

test('Vary: Cookie on previews always, on public answers when asked', async () => {
  const { client } = siteClient();
  const preview = await exponentialLoaderQuery({ request: new Request('https://x/', { headers: { Cookie: 'exp_preview=t' } }) }, client, PAGE, { alias: 'a' });
  assert.equal(preview.headers.get('Vary'), 'Cookie');
  const plain = await exponentialLoaderQuery({ request: new Request('https://x/') }, client, PAGE, { alias: 'a' });
  assert.equal(plain.headers.get('Vary'), null);
  const varied = await exponentialLoaderQuery({ request: new Request('https://x/') }, client, PAGE, { alias: 'a' }, { varyOnCookie: true });
  assert.equal(varied.headers.get('Vary'), 'Cookie');
});

test('mergeHeaders: tags joined, Vary combined, later headers win', () => {
  const merged = mergeHeaders(
    { 'Cache-Tag': 'ez-all,c1', 'X-A': '1', Vary: 'Accept-Encoding' },
    new Headers({ 'Cache-Tag': 'c2,c1', 'X-A': '2', Vary: 'Accept-Language, accept-encoding' }),
    undefined,
    [['Surrogate-Key', 'a b']],
  );
  assert.equal(merged.get('Cache-Tag'), 'ez-all,c1,c2');
  assert.equal(merged.get('Surrogate-Key'), 'a b');
  assert.equal(merged.get('X-A'), '2');
  assert.equal(merged.get('Vary'), 'Accept-Encoding, Accept-Language');
  assert.equal(mergeHeaders().get('Cache-Control'), null);
});

test('mergeHeaders: the strictest Cache-Control, max-age and s-maxage compared separately', () => {
  const cc = (...values: string[]) => mergeHeaders(...values.map((v) => ({ 'Cache-Control': v }))).get('Cache-Control');
  assert.equal(cc('public, max-age=5, s-maxage=3600', 's-maxage=60'), 'max-age=5, s-maxage=60', 'public only when every part has it');
  assert.equal(cc('public, max-age=5, s-maxage=3600', 'public, s-maxage=60'), 'public, max-age=5, s-maxage=60');
  assert.equal(cc('no-cache', 'public, max-age=300'), 'no-cache');
  assert.equal(cc('public, max-age=300', 'public, max-age=0'), 'public, max-age=0');
  assert.equal(cc('public, max-age=300', 'public, s-maxage=3600'), 'public, max-age=300', 'the shared lifetime of the first is its max-age');
  assert.equal(cc('public, max-age=60, stale-while-revalidate=30', 'public, max-age=120, stale-while-revalidate=10'), 'public, max-age=60, stale-while-revalidate=10');
  assert.equal(cc('public, max-age=60, stale-while-revalidate=30', 'public, max-age=120'), 'public, max-age=60', 'swr only when every part allows it');
  assert.equal(cc('public, max-age=60, immutable', 'public, max-age=60, must-revalidate'), 'public, max-age=60, must-revalidate');
});

test('mergeHeaders: private, no-store or a cookie make the page private and drop every CDN header', () => {
  const draft = mergeHeaders(
    { 'Cache-Tag': 'c1', 'Cache-Control': 'public, max-age=60', 'CDN-Cache-Control': 'max-age=3600', 'Surrogate-Control': 'max-age=3600', 'Vercel-CDN-Cache-Control': 'max-age=60' },
    { 'Cache-Control': 'private, no-store', Vary: 'Cookie' },
  );
  assert.equal(draft.get('Cache-Control'), 'private, no-store');
  assert.equal(draft.get('Cache-Tag'), null, 'a private page carries no tags');
  assert.equal(draft.get('CDN-Cache-Control'), null, 'the parent CDN-Cache-Control does not survive a preview child');
  assert.equal(draft.get('Surrogate-Control'), null);
  assert.equal(draft.get('Vercel-CDN-Cache-Control'), null);
  assert.equal(draft.get('Vary'), 'Cookie');
  const cookie = mergeHeaders({ 'Cache-Control': 'public, max-age=60', 'Cache-Tag': 'c1' }, [['Set-Cookie', 'a=1'], ['Set-Cookie', 'b=2']]);
  assert.equal(cookie.get('Cache-Control'), 'private, no-store', 'a page that sets a cookie is private');
  assert.deepEqual(cookie.getSetCookie(), ['a=1', 'b=2']);
  assert.equal(cookie.get('Cache-Tag'), null);
  const cdnPrivate = mergeHeaders({ 'Cache-Control': 'public, max-age=60' }, { 'Cache-Control': 'public, max-age=60', 'CDN-Cache-Control': 'private' });
  assert.equal(cdnPrivate.get('Cache-Control'), 'private, no-store');
});

test('mergeHeaders: CDN cache headers by the same rule; a part without one counts with its Cache-Control', () => {
  const merged = mergeHeaders(
    { 'Cache-Control': 'public, max-age=60', 'CDN-Cache-Control': 'max-age=3600' },
    { 'Cache-Control': 'public, max-age=30' },
    { 'Cache-Control': 'public, max-age=300', 'X-Accel-Expires': '600' },
    { 'Cache-Control': 'public, max-age=300', 'X-Accel-Expires': '120' },
  );
  assert.equal(merged.get('Cache-Control'), 'public, max-age=30');
  assert.equal(merged.get('CDN-Cache-Control'), 'max-age=30', 'the CDN keeps the page no longer than its freshest part; its own value had no public');
  assert.equal(merged.get('X-Accel-Expires'), '120');
  const noCache = mergeHeaders({ 'CDN-Cache-Control': 'max-age=3600' }, { 'CDN-Cache-Control': 'no-cache' });
  assert.equal(noCache.get('CDN-Cache-Control'), 'no-cache');
});

test('mergeHeaders: tags that do not fit give no-store and no CDN header', () => {
  const many = mergeHeaders(
    { 'Cache-Control': 'public, max-age=60', 'CDN-Cache-Control': 'max-age=600', 'Cache-Tag': Array.from({ length: 2500 }, (_, i) => `c${i}`).join(',') },
    { 'Cache-Tag': Array.from({ length: 2500 }, (_, i) => `l${i}`).join(',') },
  );
  assert.equal(many.get('Cache-Tag'), null);
  assert.equal(many.get('Cache-Control'), 'no-store');
  assert.equal(many.get('CDN-Cache-Control'), null);
});

test('webhookAction: POST only, raw body, signature, limit', async () => {
  const dropped: string[] = [];
  const action = webhookAction({ secret: 's', invalidate: (tags) => void dropped.push(...tags), limitBytes: 500 });
  const body = JSON.stringify({ data: { contentEvent: { id: '1', time: 't', event: 'publish', objectId: 3, nodeIds: [5] } }, extensions: {} });
  const ts = String(Math.floor(Date.now() / 1000));
  const signed = (b: string, sig: string) =>
    new Request('https://x/api/revalidate', { method: 'POST', body: b, headers: { 'X-Exponential-Timestamp': ts, 'X-Exponential-Signature': sig } });
  assert.equal((await action({ request: signed(body, await signWebhook('s', ts, body)), params: {} })).status, 204);
  assert.deepEqual(dropped, ['c3', 'l5', 'dq']);
  assert.equal((await action({ request: signed(body, await signWebhook('x', ts, body)) })).status, 401);
  assert.equal((await action({ request: new Request('https://x/api/revalidate') })).status, 405);
  assert.equal((await action({ request: signed('x'.repeat(600), 'v1=x') })).status, 413);
  const used = signed(body, await signWebhook('s', ts, body));
  await used.text();
  assert.equal((await action({ request: used })).status, 500);
});

test('previewLoader and previewExitLoader', async () => {
  const client = { request: async <T>(_d: string, v?: Record<string, unknown>) => ({ preview: v?.['token'] === 'good' ? { id: 1 } : null }) as T };
  const loader = previewLoader({ client });
  const ok = await loader({ request: new Request('https://www.example.com/api/preview?token=good&to=/news/a') });
  assert.equal(ok.status, 307);
  assert.equal(ok.headers.get('Location'), '/news/a');
  assert.match(ok.headers.get('Set-Cookie') ?? '', /^exp_preview=good; Path=\/; HttpOnly; SameSite=Lax; Max-Age=600; Secure$/);
  const evil = await loader({ request: new Request('https://www.example.com/api/preview?token=good&to=https://evil.example') });
  assert.equal(evil.headers.get('Location'), '/');
  assert.equal((await loader({ request: new Request('https://www.example.com/api/preview?token=bad') })).status, 401);
  const exit = await previewExitLoader()({ request: new Request('https://www.example.com/api/preview/exit?to=/b') });
  assert.equal(exit.headers.get('Location'), '/b');
  assert.match(exit.headers.get('Set-Cookie') ?? '', /Max-Age=0/);
});

test('webhookAction: 405 with Allow, streamed bodies above the limit, limit checked at build time', async () => {
  const action = webhookAction({ secret: 's', invalidate: () => undefined, limitBytes: 500 });
  const get = await action({ request: new Request('https://x/api/revalidate') });
  assert.equal(get.headers.get('Allow'), 'POST');
  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      for (let i = 0; i < 3; i++) c.enqueue(new Uint8Array(300));
      c.close();
    },
  });
  assert.equal((await action({ request: new Request('https://x/', { method: 'POST', body: stream, duplex: 'half' } as RequestInit) })).status, 413);
  for (const bad of [Number.NaN, 0, -3, 1.5]) {
    assert.throws(() => webhookAction({ secret: 's', invalidate: () => undefined, limitBytes: bad }), TypeError);
  }
});

test('mergeHeaders: one part\'s public never makes a page with other parts public', () => {
  // a public layout around a part that does not say public (a personal fragment cached by the browser only)
  const merged = mergeHeaders(
    { 'Cache-Control': 'public, max-age=60, s-maxage=3600', 'CDN-Cache-Control': 'public, max-age=3600', 'Cache-Tag': 'c1' },
    { 'Cache-Control': 'max-age=30' },
  );
  assert.equal(merged.get('Cache-Control'), 'max-age=30');
  assert.equal(merged.get('CDN-Cache-Control'), 'max-age=30', 'public does not come along from the other part');
  // the CDN header falls back to a part's Cache-Control: its public alone no longer carries over
  const fallback = mergeHeaders({ 'Cache-Control': 'public, max-age=10', 'CDN-Cache-Control': 'max-age=3600' }, { 'Cache-Control': 'public, max-age=600' });
  assert.equal(fallback.get('CDN-Cache-Control'), 'max-age=600');
  assert.equal(fallback.get('Cache-Control'), 'public, max-age=10');
  // and a private part still makes the whole page private
  const withPrivate = mergeHeaders({ 'Cache-Control': 'public, s-maxage=3600', 'CDN-Cache-Control': 'public, max-age=3600' }, { 'Cache-Control': 'private' });
  assert.equal(withPrivate.get('Cache-Control'), 'private, no-store');
  assert.equal(withPrivate.get('CDN-Cache-Control'), null);
  assert.equal(withPrivate.get('Vary'), 'Cookie');
});

test('exponentialLoaderQuery passes the loader request signal (or its own) to the query', async () => {
  const seen: (AbortSignal | null | undefined)[] = [];
  const client = createClient({
    url: 'https://cms.example.com',
    retry: false,
    fetch: async (_url, init) => {
      seen.push(init.signal);
      if (init.signal?.aborted) throw new DOMException('aborted', 'AbortError');
      return new Response(JSON.stringify({ data: { node: null } }), { headers: { 'Content-Type': 'application/json' } });
    },
  });
  const leaving = new AbortController();
  const request = new Request('https://www.example.com/news', { signal: leaving.signal });
  leaving.abort();
  await assert.rejects(exponentialLoaderQuery({ request }, client, PAGE, { alias: 'news' }), { name: 'ExponentialAbortError' });
  const own = new AbortController();
  own.abort();
  await assert.rejects(exponentialLoaderQuery({ request: new Request('https://x/') }, client, PAGE, { alias: 'a' }, { signal: own.signal }), { name: 'ExponentialAbortError' });
  const fine = await exponentialLoaderQuery({ request: new Request('https://x/') }, client, PAGE, { alias: 'a' });
  assert.deepEqual(fine.data, { node: null });
  assert.equal(seen.length, 1, 'aborted queries never reach fetch; the plain one does, with a signal');
  assert.ok(seen[0]);
});
