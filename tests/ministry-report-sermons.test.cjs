const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('apps/LKC_MinistrySchedule/script.js', 'utf8');
const start = source.indexOf('async function _ms_applySermonsToReport(');
const end = source.indexOf('\nfunction _ms_objectsToMatrix(', start);
assert.ok(start >= 0 && end > start);

function setup(api) {
  const warnings = [];
  const context = { window: { churchAPI: api }, console, getNotifier: () => ({ warning: message => warnings.push(message) }),
    _ms_parseLocalDate: value => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; } };
  vm.createContext(context);
  vm.runInContext(source.slice(start, end), context);
  return { apply: context._ms_applySermonsToReport, warnings };
}

test('總表依前一主日與講道類別顯示主題和經文', async () => {
  let request;
  const { apply } = setup(async (action, params) => {
    request = { action, ...params };
    return { success: true, data: [
      { date: '2027-01-03', typeName: '台語', values: [{ fieldName: '講題', value: '台語信息' }] },
      { date: '2027-01-03', typeName: '華語', values: [{ fieldName: '講題', value: '新的盼望' }, { fieldName: '經文', value: '約翰福音 1:1' }] }
    ] };
  });
  const rows = [{ 日期: '2027-01-08', 套用講道: '華語/聯合', 主題: '主日信息・讀經分享', 經文: '' },
    { 日期: '2027-01-10', 套用講道: 'N', 主題: '讀書會' },
    { 日期: '2027-01-15', 套用講道: '華語/聯合', 主題: '原主題', 經文: '原經文' }];
  await apply(rows);
  assert.equal(request.action, 'cal_getEvents');
  assert.equal(request.startDate, '2027-01-03');
  assert.equal(request.endDate, '2027-01-10');
  assert.equal(rows[0].主題, '新的盼望');
  assert.equal(rows[0].經文, '約翰福音 1:1');
  assert.equal(rows[1].主題, '讀書會');
  assert.equal(rows[2].主題, '主日講道信息');
  assert.equal(rows[2].經文, '');
});

test('講道查詢失敗時顯示預設主題並提示', async () => {
  const { apply, warnings } = setup(async () => { throw new Error('offline'); });
  const rows = [{ 日期: '2027-01-08', 套用講道: 'Y', 主題: '原主題' }];
  await apply(rows);
  assert.equal(rows[0].主題, '主日講道信息');
  assert.equal(warnings.length, 1);
});
