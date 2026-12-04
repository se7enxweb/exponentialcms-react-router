// A loader that reads a page and returns it with the purge tags of the page in the CDN's tag header.
import assert from 'node:assert/strict';
import { createClient } from '@exponentialcms/client';
import { exponentialLoaderQuery, type LoaderArgsLike } from '@exponentialcms/react-router';
import { mockSite, show } from '../_mock/site.js';
import { data } from '../_mock/router.js';

const site = mockSite({
  operations: {
    Page: (req) => ({
      data: { node: req.variables?.['alias'] === 'news' ? { name: 'News' } : null },
      cacheTags: ['ez-all', 'c58', 'ct1', 's1', 'l60', 'pl2', 'p2', 'p60'],
    }),
  },
});
const client = createClient({ url: 'https://cms.example.com', siteaccess: 'site', fetch: site.fetch });
const PAGE = 'query Page($alias: String!) { node(urlAlias: $alias) { name } }';

// app/routes/$.tsx
async function loader({ request, params }: LoaderArgsLike) {
  const page = await exponentialLoaderQuery<{ node: { name: string } | null }>({ request }, client, PAGE, { alias: params?.['*'] ?? '' }, { cdn: 'cloudflare' });
  if (!page.data.node) throw data(null, { status: 404, headers: page.headers });
  return data(page.data, { headers: page.headers });
}

const visitor = new Request('https://www.example.com/news', { headers: { Cookie: 'theme=dark; session=abc' } });
const answer = await loader({ request: visitor, params: { '*': 'news' } });
show(answer.data, Object.fromEntries(new Headers(answer.init?.headers ?? {})));
assert.deepEqual(answer.data, { node: { name: 'News' } });
assert.equal(new Headers(answer.init?.headers ?? {}).get('Cache-Tag'), 'ez-all,c58,ct1,s1,l60,pl2,p2,p60');

// the visitor's cookies never reach the API
assert.equal(site.requests[0]?.headers.get('Cookie'), null);

// a missing page: a thrown 404 that still carries the headers
await assert.rejects(loader({ request: new Request('https://www.example.com/nope'), params: { '*': 'nope' } }), (thrown: unknown) => {
  const t = thrown as ReturnType<typeof data>;
  return t.init?.status === 404;
});
