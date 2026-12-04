// With the preview cookie, the loader reads the draft and keeps the page private.
import assert from 'node:assert/strict';
import { createClient } from '@exponentialcms/client';
import { exponentialLoaderQuery } from '@exponentialcms/react-router';
import { mockSite, show } from '../_mock/site.js';

const site = mockSite({
  operations: {
    Page: () => ({ data: { node: { name: 'Published title' } }, cacheTags: ['ez-all', 'c312'] }),
    Draft: (req) => ({ data: { node: { name: `Draft title (token ${String(req.variables?.['token'])})` } } }),
  },
});
const client = createClient({ url: 'https://cms.example.com', fetch: site.fetch });
const PAGE = 'query Page($alias: String!) { node(urlAlias: $alias) { name } }';
const DRAFT = 'query Draft($alias: String!, $token: String!) { node: preview(token: $token) { name } }';

const run = (cookie?: string, varyOnCookie = false) =>
  exponentialLoaderQuery<{ node: { name: string } }>(
    { request: new Request('https://www.example.com/news', cookie ? { headers: { Cookie: cookie } } : {}) },
    client,
    PAGE,
    { alias: 'news' },
    { cdn: 'cloudflare', previewDocument: DRAFT, varyOnCookie },
  );

// a visitor: the published page, tagged
const live = await run();
assert.equal(live.preview, false);
assert.equal(live.headers.get('Cache-Tag'), 'ez-all,c312');
assert.equal(live.headers.get('Vary'), null);

// an editor with the preview cookie: the draft, with the token as a variable, private and untagged
const draft = await run('exp_preview=exp1.abc');
show(draft.data, Object.fromEntries(draft.headers));
assert.equal(draft.preview, true);
assert.equal(draft.data.node.name, 'Draft title (token exp1.abc)');
assert.equal(draft.headers.get('Cache-Control'), 'private, no-store');
assert.equal(draft.headers.get('Vary'), 'Cookie');
assert.equal(draft.headers.get('Cache-Tag'), null);
assert.deepEqual(draft.cacheTags, []);
assert.equal(site.requests.at(-1)?.variables?.['token'], 'exp1.abc');

// a malformed cookie value: still private, but the normal document runs (the token is never sent)
const odd = await run('exp_preview=not a token');
assert.equal(odd.preview, true);
assert.equal(odd.data.node.name, 'Published title');
assert.equal(odd.headers.get('Cache-Control'), 'private, no-store');

// varyOnCookie: public answers vary on cookies too
assert.equal((await run(undefined, true)).headers.get('Vary'), 'Cookie');
