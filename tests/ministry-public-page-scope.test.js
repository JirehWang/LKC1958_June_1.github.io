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
