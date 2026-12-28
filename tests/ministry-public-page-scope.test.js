const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const repoRoot = path.join(__dirname, '..');
const ministrySupabasePath = path.join(repoRoot, 'apps', 'LKC_MinistrySchedule', 'ministry-supabase.js');
const ministryScriptPath = path.join(repoRoot, 'apps', 'LKC_MinistrySchedule', 'script.js');
const bulletinApiPath = path.join(repoRoot, 'apps', 'LKC_SundayBulletin', 'js', 'api.js');

const ministrySupabaseSrc = fs.readFileSync(ministrySupabasePath, 'utf8');
const ministryScriptSrc = fs.readFileSync(ministryScriptPath, 'utf8');
const bulletinApiSrc = fs.readFileSync(bulletinApiPath, 'utf8');

function loadMinistryService(mockSupabase) {
  const windowObj = {
    _supabase: mockSupabase,
    addEventListener() {}
  };
  const context = {
    window: windowObj,
    console: { warn() {}, error() {}, log() {} },
    Date,
    Set,
    Map,
    Array,
    Object,
    String,
    Promise,
    setTimeout() {}
  };
  vm.createContext(context);
  vm.runInContext(ministrySupabaseSrc, context, { filename: ministrySupabasePath });
  return windowObj.MinistrySupabaseService;
}

function createQueryChain(result, onSelect) {
  const chain = {
    select(cols) {
      if (onSelect) onSelect(cols);
      return chain;
    },
    eq() { return chain; },
    in() { return chain; },
    or() { return chain; },
    order() { return chain; },
    range() { return Promise.resolve(result); },
    maybeSingle() { return Promise.resolve(result); },
    then(resolve, reject) { return Promise.resolve(result).then(resolve, reject); },
    catch(reject) { return Promise.resolve(result).catch(reject); }
  };
  return chain;
}

test('getAggregatedReport selects only public ministry_pages columns and classifies gathering rows', async () => {
  const selects = [];
  const mockSupabase = {
    from(table) {
      if (table === 'ministry_pages') {
        return createQueryChain({
          data: [
            { page_name: '葡萄樹A組', template_type: 'gathering', status: '顯示' },
            { page_name: '音控組', template_type: 'ministry', status: '顯示' }
          ],
          error: null
        }, cols => selects.push({ table, cols }));
      }
      if (table === 'ministry_fields') {
        return createQueryChain({
          data: [{ field_name: '破冰', sort_order: 1 }],
          error: null
        }, cols => selects.push({ table, cols }));
      }
      if (table === 'ministry_schedules') {
        return createQueryChain({
          data: [
            { page_name: '葡萄樹A組', date: '2026-12-27', assignments: { 破冰: '小明' } },
            { page_name: '音控組', date: '2026-12-27', assignments: { 音控: '阿華' } }
          ],
          error: null
        }, cols => selects.push({ table, cols }));
      }
      if (table === 'v_group_meeting_schedules') {
        return createQueryChain({
          data: null,
          error: { code: 'PGRST205', message: "Could not find the table 'public.v_group_meeting_schedules' in the schema cache" }
        });
      }
      return createQueryChain({ data: [], error: null });
    }
  };

  const service = loadMinistryService(mockSupabase);
  const res = await service.getAggregatedReport({ type: 'smallGroup' });

  const pageSelects = selects.filter(s => s.table === 'ministry_pages');
  assert.equal(pageSelects.length, 1);
  assert.equal(pageSelects[0].cols, 'page_name,template_type,status');
  assert.equal(res.status, 'success');
  assert.equal(res.data.length, 2);
  assert.equal(res.data[1][0], '葡萄樹A組');
  assert.equal(res.data[1][1], '聚會型模板');
});

test('getAggregatedReport throws and does not cache empty data when ministry_pages fails', async () => {
  let pageAttempts = 0;
  const mockSupabase = {
    from(table) {
      if (table === 'ministry_pages') {
        pageAttempts++;
        if (pageAttempts === 1) {
          return createQueryChain({
            data: null,
            error: { code: '42501', message: 'permission denied for table ministry_pages' }
          });
        }
        return createQueryChain({
          data: [{ page_name: '葡萄樹A組', template_type: 'gathering', status: '顯示' }],
          error: null
        });
      }
      if (table === 'ministry_fields') {
        return createQueryChain({ data: [], error: null });
      }
      if (table === 'ministry_schedules') {
        return createQueryChain({
          data: [{ page_name: '葡萄樹A組', date: '2026-12-27', assignments: {} }],
          error: null
        });
      }
      if (table === 'v_group_meeting_schedules') {
        return createQueryChain({
          data: null,
          error: { code: 'PGRST205', message: "Could not find the table 'public.v_group_meeting_schedules' in the schema cache" }
        });
      }
      return createQueryChain({ data: [], error: null });
    }
  };

  const service = loadMinistryService(mockSupabase);
  await assert.rejects(
    () => service.getAggregatedReport({ type: 'smallGroup' }),
    err => err && err.code === '42501' && /permission denied/.test(err.message)
  );

  const retryRes = await service.getAggregatedReport({ type: 'smallGroup' });
  assert.equal(pageAttempts, 2, 'failed query must not poison the 30s page cache');
  assert.equal(retryRes.data.length, 2);
});

