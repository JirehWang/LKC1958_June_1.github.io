const assert = require('node:assert/strict');
const test = require('node:test');

async function loadHandler() {
  return await import('../supabase/functions/lkc-ministry-auth/handler.mjs');
}

function makeReq(body, method = 'POST') {
  return new Request('https://example.test/lkc-ministry-auth', {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
}

test('parseCustomMembers handles JSON strings, objects, plain names, and drops invalid entries', async () => {
  const { parseCustomMembers } = await loadHandler();
  const parsed = parseCustomMembers([
    '{"uid":"LK90001","name":"測試甲","role":"一般同工"}',
    { name: '測試乙', role: '小家長', uid: 'LK90002' },
    '測試小組',
    '',
    '   ',
    '{}',
    null
  ]);
  assert.deepEqual(parsed, [
    { uid: 'LK90001', name: '測試甲', role: '一般同工' },
    { uid: 'LK90002', name: '測試乙', role: '小家長' },
    { name: '測試小組', role: '一般同工' }
  ]);
});

test('getCustomMembers rejects invalid unlock code and returns parsed roster when authorized', async () => {
  const { createMinistryAuthHandler } = await loadHandler();
  const handler = createMinistryAuthHandler({
    getPageCodes: async () => [],
    verifyUnlockCode: async ({ identifier, code }) => identifier === '範例班表' && code === 'PAGE01',
    getPageCustomMembers: async () => ({
      page_name: '範例班表',
      custom_members: ['{"uid":"LK90003","name":"測試丙","role":"一般同工"}'],
      prompt: 'test prompt'
    }),
    savePageCustomMembers: async () => null
  });

  const denied = await handler(makeReq({ action: 'getCustomMembers', identifier: '範例班表', code: 'WRONG' }));
  assert.equal(denied.status, 403);

  const missing = await handler(makeReq({ action: 'getCustomMembers', identifier: '', code: 'PAGE01' }));
  assert.equal(missing.status, 400);

  const ok = await handler(makeReq({ action: 'getCustomMembers', identifier: '範例班表', code: 'PAGE01' }));
  assert.equal(ok.status, 200);
  const body = await ok.json();
  assert.equal(body.success, true);
  assert.equal(body.pageName, '範例班表');
  assert.deepEqual(body.customMembers, [{ uid: 'LK90003', name: '測試丙', role: '一般同工' }]);
  assert.equal(body.prompt, 'test prompt');
});

test('saveCustomMembers validates authorization and serializes normalized entries as JSON strings', async () => {
  const { createMinistryAuthHandler } = await loadHandler();
  let captured = null;
  const handler = createMinistryAuthHandler({
    getPageCodes: async () => [],
    verifyUnlockCode: async ({ identifier, code }) => identifier === '範例班表' && code === 'MASTER_TEST',
    getPageCustomMembers: async () => null,
    savePageCustomMembers: async ({ identifier, members }) => {
      captured = { identifier, members };
      return { page_name: '範例班表', custom_members: members };
    }
  });

  const badFormat = await handler(makeReq({ action: 'saveCustomMembers', identifier: '範例班表', code: 'MASTER_TEST', members: 'oops' }));
  assert.equal(badFormat.status, 400);

  const denied = await handler(makeReq({ action: 'saveCustomMembers', identifier: '範例班表', code: 'BAD', members: [{ name: '測試丙' }] }));
  assert.equal(denied.status, 403);
  assert.equal(captured, null);

  const ok = await handler(makeReq({
    action: 'saveCustomMembers',
    identifier: '範例班表',
    code: 'MASTER_TEST',
    members: [{ name: ' 測試丙 ', uid: 'LK90003', role: '一般同工' }]
  }));
  assert.equal(ok.status, 200);
  assert.deepEqual(captured, {
    identifier: '範例班表',
    members: ['{"uid":"LK90003","name":"測試丙","role":"一般同工"}']
  });
  const body = await ok.json();
  assert.deepEqual(body.customMembers, [{ uid: 'LK90003', name: '測試丙', role: '一般同工' }]);
});
