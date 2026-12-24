import assert from 'node:assert/strict';
import test from 'node:test';
import { createNewFamilyApiHandler, signSessionToken, verifySessionToken } from '../supabase/functions/lkc-new-family-api/handler.mjs';

function makeDb() {
  const rows = [
    { id: '1', form_number: '20261220101', row_number: 2, name: '王小明', gender: '男', status: 'tracking', phone: '0912345678' }
  ];
  return {
    rows,
    async getTrackingCases() { return rows.filter(r => r.status === 'tracking'); },
    async getClosedCases() { return rows.filter(r => r.status === 'closed'); },
    async submitNewFamily(data, meta) {
      const fn = `${meta.basePrefix}01`;
      rows.push({ id: '2', form_number: fn, row_number: 3, name: data['姓名'], status: 'tracking' });
      return { formNumber: fn, rowNumber: 3 };
    },
    async updateCase() { return 2; },
    async deleteCase() {},
    async markMemberStatuses(items) { return items.length; },
    async closeCases(payload) { return (payload.ids || []).length; }
  };
}

function makeReq(body, headers = {}) {
  return new Request('https://example.test/functions/v1/lkc-new-family-api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '1.2.3.4', ...headers },
    body: JSON.stringify(body)
  });
}

test('rejects unauthenticated reads with 401', async () => {
  const handler = createNewFamilyApiHandler({ staffCode: 'test-code-123', sessionSecret: 's'.repeat(32), db: makeDb() });
  const res = await handler(makeReq({ action: 'getTrackingCases' }));
  assert.equal(res.status, 401);
});

test('login issues valid HMAC token and allows tracking reads', async () => {
  let now = 1_700_000_000_000;
  const db = makeDb();
  const handler = createNewFamilyApiHandler({ staffCode: 'test-code-123', sessionSecret: 's'.repeat(32), db, nowFn: () => now });

  const bad = await handler(makeReq({ action: 'login', code: 'wrong' }));
  assert.equal(bad.status, 403);

  const ok = await handler(makeReq({ action: 'login', code: 'test-code-123' }));
  assert.equal(ok.status, 200);
  const { token, expiresAt } = await ok.json();
  assert.ok(token);
  assert.ok(expiresAt > now);

  const read = await handler(makeReq({ action: 'getTrackingCases' }, { 'x-staff-session': token }));
  assert.equal(read.status, 200);
  const json = await read.json();
  assert.equal(json.success, true);
  assert.equal(json.data.length, 1);
  assert.equal(json.data[0]['姓名'], '王小明');

  // Expired token rejected
  now = expiresAt + 1;
  const expired = await handler(makeReq({ action: 'getTrackingCases' }, { 'x-staff-session': token }));
  assert.equal(expired.status, 401);
});

test('rejects tampered token and enforces login rate limit', async () => {
  const secret = 'k'.repeat(32);
  const { token } = await signSessionToken(secret, 1000, 60_000);
  assert.equal((await verifySessionToken(token, secret, 2000)).ok, true);
  assert.equal((await verifySessionToken(token + 'x', secret, 2000)).ok, false);

  const handler = createNewFamilyApiHandler({ staffCode: 'real-pass', sessionSecret: secret, db: makeDb() });
  for (let i = 0; i < 8; i++) {
    const r = await handler(makeReq({ action: 'login', code: 'bad-' + i }));
    assert.equal(r.status, 403);
  }
  const blocked = await handler(makeReq({ action: 'login', code: 'real-pass' }));
  assert.equal(blocked.status, 429);
});

test('returns 503 when server secrets are missing', async () => {
  const handler = createNewFamilyApiHandler({ staffCode: '', sessionSecret: '', db: makeDb() });
  const res = await handler(makeReq({ action: 'login', code: 'anything' }));
  assert.equal(res.status, 503);
});

test('defers GAS backup on writes without blocking response while keeping syncExistingMemberCodes awaited', async () => {
  const secret = 'd'.repeat(32);
  const { token } = await signSessionToken(secret, Date.now(), 60_000);
  const deferred = [];
  let releaseBackup;
  let backupDone = false;
  let lastBackupAction = '';

  const handler = createNewFamilyApiHandler({
    staffCode: 'pass',
    sessionSecret: secret,
    db: makeDb(),
    backupToGas: async (action) => {
      lastBackupAction = action;
      if (action === 'syncExistingMemberCodes') {
        return { success: true, synced: 3 };
      }
      await new Promise((resolve) => {
        releaseBackup = resolve;
      });
      backupDone = true;
      return { success: true };
    },
    deferTask: (task) => {
      deferred.push(task);
    }
  });

  const writeRes = await handler(makeReq({
    action: 'submitNewFamily',
    data: { '姓名': '陳測試', '聚會別': '華語', '首次來訪日': '2026-12-24' }
  }, { 'x-staff-session': token }));

  assert.equal(writeRes.status, 200);
  const writeJson = await writeRes.json();
  assert.equal(writeJson.success, true);
  assert.equal(backupDone, false, 'write response must not wait for GAS backup');
  assert.equal(deferred.length, 1);

  releaseBackup();
  await Promise.all(deferred);
  assert.equal(backupDone, true);
  assert.equal(lastBackupAction, 'submitNewFamily');

  const syncRes = await handler(makeReq({
    action: 'syncExistingMemberCodes',
    data: {}
  }, { 'x-staff-session': token }));
  assert.equal(syncRes.status, 200);
  const syncJson = await syncRes.json();
  assert.deepEqual(syncJson, { success: true, synced: 3 });
});