test('getAggregatedReport throws and does not cache empty data when ministry_fields fails', async () => {
  let fieldAttempts = 0;
  const mockSupabase = {
    from(table) {
      if (table === 'ministry_pages') {
        return createQueryChain({
          data: [{ page_name: '葡萄樹A組', template_type: 'gathering', status: '顯示' }],
          error: null
        });
      }
      if (table === 'ministry_fields') {
        fieldAttempts++;
        return createQueryChain({
          data: null,
          error: { code: '500', message: 'fields temporarily unavailable' }
        });
      }
      return createQueryChain({ data: [], error: null });
    }
  };

  const service = loadMinistryService(mockSupabase);
  await assert.rejects(
    () => service.getAggregatedReport({ type: 'smallGroup' }),
    err => err && err.code === '500' && /fields temporarily unavailable/.test(err.message)
  );
  await assert.rejects(
    () => service.getAggregatedReport({ type: 'smallGroup' }),
    err => err && err.code === '500' && /fields temporarily unavailable/.test(err.message)
  );
  assert.equal(fieldAttempts, 2);
});

test('getPageConfig excludes page_id, prompt, and custom_members from public ministry_pages select', async () => {
  let pageCols = '';
  const mockSupabase = {
    from(table) {
      if (table === 'ministry_pages') {
        return createQueryChain({
          data: [{
            uuid: 'u-1',
            page_name: '葡萄樹A組',
            template_type: 'gathering',
            status: '顯示',
            schedule_target: ''
          }],
          error: null
        }, cols => { pageCols = cols; });
      }
      return createQueryChain({ data: [], error: null });
    }
  };

  const service = loadMinistryService(mockSupabase);
  const res = await service.getPageConfig({ id: 'u-1' });

  assert.equal(res.status, 'success');
  assert.equal(pageCols, 'uuid,page_name,template_type,status,schedule_target,created_at,updated_at');
  assert.doesNotMatch(pageCols, /\b(page_id|prompt|custom_members|\*)\b/);
});

test('showAggregatedReport reports fetch errors instead of showing empty data warning', async () => {
  const fetchStart = ministryScriptSrc.indexOf('let _ms_aggCache =');
  const fetchEnd = ministryScriptSrc.indexOf('\n/**', fetchStart);
  const showStart = ministryScriptSrc.indexOf('async function showAggregatedReport(type)');
  const showEnd = ministryScriptSrc.indexOf('\n\n// ============================================================\n//  📥', showStart);
  const snippet = ministryScriptSrc.slice(fetchStart, fetchEnd) + '\n' + ministryScriptSrc.slice(showStart, showEnd);

  const warnings = [];
  const handledErrors = [];
  let fetchCalls = 0;

  const context = {
    window: {},
    console: { warn() {} },
    Date,
    Promise,
    getUIState: () => ({ isLocked: () => false, lock() {}, unlock() {} }),
    getNotifier: () => ({
      showLoading() {},
      hideLoading() {},
      warning: msg => warnings.push(msg)
    }),
    handleAPIError: err => handledErrors.push(err),
    fetchAPI: async (_action, payload) => {
      fetchCalls++;
      if (payload.type === 'smallGroup') {
        throw new Error('42501 permission denied');
      }
      return [['分頁名稱', '模板類型', '日期']];
    }
  };

  vm.createContext(context);
  vm.runInContext(snippet, context, { filename: ministryScriptPath });

  await context.showAggregatedReport('smallGroup');
  assert.equal(warnings.length, 0, 'must not show empty-data warning when query failed');
  assert.equal(handledErrors.length, 1);
  assert.match(handledErrors[0].message, /42501/);

  await context.showAggregatedReport('smallGroup');
  assert.equal(fetchCalls, 4, 'failed aggregated fetch must not be cached');
});

