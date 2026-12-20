const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { wrapSupabaseWriteProxy } = require(path.join(__dirname, '..', 'supabase', 'supabase-config.js'));

function createMockSupabaseClient(calls) {
  function recordChain(table, op, payload, upsertOptions) {
    const entry = { table, op, payload, upsertOptions, filters: [], selectAfter: null, singleMode: null };
    const chain = {
      eq(col, val) { entry.filters.push(['eq', col, val]); return chain; },
      neq(col, val) { entry.filters.push(['neq', col, val]); return chain; },
      in(col, vals) { entry.filters.push(['in', col, vals]); return chain; },
      or(expr) { entry.filters.push(['or', expr]); return chain; },
      select(cols) { entry.selectAfter = cols === undefined ? '' : cols; return chain; },
      single() { entry.singleMode = 'single'; return chain; },
      maybeSingle() { entry.singleMode = 'maybeSingle'; return chain; },
      then(resolve, reject) {
        calls.directCalls.push(entry);
        return Promise.resolve({ data: [{ ok: true, direct: true }], error: null }).then(resolve, reject);
      }
    };
    return chain;
  }

  return {
    from(table) {
      return {
        select(cols) {
          return recordChain(table, 'select', cols);
        },
        insert(payload) {
          return recordChain(table, 'insert', payload);
        },
        update(payload) {
          return recordChain(table, 'update', payload);
        },
        upsert(payload, opts) {
          return recordChain(table, 'upsert', payload, opts);
        },
        delete() {
          return recordChain(table, 'delete', null);
        }
      };
    }
  };
}

test('read queries pass straight through to the underlying Supabase client', async () => {
  const calls = { directCalls: [], proxyCalls: [] };
  const raw = createMockSupabaseClient(calls);
  const sb = wrapSupabaseWriteProxy(raw, {
    writeProxyUrl: 'https://example.test/functions/v1/lkc-write-proxy',
    anonKey: 'anon-test',
    fetch: async (url, init) => {
      calls.proxyCalls.push({ url, body: JSON.parse(init.body) });
      return { ok: true, status: 200, json: async () => ({ data: [], error: null }) };
    }
  });

  const res = await sb.from('calendar_events').select('*').eq('date', '2026-12-09');
  assert.equal(res.error, null);
  assert.equal(calls.proxyCalls.length, 0);
  assert.equal(calls.directCalls.length, 1);
  assert.equal(calls.directCalls[0].op, 'select');
});

test('write queries route through lkc-write-proxy with filters, upsertOptions, and select', async () => {
  const calls = { directCalls: [], proxyCalls: [] };
  const raw = createMockSupabaseClient(calls);
  const sb = wrapSupabaseWriteProxy(raw, {
    writeProxyUrl: 'https://example.test/functions/v1/lkc-write-proxy',
    anonKey: 'anon-test',
    fetch: async (url, init) => {
      calls.proxyCalls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
      return { ok: true, status: 200, json: async () => ({ data: [{ id: 1 }], error: null }) };
    }
  });

  const res1 = await sb.from('ministry_schedules')
    .upsert([{ page_name: '音控', date: '2026-12-13' }], { onConflict: 'page_name,date' })
    .select();
  assert.equal(res1.error, null);
  assert.deepEqual(res1.data, [{ id: 1 }]);

  const res2 = await sb.from('calendar_events')
    .delete()
    .in('event_id', ['e1', 'e2']);
  assert.equal(res2.error, null);

  assert.equal(calls.directCalls.length, 0);
  assert.equal(calls.proxyCalls.length, 2);
  assert.equal(calls.proxyCalls[0].body.table, 'ministry_schedules');
  assert.equal(calls.proxyCalls[0].body.op, 'upsert');
  assert.deepEqual(calls.proxyCalls[0].body.upsertOptions, { onConflict: 'page_name,date' });
  assert.equal(calls.proxyCalls[0].body.selectAfter, '');
  assert.equal(calls.proxyCalls[1].body.op, 'delete');
  assert.deepEqual(calls.proxyCalls[1].body.filters, [{ type: 'in', column: 'event_id', values: ['e1', 'e2'] }]);
});

test('falls back to direct write only on 404 (not deployed yet), never on 403', async () => {
  const calls = { directCalls: [], proxyCalls: [] };
  const raw = createMockSupabaseClient(calls);

  const sb404 = wrapSupabaseWriteProxy(raw, {
    writeProxyUrl: 'https://example.test/functions/v1/lkc-write-proxy',
    anonKey: 'anon-test',
    fetch: async () => ({ ok: false, status: 404, json: async () => ({ error: { message: 'Not found' } }) })
  });
  const res404 = await sb404.from('sunday_bulletins').upsert({ date: '2026-12-13' });
  assert.equal(res404.error, null);
  assert.equal(calls.directCalls.length, 1);

  const sb403 = wrapSupabaseWriteProxy(raw, {
    writeProxyUrl: 'https://example.test/functions/v1/lkc-write-proxy',
    anonKey: 'anon-test',
    fetch: async () => ({ ok: false, status: 403, json: async () => ({ error: { message: 'Forbidden' } }) })
  });
  const res403 = await sb403.from('sunday_bulletins').delete().eq('date', '2026-12-13');
  assert.equal(res403.error.message, 'Forbidden');
  assert.equal(calls.directCalls.length, 1);
});

test('Edge Function allowlist excludes group_members and RLS tightening SQL covers all 22 application tables', () => {
  const edgeSrc = fs.readFileSync(
    path.join(__dirname, '..', 'supabase', 'functions', 'lkc-write-proxy', 'index.ts'),
    'utf8'
  );
  const sqlSrc = fs.readFileSync(
    path.join(__dirname, '..', 'scripts', 'tighten_supabase_rls.sql'),
    'utf8'
  );

  const proxyTables = [
    'groups', 'group_attendance_records',
    'calendar_types', 'calendar_fields', 'calendar_events', 'calendar_event_values',
    'ministry_pages', 'ministry_fields', 'ministry_schedules',
    'new_family_cases', 'attendance_records', 'church_members',
    'worship_positions', 'worship_team_members', 'worship_schedules', 'worship_calendar_links',
    'worship_ppt_layouts',
    'sunday_bulletins', 'sunday_bulletin_reports', 'sunday_bulletin_praise', 'sunday_bulletin_praise_titles'
  ];

  for (const tbl of proxyTables) {
    assert.match(edgeSrc, new RegExp(`\\b${tbl}:\\s*new Set\\(`), `Edge Function missing ${tbl}`);
    assert.match(sqlSrc, new RegExp(`'${tbl}'`), `RLS SQL missing ${tbl}`);
  }
  assert.doesNotMatch(edgeSrc, /\bgroup_members:\s*new Set\(/, 'group_members writes must go through lkc-group-write');
  assert.match(sqlSrc, /'group_members'/, 'RLS SQL missing group_members');
  assert.match(sqlSrc, /REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public\.%I FROM anon/);
});
