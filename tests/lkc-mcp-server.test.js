const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const test = require('node:test');

function createFakeSupabase(seed = {}) {
  const ops = [];
  const tables = {
    calendar_types: seed.calendar_types || [
      { type_id: 'root_sermon', name: '講道資訊', parent_type_id: null, icon: '📖', sync_to_worship: true },
      { type_id: 'tw_sermon', name: '台語/聯合', parent_type_id: 'root_sermon', icon: '🎤', sync_to_worship: true }
    ],
    calendar_fields: seed.calendar_fields || [
      { field_id: 'f_topic', type_id: 'root_sermon', name: '講題', field_type: 'text', is_required: true, sort_order: 1 },
      { field_id: 'f_speaker', type_id: 'root_sermon', name: '講員', field_type: 'text', is_required: true, sort_order: 2 },
      { field_id: 'f_scripture', type_id: 'root_sermon', name: '經文', field_type: 'text', is_required: false, sort_order: 3 }
    ],
    calendar_events: seed.calendar_events || [],
    calendar_event_values: seed.calendar_event_values || [],
    ministry_pages: seed.ministry_pages || [
      { page_id: 'p_sound', page_name: '音控', template_type: 'ministry', status: '顯示' }
    ],
    ministry_fields: seed.ministry_fields || [
      { page_name: '音控', field_name: '音控同工', enabled: true, sort_order: 1 }
    ],
    ministry_schedules: seed.ministry_schedules || [],
    sunday_bulletins: seed.sunday_bulletins || [],
    sunday_bulletin_reports: seed.sunday_bulletin_reports || [],
    sunday_bulletin_praise: seed.sunday_bulletin_praise || [],
    sunday_bulletin_praise_titles: seed.sunday_bulletin_praise_titles || []
  };

  function makeBuilder(table) {
    const state = { filters: [], isSingle: false };
    const builder = {
      select() { return builder; },
      order() { return builder; },
      limit() { return builder; },
      eq(col, val) { state.filters.push(r => r[col] === val); return builder; },
      gte(col, val) { state.filters.push(r => String(r[col]) >= String(val)); return builder; },
      lte(col, val) { state.filters.push(r => String(r[col]) <= String(val)); return builder; },
      in(col, vals) { state.filters.push(r => vals.includes(r[col])); return builder; },
      maybeSingle() { state.isSingle = true; return builder; },
      upsert(payload, opts) {
        ops.push({ table, op: 'upsert', payload, opts });
        const rows = Array.isArray(payload) ? payload : [payload];
        tables[table].push(...rows);
        return Promise.resolve({ data: rows, error: null });
      },
      insert(payload) {
        ops.push({ table, op: 'insert', payload });
        const rows = Array.isArray(payload) ? payload : [payload];
        tables[table].push(...rows);
        return Promise.resolve({ data: rows, error: null });
      },
      delete() {
        ops.push({ table, op: 'delete', filters: state.filters });
        return {
          eq(col, val) {
            tables[table] = tables[table].filter(r => r[col] !== val);
            return {
              in(col2, vals2) {
                tables[table] = tables[table].filter(r => !vals2.includes(r[col2]));
                return Promise.resolve({ data: null, error: null });
              },
              then(res, rej) { return Promise.resolve({ data: null, error: null }).then(res, rej); }
            };
          }
        };
      },
      then(resolve, reject) {
        let rows = tables[table] || [];
        for (const f of state.filters) rows = rows.filter(f);
        const result = state.isSingle ? { data: rows[0] || null, error: null } : { data: rows, error: null };
        return Promise.resolve(result).then(resolve, reject);
      }
    };
    return builder;
  }

  return {
    ops,
    tables,
    from(table) { return makeBuilder(table); }
  };
}

test('MCP handlers support calendar upsert, ministry upsert/delete, and bulletin draft build', async () => {
  const mod = await import(pathToFileURL(path.join(__dirname, '..', 'tools', 'lkc-mcp-server.mjs')).href);
  const sb = createFakeSupabase();
  const h = mod.createLkcHandlers(sb);

  const types = await h.list_calendar_types();
  assert.equal(types.length, 2);
  assert.equal(types[1].fields.length, 3);

  const created = await h.upsert_calendar_event({
    typeIdOrName: '台語/聯合',
    date: '2026/12/13',
    fields: { '講題': '恩典夠用', '講員': '林牧師', '經文': '林後12:9' }
  });
  assert.equal(created.success, true);
  assert.equal(created.date, '2026-12-13');
  assert.equal(created.title, '恩典夠用(林牧師)');

  const minRes = await h.upsert_ministry_rows({
    pageName: '音控',
    rows: [{ date: '2026-12-13', assignments: { '音控同工': '小明' } }],
    deleteDates: ['2026-12-06']
  });
  assert.equal(minRes.upsertedCount, 1);
  assert.equal(minRes.deletedDatesCount, 1);

  const built = await h.build_bulletin_draft({ date: '2026-12-13', save: true });
  assert.equal(built.saved, true);
  assert.equal(built.draft.taiwanese.sermonTitle, '恩典夠用');
  assert.equal(built.draft.ministry.thisWeek.tw.soundControl, '小明');
  assert.equal(sb.tables.sunday_bulletins.length, 1);

  const server = mod.buildMcpServer(sb);
  assert.ok(server);
});

test('MCP handlers support praise song upsert and date binding via Supabase + GAS', async () => {
  const mod = await import(pathToFileURL(path.join(__dirname, '..', 'tools', 'lkc-mcp-server.mjs')).href);
  const sb = createFakeSupabase();
  const gasCalls = [];
  const fakeFetch = async (url, init = {}) => {
    if ((init.method || 'GET').toUpperCase() === 'POST') {
      const body = JSON.parse(init.body);
      gasCalls.push({ method: 'POST', action: body.action, token: body.token, data: body.data });
      if (body.action === 'praise_saveSong') {
        return { ok: true, json: async () => ({ ok: true, success: true, data: { song: body.data } }) };
      }
      if (body.action === 'praise_bindDate') {
        return { ok: true, json: async () => ({ ok: true, success: true, data: { binding: body.data } }) };
      }
    }
    gasCalls.push({ method: 'GET', url: String(url) });
    return {
      ok: true,
      json: async () => ({ ok: true, success: true, data: { title: '世界之光', date: '2026-12-13' } })
    };
  };

  const h = mod.createLkcHandlers(sb, { fetchImpl: fakeFetch, gasToken: 'test-token' });
  const upserted = await h.upsert_praise_song({
    title: '世界之光',
    composer: '曾祥怡 Grace Tseng',
    lyricist: '曾祥怡 Grace Tseng、游智婷 Sandy Yu',
    taiwaneseTranslator: '劉香蘭師母',
    performer: '松年團契',
    lyrics: '耶穌 世間的盼望',
    date: '2026/12/13'
  });

  assert.equal(upserted.success, true);
  assert.equal(upserted.date, '2026-12-13');
  assert.equal(sb.tables.sunday_bulletin_praise_titles.length, 1);
  assert.equal(gasCalls.length, 2);
  assert.equal(gasCalls[0].action, 'praise_saveSong');
  assert.equal(gasCalls[0].token, 'test-token');
  assert.equal(gasCalls[1].action, 'praise_bindDate');
  assert.equal(gasCalls[1].data.date, '2026-12-13');

  const loaded = await h.get_praise_by_date({ date: '2026-12-13' });
  assert.equal(loaded.date, '2026-12-13');
  assert.equal(loaded.song.title, '世界之光');
});