test('SundayBulletin fetchServiceSchedule checks ministry_pages errors before filtering rows', () => {
  assert.match(
    bulletinApiSrc,
    /\[\{\s*data:\s*pages,\s*error:\s*pagesErr\s*\},\s*\{\s*data:\s*schedules,\s*error:\s*schedErr\s*\}\]/
  );
  assert.match(bulletinApiSrc, /if\s*\(pagesErr\)\s*\{\s*throw\s+pagesErr;/);
});

test('getAggregatedReport keeps gathering and ministry headers strictly separated', async () => {
  const pages = [
    { page_name: '芥菜種B組', template_type: 'gathering', status: '顯示' },
    { page_name: '松年團契', template_type: 'gathering', status: '顯示' },
    { page_name: '音控投影服事表', template_type: 'ministry', status: '顯示' }
  ];
  const fields = [
    { page_name: '芥菜種B組', field_name: '破冰', sort_order: 1 },
    { page_name: '芥菜種B組', field_name: '聚會時間', sort_order: 2 },
    { page_name: '松年團契', field_name: '破冰/司會', sort_order: 1 },
    { page_name: '音控投影服事表', field_name: '聚會名稱', sort_order: 1 },
    { page_name: '音控投影服事表', field_name: '音控同工', sort_order: 2 },
    { page_name: '音控投影服事表', field_name: '投影同工', sort_order: 3 },
    { page_name: '台語司琴班表', field_name: '司琴', sort_order: 1 }
  ];
  const schedules = [
    { page_name: '芥菜種B組', date: '2026-10-16', assignments: { 破冰: '王以勒', 聚會時間: '19:30' } },
    { page_name: '松年團契', date: '2026-10-17', assignments: { '破冰/司會': '張長老' } },
    { page_name: '音控投影服事表', date: '2026-10-18', assignments: { 聚會名稱: '主日', 音控同工: '阿華', 投影同工: '小美' } },
    { page_name: '台語司琴班表', date: '2026-10-18', assignments: { 司琴: '陳姊妹' } }
  ];

  const mockSupabase = {
    from(table) {
      if (table === 'ministry_pages') return createQueryChain({ data: pages, error: null });
      if (table === 'ministry_fields') return createQueryChain({ data: fields, error: null });
      if (table === 'ministry_schedules') return createQueryChain({ data: schedules, error: null });
      if (table === 'v_group_meeting_schedules') {
        return createQueryChain({
          data: null,
          error: { code: 'PGRST205', message: "Could not find the table 'public.v_group_meeting_schedules' in the schema cache" }
        });
      }
      return createQueryChain({ data: [], error: null });
    }
  };

  const service = loadMinistryService(mockSupabase);

  const sm = await service.getAggregatedReport({ type: 'smallGroup' });
  assert.deepEqual(Array.from(sm.data[0]), ['分頁名稱', '模板類型', '日期', '破冰', '敬拜', '話語分享', '主題', '經文', '地點', '套用講道', '聚會時間', '破冰/司會']);
  assert.equal(sm.data.length, 3);
  for (const col of ['聚會名稱', '音控同工', '投影同工', '司琴']) {
    assert.equal(sm.data[0].includes(col), false, `smallGroup must not include ministry column ${col}`);
  }

  const oth = await service.getAggregatedReport({ type: 'others' });
  assert.deepEqual(Array.from(oth.data[0]), ['分頁名稱', '模板類型', '日期', '聚會名稱', '音控同工', '投影同工', '司琴']);
  assert.equal(oth.data.length, 3);
  for (const col of ['破冰', '敬拜', '話語分享', '主題', '經文', '地點', '套用講道', '聚會時間', '破冰/司會']) {
    assert.equal(oth.data[0].includes(col), false, `others must not include gathering column ${col}`);
  }
});

test('getAggregatedReport reads resolved smallGroup rows directly from v_group_meeting_schedules when available', async () => {
  let rawScheduleQueries = 0;
  const mockSupabase = {
    from(table) {
      if (table === 'ministry_pages') return createQueryChain({ data: [], error: null });
      if (table === 'ministry_fields') return createQueryChain({ data: [], error: null });
      if (table === 'ministry_schedules') {
        rawScheduleQueries++;
        return createQueryChain({ data: [], error: null });
      }
      if (table === 'v_group_meeting_schedules') {
        return createQueryChain({
          data: [
            {
              page_name: '芥菜種A組',
              template_type: 'gathering',
              page_status: '顯示',
              date: '2027-01-08',
              topic: '住在祢院宇的一日',
              scripture: '詩篇 84:10-12',
              resolved_assignments: { '破冰': '王以勒', '地點': 'Ann & Ben家', '套用講道': '華語/聯合', '主題': '住在祢院宇的一日', '經文': '詩篇 84:10-12' }
            },
            {
              page_name: '隱藏小組',
              template_type: 'gathering',
              page_status: '隱藏',
              date: '2027-01-08',
              topic: '不應顯示',
              scripture: '',
              resolved_assignments: {}
            }
          ],
          error: null
        });
      }
      return createQueryChain({ data: [], error: null });
    }
  };

  const service = loadMinistryService(mockSupabase);
  const res = await service.getAggregatedReport({ type: 'smallGroup' });
  assert.equal(rawScheduleQueries, 0);
  assert.equal(res.resolvedByView, true);
  assert.equal(res.data.__resolvedByView, true);
  assert.equal(res.data.length, 2);
  const headers = Array.from(res.data[0]);
  const topicIdx = headers.indexOf('主題');
  const scriptureIdx = headers.indexOf('經文');
  assert.equal(res.data[1][0], '芥菜種A組');
  assert.equal(res.data[1][topicIdx], '住在祢院宇的一日');
  assert.equal(res.data[1][scriptureIdx], '詩篇 84:10-12');
});

test('showAggregatedReport smallGroup drops empty fellowship-only columns after excluding fellowships', async () => {
  const matrixToObjStart = ministryScriptSrc.indexOf('function _ms_matrixToObjects(');
  const matrixToObjEnd = ministryScriptSrc.indexOf('function _ms_filterMatrix(', matrixToObjStart);
  const parseDateStart = ministryScriptSrc.indexOf('function _ms_parseLocalDate(');
  const parseDateEnd = ministryScriptSrc.indexOf('function _ms_formatLocalDate(', parseDateStart);
  const showStart = ministryScriptSrc.indexOf('async function showAggregatedReport(type)');
  const showEnd = ministryScriptSrc.indexOf('\n\n// ============================================================\n//  📥', showStart);
  const snippet = [
    ministryScriptSrc.slice(matrixToObjStart, matrixToObjEnd),
    ministryScriptSrc.slice(parseDateStart, parseDateEnd),
    ministryScriptSrc.slice(showStart, showEnd)
  ].join('\n');

  let renderedMatrix = null;
  const context = {
    window: {},
    console: { warn() {} },
    Date,
    Set,
    Promise,
    document: { getElementById: () => ({}) },
    bootstrap: { Modal: class { show() {} } },
    getUIState: () => ({ isLocked: () => false, lock() {}, unlock() {} }),
    getNotifier: () => ({ showLoading() {}, hideLoading() {}, warning() {} }),
    handleAPIError: err => { throw err; },
    _ms_fetchBothAggregated: async () => ({
      sm: [
        ['分頁名稱', '模板類型', '日期', '破冰', '敬拜', '話語分享', '主題', '經文', '地點', '套用講道', '聚會時間', '破冰/司會'],
        ['芥菜種B組', '聚會型模板', '2026-10-16', '王以勒', '林家羽', '楊筱雯', 'B2：真相大白', '', 'Ann & Ben 家', '', '', ''],
        ['松年團契', '聚會型模板', '2026-10-17', '', '', '', '團契聚會', '', '教會', '', '', '張長老']
      ],
      oth: [['分頁名稱', '模板類型', '日期']],
      smError: null,
      othError: null
    }),
    _ms_renderFilterableTable: ({ fullMatrix }) => { renderedMatrix = fullMatrix; }
  };

  vm.createContext(context);
  vm.runInContext(snippet, context, { filename: ministryScriptPath });

  await context.showAggregatedReport('smallGroup');
  assert.deepEqual(renderedMatrix[0], ['分頁名稱', '日期', '破冰', '敬拜', '話語分享', '主題', '經文', '地點']);
  assert.equal(renderedMatrix.length, 2);
  assert.equal(renderedMatrix[1][0], '芥菜種B組');
});

test('saveSheetData normalizes slash dates and never lets blank duplicate rows overwrite filled rows', async () => {
  let upserted = null;
  let deletedDates = [];
  const mockSupabase = {
    from(table) {
      assert.equal(table, 'ministry_schedules');
      return {
        select() { return this; },
        eq() { return Promise.resolve({ data: [{ date: '2027-01-03' }, { date: '2027-02-07' }], error: null }); },
        delete() {
          return {
            eq() { return this; },
            in(_col, vals) {
              deletedDates = vals;
              return Promise.resolve({ error: null });
            }
          };
        },
        upsert(rows) {
          upserted = rows;
          return Promise.resolve({ error: null });
        }
      };
    }
  };

  const service = loadMinistryService(mockSupabase);
  const res = await service.saveSheetData({
    groupName: '範例班表',
    matrix: [
      ['日期', '司琴'],
      ['2027/1/3', '測試甲'],
      ['2027-01-03', ''],
      ['2027/02/07', '測試乙'],
      ['2027/02/07', '']
    ]
  });

  assert.equal(res.status, 'success');
  assert.deepEqual(deletedDates, [], 'slash-formatted dates must match existing ISO dates without deleting them');
  assert.equal(upserted.length, 2);
  assert.equal(upserted.find(r => r.date === '2027-01-03').assignments['司琴'], '測試甲');
  assert.equal(upserted.find(r => r.date === '2027-02-07').assignments['司琴'], '測試乙');
});
