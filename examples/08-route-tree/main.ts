// A whole document request: a root layout and a page route, each with a loader, merged by the headers export.
import assert from 'node:assert/strict';
import { createClient } from '@exponentialcms/client';
import { exponentialLoaderQuery, mergeHeaders } from '@exponentialcms/react-router';
import { mockSite, show } from '../_mock/site.js';
import { data, handleDocumentRequest, type RouteModule } from '../_mock/router.js';

const site = mockSite({
  operations: {
    Menu: () => ({ data: { children: { nodes: [{ name: 'News' }, { name: 'About' }] } }, cacheTags: ['ez-all', 'pl2'] }),
    Page: () => ({ data: { node: { name: 'News' } }, cacheTags: ['ez-all', 'c58', 'l60'] }),
    Draft: () => ({ data: { node: { name: 'News (draft)' } } }),
  },
});
const client = createClient({ url: 'https://cms.example.com', fetch: site.fetch });

// app/root.tsx: the menu, cached for an hour at the CDN
const root: RouteModule = {
  async loader({ request }) {
    const menu = await exponentialLoaderQuery({ request }, client, 'query Menu { children(parentId: 2) { nodes { name } } }', undefined, { cdn: 'cloudflare' });
    menu.headers.set('Cache-Control', 'public, max-age=0, s-maxage=3600');
    return data(menu.data, { headers: menu.headers });
  },
  headers: ({ loaderHeaders }) => loaderHeaders,
};
// app/routes/news.tsx: the page, cached for 5 minutes
const page: RouteModule = {
  async loader({ request }) {
    const result = await exponentialLoaderQuery({ request }, client, 'query Page { node(urlAlias: "news") { name } }', undefined, {
      cdn: 'cloudflare',
      previewDocument: 'query Draft($token: String!) { node: preview(token: $token) { name } }',
    });
    if (!result.preview) result.headers.set('Cache-Control', 'public, max-age=0, s-maxage=300');
    return data(result.data, { headers: result.headers });
  },
  headers: ({ loaderHeaders, parentHeaders }) => mergeHeaders(parentHeaders, loaderHeaders),
};

const visitor = await handleDocumentRequest(new Request('https://www.example.com/news'), [root, page]);
show(Object.fromEntries(visitor.headers));
assert.equal(visitor.headers.get('Cache-Tag'), 'ez-all,pl2,c58,l60', 'menu and page tags together');
assert.equal(visitor.headers.get('Cache-Control'), 'public, max-age=0, s-maxage=300', 'the shorter lifetime');

const editor = await handleDocumentRequest(new Request('https://www.example.com/news', { headers: { Cookie: 'exp_preview=exp1.abc' } }), [root, page]);
assert.equal(editor.headers.get('Cache-Control'), 'private, no-store', 'a draft under a public layout stays private');
assert.equal(editor.headers.get('Cache-Tag'), null);
assert.deepEqual(editor.data[1], { node: { name: 'News (draft)' } });
