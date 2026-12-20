const assert = require('node:assert/strict');
const test = require('node:test');

const { AttendanceSupabaseService } = require('../apps/LKC_SundayserviceAttendance/attendance-supabase.js');

function createQuery(result, calls, table) {
  const query = {
    select() { return query; },
    order() { return query; },
    eq() { return query; },
    maybeSingle() { return Promise.resolve(result); },
    upsert(row, options) {
      calls.push({ table, row, options });
      return Promise.resolve({ error: null });
    },
    then(resolve, reject) {
      return Promise.resolve(result).then(resolve, reject);
    }
  };
  return query;
}

function installAttendanceHarness() {
  const gasCalls = [];
  const supabaseCalls = [];
  const fakeFetch = async (url, options) => {
    gasCalls.push({ url, options });
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ data: '✅ 同步成功' })
    };
  };
  const client = {
    from(table) {
      if (table === 'church_members') {
        return createQuery({ data: [{ uid: 'LK00001', name: '測試會友' }], error: null }, supabaseCalls, table);
      }
      if (table === 'attendance_records') {
        return createQuery({ data: null, error: null }, supabaseCalls, table);
      }
      throw new Error(`unexpected table: ${table}`);
    }
  };

  global.window = {
    _RESET_SUPABASE_FOR_TEST: true,
    _SUPABASE_CONFIG: { url: 'https://supabase.test', anonKey: 'anon-test' },
    GAS_CONFIG: { apiUrl: 'https://gas.test/exec' },
    supabase: { createClient: () => client },
    fetch: fakeFetch
  };
  global.fetch = fakeFetch;

  return { gasCalls, supabaseCalls };
}

test('Supabase attendance save triggers non-blocking GAS backup asynchronously', async () => {
  const { gasCalls } = installAttendanceHarness();
  const payload = [
    '2026/9/16',
    ['LK00001'],
    '華語',
    1,
    2,
    Date.now()
  ];

  await AttendanceSupabaseService.saveAttendance(payload);
  assert.equal(gasCalls.length, 0, 'saveAttendance 應採非阻塞背景備份，不等待 GAS 完成');

  await new Promise(resolve => setTimeout(resolve, 100));
  assert.equal(gasCalls.length, 1);
  const body = JSON.parse(gasCalls[0].options.body);
  assert.equal(body.action, 'saveAttendance');
  assert.deepEqual(body.payload, payload);
});
