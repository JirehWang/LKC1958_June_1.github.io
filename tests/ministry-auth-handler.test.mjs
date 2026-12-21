import test from 'node:test';
import assert from 'node:assert/strict';
import { createMinistryAuthHandler } from '../supabase/functions/lkc-ministry-auth/handler.mjs';

test('getPageCodes rejects missing or invalid master code without returning codes', async () => {
  const handler = createMinistryAuthHandler({
    getPageCodes: async () => {
      const err = new Error('denied');
      err.code = '42501';
      throw err;
    },
    verifyUnlockCode: async () => false
  });

  const missingRes = await handler(new Request('https://x.test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'getPageCodes', masterCode: '' })
  }));
  assert.equal(missingRes.status, 400);

  const deniedRes = await handler(new Request('https://x.test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'getPageCodes', masterCode: 'WRONG' })
  }));
  assert.equal(deniedRes.status, 403);
  const body = await deniedRes.json();
  assert.equal(body.success, false);
  assert.equal(body.pages, undefined);
});

test('getPageCodes returns page codes when master authorization succeeds', async () => {
  const handler = createMinistryAuthHandler({
    getPageCodes: async ({ masterCode }) => {
      assert.equal(masterCode, 'TEST-MASTER');
      return [{ uuid: 'u1', page_name: '音控', page_id: 'SND01' }];
    },
    verifyUnlockCode: async () => false
  });

  const res = await handler(new Request('https://x.test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'getPageCodes', masterCode: 'TEST-MASTER' })
  }));
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.success, true);
  assert.deepEqual(body.pages, [{ uuid: 'u1', pageName: '音控', pageId: 'SND01' }]);
});

test('verifyUnlockCode returns 200 on match and 403 on mismatch', async () => {
  const handler = createMinistryAuthHandler({
    getPageCodes: async () => [],
    verifyUnlockCode: async ({ identifier, code }) => identifier === '音控' && code === 'SND01'
  });

  const ok = await handler(new Request('https://x.test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'verifyUnlockCode', identifier: '音控', code: 'SND01' })
  }));
  assert.equal(ok.status, 200);

  const bad = await handler(new Request('https://x.test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'verifyUnlockCode', identifier: '音控', code: 'BAD' })
  }));
  assert.equal(bad.status, 403);
});
