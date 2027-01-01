const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function load(file, context) {
  context.document = { readyState: 'loading', addEventListener() {}, ...context.document };
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), context);
}

test('dashboard and individual history include roles from both years', () => {
  const result = { style: {} };
  const ctx = vm.createContext({
    window: {},
    document: { getElementById: id => id === 'memberSearchInput' ? { value: '甲' } : result }
  });
  load('apps/LKC_worship/script.js', ctx);
  vm.runInContext(`
    currentPositions = [{ positionName: 'Leader' }];
    loadedDashboardData = [
      { 日期: '2026-12-27', 主領: '甲', 牧師: '甲' },
      { 日期: '2027-01-03', Leader: '乙', 'H. Vocal': '甲' }
    ];
    queryMemberSchedule();
  `, ctx);
  assert.match(result.innerHTML, /主領/);
  assert.match(result.innerHTML, /H\. Vocal/);
  assert.doesNotMatch(result.innerHTML, /牧師/);
  assert.deepEqual([...vm.runInContext('getScheduleRoles(loadedDashboardData)', ctx)],
    ['Leader', '主領', 'H. Vocal']);
});

test('smart scheduling avoids repeating an assigned leader in either language', () => {
  for (const role of ['Leader', '主領']) {
    const ctx = vm.createContext({ window: {}, role });
    load('apps/LKC_worship/script.js', ctx);
    vm.runInContext(`
      Math.random = () => 0;
      renderPreviewTable = () => {};
      currentPositions = [{ positionName: role, personnel: '甲,乙' }];
      generatedScheduleData = [{ [role]: '甲' }, {}];
      smartGenerateSchedule();
    `, ctx);
    assert.equal(vm.runInContext('generatedScheduleData[1][role]', ctx), '乙');
  }
});

test('GAS schedule warnings and song exports support English leader keys', () => {
  const values = [
    ['年度', '季度', '日期', 'Leader'],
    ['2027', 'Q1', '2027-01-03', '甲'],
    ['2027', 'Q1', '2027-01-10', '甲']
  ];
  const ctx = vm.createContext({
    _getTz: () => 'Asia/Taipei',
    getWorshipSS: () => ({
      getSheetByName: name => name === '服事表總表' ? { getDataRange: () => ({ getValues: () => values }) } : null
    })
  });
  load('scratch_gas_sunday/WorshipSchedule.js', ctx);
  load('scratch_gas_sunday/WorshipSongs.js', ctx);
  const rows = ctx.getScheduleData('2027', 'Q1');
  assert.match(rows[1].warningMessage, /連續服事/);
  ctx.getMergedSchedule = () => rows;
  assert.equal(ctx.getSongs({ year: '2027', quarter: 'Q1' }).data[0].主領, '甲');
});
