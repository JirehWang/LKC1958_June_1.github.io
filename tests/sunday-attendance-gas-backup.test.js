const assert = require('node:assert/strict');
const test = require('node:test');

const { AttendanceSupabaseService } = require('../apps/LKC_SundayserviceAttendance/attendance-supabase.js');

function createQuery(result, calls, table) {
  const query = {
    select() { return query; },
    order() { return query; },
    eq() { return query; },
    limit() { return Promise.resolve(result); },
    maybeSingle() { return Promise.resolve(result); },
    insert(row) {
      calls.push({ table, op: 'insert', row });
      return Promise.resolve({ error: null });
    },
    upsert(row, options) {
      calls.push({ table, op: 'upsert', row, options });
      return Promise.resolve({ error: null });
    },
    update(row) {
      return {
        eq(col, val) {
          calls.push({ table, op: 'update', row, col, val });
          return Promise.resolve({ error: null });
        }
      };
    },
    delete() {
      return {
        eq(col, val) {
          calls.push({ table, op: 'delete', col, val });
          return Promise.resolve({ error: null });
        }
      };
    },
    then(resolve, reject) {
      return Promise.resolve(result).then(resolve, reject);
    }
  };
  return query;
}

function installAttendanceHarness(existingAttendance = null) {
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
        return createQuery({ data: existingAttendance, error: null }, supabaseCalls, table);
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

test('revokeAttendance deletes attendance_records row when last UID is removed and new friends are zero', async () => {
  const { supabaseCalls } = installAttendanceHarness({
    id: 'row-empty',
    service_type: '台語',
    date: '2026-12-13',
    present_uids: ['LK00001'],
    new_friends_male: 0,
    new_friends_female: 0
  });

  const res = await AttendanceSupabaseService.revokeAttendance('LK00001', '台語', 'tester', '2026/12/13');
  assert.equal(res, 'OK');
  assert.equal(supabaseCalls.length, 1);
  assert.equal(supabaseCalls[0].op, 'delete');
  assert.equal(supabaseCalls[0].col, 'id');
  assert.equal(supabaseCalls[0].val, 'row-empty');
});

test('revokeAttendance updates instead of deleting when new friends remain', async () => {
  const { supabaseCalls } = installAttendanceHarness({
    id: 'row-nf',
    service_type: '台語',
    date: '2026-12-13',
    present_uids: ['LK00001'],
    new_friends_male: 1,
    new_friends_female: 0
  });

  const res = await AttendanceSupabaseService.revokeAttendance('LK00001', '台語', 'tester', '2026/12/13');
  assert.equal(res, 'OK');
  assert.equal(supabaseCalls.length, 1);
  assert.equal(supabaseCalls[0].op, 'update');
  assert.deepEqual(supabaseCalls[0].row.present_uids, []);
});

test('saveAttendance skips upsert and deletes existing row when record becomes empty', async () => {
  const { supabaseCalls } = installAttendanceHarness({
    id: 'row-to-clear',
    present_uids: []
  });

  const res = await AttendanceSupabaseService.saveAttendance(['2026/12/13', [], '台語', 0, 0]);
  assert.equal(res, '✅ 已清除當天空白紀錄');
  assert.equal(supabaseCalls.length, 1);
  assert.equal(supabaseCalls[0].op, 'delete');
  assert.equal(supabaseCalls[0].val, 'row-to-clear');
});

test('saveAttendance does not insert a brand-new empty row', async () => {
  const { supabaseCalls } = installAttendanceHarness(null);

  const res = await AttendanceSupabaseService.saveAttendance(['2026/12/13', [], '台語', 0, 0]);
  assert.equal(res, '✅ 已清除當天空白紀錄');
  assert.equal(supabaseCalls.length, 0);
});

test('addMember passes generated uid to GAS backup and leaves role empty without group', async () => {
  const gasCalls = [];
  const supabaseCalls = [];
  const existingMembers = [{ uid: 'LK00001', name: '測試會友' }];
  const fakeFetch = async (url, options) => {
    gasCalls.push({ url, options });
    return { ok: true, status: 200, text: async () => JSON.stringify({ data: '✅ 新增成功！編號：LK00002' }) };
  };
  const client = {
    from(table) {
      if (table === 'church_members') {
        let filterName = null;
        const q = {
          select() { return q; },
          eq(col, val) { if (col === 'name') filterName = val; return q; },
          limit() {
            const rows = filterName ? existingMembers.filter(m => m.name === filterName) : existingMembers;
            return Promise.resolve({ data: rows, error: null });
          },
          insert(row) {
            supabaseCalls.push({ table, op: 'insert', row });
            return Promise.resolve({ error: null });
          },
          then(resolve, reject) {
            return Promise.resolve({ data: existingMembers, error: null }).then(resolve, reject);
          }
        };
        return q;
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

  const res = await AttendanceSupabaseService.addMember({ name: '新會友測試', gender: '女' });
  assert.equal(res, '✅ 成功新增會友：新會友測試（編號：LK00002）');
  assert.equal(supabaseCalls.length, 1);
  assert.equal(supabaseCalls[0].op, 'insert');
  assert.equal(supabaseCalls[0].row.uid, 'LK00002');
  assert.equal(supabaseCalls[0].row.role, '');

  await new Promise(resolve => setTimeout(resolve, 100));
  const addMemberBodies = gasCalls
    .map(call => JSON.parse(call.options.body))
    .filter(body => body.action === 'addMember');
  assert.equal(addMemberBodies.length, 1);
  assert.equal(addMemberBodies[0].payload.uid, 'LK00002');
  assert.equal(addMemberBodies[0].payload.role, '');
});

test('addMember detects existing member even when duplicate names exist', async () => {
  const gasCalls = [];
  const supabaseCalls = [];
  const client = {
    from(table) {
      if (table === 'church_members') {
        return createQuery({
          data: [
            { uid: 'LK00302', name: '秦宏志' },
            { uid: 'LK00384', name: '秦宏志' }
          ],
          error: null
        }, supabaseCalls, table);
      }
      throw new Error(`unexpected table: ${table}`);
    }
  };
  global.window = {
    _RESET_SUPABASE_FOR_TEST: true,
    _SUPABASE_CONFIG: { url: 'https://supabase.test', anonKey: 'anon-test' },
    GAS_CONFIG: { apiUrl: 'https://gas.test/exec' },
    supabase: { createClient: () => client },
    fetch: async (url, options) => { gasCalls.push({ url, options }); return { ok: true, status: 200, text: async () => '{}' }; }
  };

  const res = await AttendanceSupabaseService.addMember({ name: '秦宏志', gender: '男' });
  assert.equal(res, '⚠️ 會友姓名「秦宏志」已存在（編號：LK00302）');
  assert.equal(supabaseCalls.length, 0);
  await new Promise(resolve => setTimeout(resolve, 50));
  assert.equal(gasCalls.length, 0);
});
