// mergeHeaders: the strictest caching rule of all parts, tags joined, Vary combined.
import assert from 'node:assert/strict';
import { mergeHeaders } from '@exponentialcms/react-router';
import { show } from '../_mock/site.js';

// max-age (browsers) and the shared lifetime (s-maxage, or max-age where a part has none) are compared separately
const a = mergeHeaders(
  { 'Cache-Control': 'public, max-age=5, s-maxage=3600, stale-while-revalidate=60', 'Cache-Tag': 'ez-all,c58' },
  { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=30', 'Cache-Tag': 'c312,l868' },
);
show(Object.fromEntries(a));
assert.equal(a.get('Cache-Control'), 'public, max-age=5, s-maxage=60, stale-while-revalidate=30');
assert.equal(a.get('Cache-Tag'), 'ez-all,c58,c312,l868');

// no-cache wins over everything
assert.equal(mergeHeaders({ 'Cache-Control': 'public, s-maxage=600' }, { 'Cache-Control': 'no-cache' }).get('Cache-Control'), 'no-cache');

// stale-while-revalidate only when every part allows it; must-revalidate when any part asks; immutable only when all do
const b = mergeHeaders({ 'Cache-Control': 'max-age=60, stale-while-revalidate=10, immutable' }, { 'Cache-Control': 'max-age=30, must-revalidate' });
assert.equal(b.get('Cache-Control'), 'max-age=30, must-revalidate');

// CDN cache headers by the same rule; a part without one counts with its Cache-Control
const c = mergeHeaders({ 'Cache-Control': 'public, max-age=10', 'CDN-Cache-Control': 'max-age=3600' }, { 'Cache-Control': 'public, max-age=600' });
assert.equal(c.get('CDN-Cache-Control'), 'max-age=600'); // public only when every part's value has it

// one part's public never makes the page public
const mixed = mergeHeaders({ 'Cache-Control': 'public, s-maxage=3600', 'CDN-Cache-Control': 'public, max-age=3600' }, { 'Cache-Control': 'max-age=30' });
assert.equal(mixed.get('Cache-Control'), 'max-age=30');
assert.equal(mixed.get('CDN-Cache-Control'), 'max-age=30');
assert.equal(mergeHeaders({ 'X-Accel-Expires': '600' }, { 'X-Accel-Expires': '30' }).get('X-Accel-Expires'), '30');

// Vary combined, other headers: the later one wins; null and undefined are skipped
const d = mergeHeaders({ Vary: 'Accept-Language', 'X-Frame': 'a' }, null, undefined, { Vary: 'accept-language, Accept-Encoding', 'X-Frame': 'b' });
assert.equal(d.get('Vary'), 'Accept-Language, Accept-Encoding');
assert.equal(d.get('X-Frame'), 'b');

// tags of several CDNs stay in their own headers
const e = mergeHeaders({ 'Surrogate-Key': 'c1 c2' }, { 'Surrogate-Key': 'c3', 'Cache-Tag': 'c9' });
assert.equal(e.get('Surrogate-Key'), 'c1 c2 c3');
assert.equal(e.get('Cache-Tag'), 'c9');
