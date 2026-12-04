// The tag header of each CDN, prefixes for several sites in one zone, and what happens when tags do not fit.
import assert from 'node:assert/strict';
import { createClient } from '@exponentialcms/client';
import { exponentialLoaderQuery, tagHeaderName, tagHeaders } from '@exponentialcms/react-router';
import { mockSite, show } from '../_mock/site.js';

assert.equal(tagHeaderName('cloudflare'), 'Cache-Tag');
assert.equal(tagHeaderName('fastly'), 'Surrogate-Key');
assert.equal(tagHeaderName('netlify'), 'Netlify-Cache-Tag');
assert.equal(tagHeaderName('akamai'), 'Edge-Cache-Tag');
assert.equal(tagHeaderName('exponential'), 'X-Exponential-Cache-Tags');

const tags = ['ez-all', 'c312', 'l868', 'pl556'];
assert.equal(tagHeaders(tags, 'cloudflare').get('Cache-Tag'), 'ez-all,c312,l868,pl556');
assert.equal(tagHeaders(tags, 'fastly', 'blog-').get('Surrogate-Key'), 'blog-ez-all blog-c312 blog-l868 blog-pl556');
assert.equal(tagHeaders(tags, 'exponential').get('X-Exponential-Cache-Tags'), 'ez-all c312 l868 pl556');

// too many tags for one header (16 000 characters): no tags, and nothing may cache the page
const many = Array.from({ length: 4000 }, (_, i) => `c${i}`);
const overflow = tagHeaders(many, 'cloudflare');
assert.equal(overflow.get('Cache-Tag'), null);
assert.equal(overflow.get('Cache-Control'), 'no-store');
// unless you accept a short public lifetime
assert.equal(tagHeaders(many, 'cloudflare', '', 'public, max-age=60').get('Cache-Control'), 'public, max-age=60');

// the same through the loader helper
const site = mockSite({ operations: { Big: () => ({ data: { ok: true }, cacheTags: many }) } });
const client = createClient({ url: 'https://cms.example.com', fetch: site.fetch });
const page = await exponentialLoaderQuery({ request: new Request('https://www.example.com/') }, client, 'query Big { ok }', undefined, {
  cdn: 'akamai',
  overflowCacheControl: 'public, max-age=30',
});
show(Object.fromEntries(page.headers));
assert.equal(page.headers.get('Edge-Cache-Tag'), null);
assert.equal(page.headers.get('Cache-Control'), 'public, max-age=30');
assert.equal(page.cacheTags.length, 4000, 'cacheTags still lists them all');
