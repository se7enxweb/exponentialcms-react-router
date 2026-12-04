// mergeHeaders keeps private pages private: private, no-store, a cookie, or a private CDN header.
import assert from 'node:assert/strict';
import { mergeHeaders } from '@exponentialcms/react-router';
import { show } from '../_mock/site.js';

const publicParent = { 'Cache-Control': 'public, s-maxage=3600', 'CDN-Cache-Control': 'max-age=3600', 'Cache-Tag': 'ez-all,c58' };

// a preview loader (private, no-store) under a public layout
const preview = mergeHeaders(publicParent, { 'Cache-Control': 'private, no-store', Vary: 'Cookie' });
show(Object.fromEntries(preview));
assert.equal(preview.get('Cache-Control'), 'private, no-store');
assert.equal(preview.get('Cache-Tag'), null);
assert.equal(preview.get('CDN-Cache-Control'), null);
assert.equal(preview.get('Vary'), 'Cookie');

// a page that sets a cookie is private too, and keeps its cookie
const login = mergeHeaders(publicParent, { 'Set-Cookie': 'session=abc; HttpOnly' });
assert.equal(login.get('Cache-Control'), 'private, no-store');
assert.equal(login.get('Set-Cookie'), 'session=abc; HttpOnly');
assert.equal(login.get('Cache-Tag'), null);

// a private CDN cache header counts as well
const cdnPrivate = mergeHeaders({ 'Cache-Control': 'public, max-age=60' }, { 'Surrogate-Control': 'no-store' });
assert.equal(cdnPrivate.get('Cache-Control'), 'private, no-store');
assert.equal(cdnPrivate.get('Surrogate-Control'), null);

// tags that do not fit, once merged: no tags, no CDN header, no-store
const many = Array.from({ length: 2500 }, (_, i) => `c${i}`).join(',');
const full = mergeHeaders({ 'Cache-Control': 'public, s-maxage=60', 'Cache-Tag': many }, { 'Cache-Tag': many.replace(/c/g, 'l') });
assert.equal(full.get('Cache-Control'), 'no-store');
assert.equal(full.get('Cache-Tag'), null);
