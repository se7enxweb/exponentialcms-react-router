// The preview resource routes: enter with a token, leave again.
import assert from 'node:assert/strict';
import { createClient } from '@exponentialcms/client';
import { previewExitLoader, previewLoader } from '@exponentialcms/react-router';
import { mockSite, show } from '../_mock/site.js';

const site = mockSite({
  operations: {
    ExponentialPreviewCheck: (req) =>
      req.variables?.['token'] === 'exp1.valid'
        ? { data: { preview: { id: 59338 } } }
        : { data: { preview: null }, errors: [{ message: 'The preview token is not valid.', extensions: { code: 'FORBIDDEN' } }] },
  },
});
const client = createClient({ url: 'https://cms.example.com', fetch: site.fetch, retry: false });

// app/routes/api.preview.ts and app/routes/api.preview.exit.ts
const enter = previewLoader({ client, maxAgeSeconds: 600 });
const leave = previewExitLoader();

const entered = await enter({ request: new Request('https://www.example.com/api/preview?token=exp1.valid&to=/news') });
show(entered.status, entered.headers.get('Location'), entered.headers.get('Set-Cookie'));
assert.equal(entered.status, 307);
assert.equal(entered.headers.get('Location'), '/news');
assert.match(entered.headers.get('Set-Cookie') ?? '', /^exp_preview=exp1\.valid; Path=\/; HttpOnly; SameSite=Lax; Max-Age=600; Secure$/);

assert.equal((await enter({ request: new Request('https://www.example.com/api/preview?token=exp1.forged') })).status, 401);
assert.equal((await enter({ request: new Request('https://www.example.com/api/preview') })).status, 400);
const offsite = await enter({ request: new Request('https://www.example.com/api/preview?token=exp1.valid&to=https://evil.example/') });
assert.equal(offsite.headers.get('Location'), '/');

const left = await leave({ request: new Request('https://www.example.com/api/preview/exit?to=/news') });
assert.equal(left.status, 307);
assert.match(left.headers.get('Set-Cookie') ?? '', /Max-Age=0/);
