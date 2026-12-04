/** exponentialLoaderQuery against a real Exponential: EXPONENTIAL_CONTRACT_URL (a demo or test site, never production). Read only. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@exponentialcms/client';
import { exponentialLoaderQuery } from '../src/index.js';

const url = process.env['EXPONENTIAL_CONTRACT_URL'];

test('a loader query returns the data and tags the page', { skip: url ? false : 'EXPONENTIAL_CONTRACT_URL is not set' }, async () => {
  const client = createClient({ url: url ?? '' });
  const request = new Request('https://www.example.com/');
  const page = await exponentialLoaderQuery<{ siteaccess: { rootNodeId: number } }>({ request, params: {} }, client, '{ siteaccess { rootNodeId } }', undefined, {
    cdn: 'cloudflare',
  });
  assert.ok(page.data.siteaccess.rootNodeId > 0);
  const node = await exponentialLoaderQuery<{ node: { name: string } | null }>(
    { request },
    client,
    'query ($id: Int) { node(id: $id) { name } }',
    { id: page.data.siteaccess.rootNodeId },
    { cdn: 'cloudflare' },
  );
  assert.equal(typeof node.data.node?.name, 'string');
  assert.ok(node.cacheTags.includes('ez-all'), `tags: ${node.cacheTags.join(' ')}`);
  assert.match(node.headers.get('Cache-Tag') ?? '', /(^|,)ez-all(,|$)/);
  assert.equal(node.preview, false);
});
