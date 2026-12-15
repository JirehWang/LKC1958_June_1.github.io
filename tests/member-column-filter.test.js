const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const projectRoot = path.resolve(__dirname, '..');
const filterEnginePath = path.join(
  projectRoot,
  'apps',
  'LKC_SundayserviceAttendance',
  'member-table-filter.js'
);
const memberUiPath = path.join(
  projectRoot,
  'apps',
  'LKC_SundayserviceAttendance',
  'members.html'
);
const indexHtmlPath = path.join(
  projectRoot,
  'apps',
  'LKC_SundayserviceAttendance',
  'index.html'
);

const MemberTableFilter = require(filterEnginePath);
const memberUiSource = fs.readFileSync(memberUiPath, 'utf8');
const indexHtmlSource = fs.readFileSync(indexHtmlPath, 'utf8');

const sampleGeneralRows = [
  ['王小明', '男', '2026/01/15', '主日同工', false, '', '', 'LK00010', '喜樂組、敬拜組', '小羊'],
  ['陳美玲', '女', '2025/02/01', '', false, '', '', 'LK00002', '和平組', '小組長'],
  ['林大衛', '男', '2025/12/20', '代禱事項', false, '', '', 'LK00003', '', '小羊'],
  ['張恩典', '女', '2026/03/10', '', false, '', '', 'LK00011', '喜樂組', '小羊'],
  ['黃約瑟', '男', '', '暫停統計', true, '', '', 'LK00005', '', '小羊']
];

const sampleUsage = {
  LK00010: { effective: true },
  LK00002: { effective: true },
  LK00005: { effective: true }
};

test('general table filters by multi-value group, status, empty note, and keyword', () => {
  const state = MemberTableFilter.createState();
  state.filters.group = { selected: ['喜樂組'], keyword: '' };

  let result = MemberTableFilter.applyFiltersAndSort(
    sampleGeneralRows,
    state,
    'general',
    { usageByUid: sampleUsage }
  );
  assert.deepEqual(result.map(r => r[0]), ['王小明', '張恩典']);

  // Combine with gender filter
  state.filters.gender = { selected: ['女'], keyword: '' };
  result = MemberTableFilter.applyFiltersAndSort(
    sampleGeneralRows,
    state,
    'general',
    { usageByUid: sampleUsage }
  );
  assert.deepEqual(result.map(r => r[0]), ['張恩典']);

  // Filter by empty note token
  const noteState = MemberTableFilter.createState();
  noteState.filters.note = { selected: [MemberTableFilter.EMPTY_TOKEN], keyword: '' };
  result = MemberTableFilter.applyFiltersAndSort(
    sampleGeneralRows,
    noteState,
    'general',
    { usageByUid: sampleUsage }
  );
  assert.deepEqual(result.map(r => r[0]), ['陳美玲', '張恩典']);

  // Filter by status
  const statusState = MemberTableFilter.createState();
  statusState.filters.status = { selected: ['有效 / 不統計'], keyword: '' };
  result = MemberTableFilter.applyFiltersAndSort(
    sampleGeneralRows,
    statusState,
    'general',
    { usageByUid: sampleUsage }
  );
  assert.deepEqual(result.map(r => r[0]), ['黃約瑟']);

  // Keyword filter on name
  const kwState = MemberTableFilter.createState();
  kwState.filters.name = { selected: null, keyword: '大衛' };
  result = MemberTableFilter.applyFiltersAndSort(
    sampleGeneralRows,
    kwState,
    'general',
    { usageByUid: sampleUsage }
  );
  assert.deepEqual(result.map(r => r[0]), ['林大衛']);
});

test('general table sorts UID naturally and dates chronologically with empties at bottom', () => {
  const state = MemberTableFilter.createState();
  state.sort = { col: 'uid', dir: 'asc' };

  const byUidAsc = MemberTableFilter.applyFiltersAndSort(
    sampleGeneralRows,
    state,
    'general',
    { usageByUid: sampleUsage }
  );
  assert.deepEqual(
    byUidAsc.map(r => r[7]),
    ['LK00002', 'LK00003', 'LK00005', 'LK00010', 'LK00011']
  );

  state.sort = { col: 'createdAt', dir: 'desc' };
  const byDateDesc = MemberTableFilter.applyFiltersAndSort(
    sampleGeneralRows,
    state,
    'general',
    { usageByUid: sampleUsage }
  );
  assert.deepEqual(
    byDateDesc.map(r => r[0]),
    ['張恩典', '王小明', '林大衛', '陳美玲', '黃約瑟']
  );
});

test('faceted column options reflect other active filters and count ungrouped/empty properly', () => {
  const state = MemberTableFilter.createState();
  state.filters.gender = { selected: ['男'], keyword: '' };

  const groupOpts = MemberTableFilter.getColumnOptions(
    sampleGeneralRows,
    state,
    'general',
    'group',
    { usageByUid: sampleUsage }
  );
  const map = Object.fromEntries(groupOpts.map(o => [o.value, o.count]));
  assert.equal(map['喜樂組'], 1);
  assert.equal(map['敬拜組'], 1);
  assert.equal(map['未分組'], 2);
  assert.equal(map['和平組'], undefined);
});

test('official members table filters by lockStatus tokens, votingRights, and generates chips', () => {
  const officialRows = [
    { name: '甲君', categoryCode: 'CAT_1', categoryName: '1. 應到會員', uid: 'LK00010', votingRights: true, isResident: true, isActive: true },
    { name: '乙君', categoryCode: 'CAT_2', categoryName: '2. 準會員', uid: '', votingRights: true, isResident: true, isActive: true },
    { name: '丙君', categoryCode: 'CAT_5', categoryName: '5. 未陪餐會員', uid: '', votingRights: false, isResident: true, isActive: false }
  ];

  const state = MemberTableFilter.createState();
  state.filters.lockStatus = { selected: ['空白未對應'], keyword: '' };
  state.sort = { col: 'name', dir: 'asc' };

  const filtered = MemberTableFilter.applyFiltersAndSort(officialRows, state, 'official', {});
  assert.deepEqual(filtered.map(m => m.name), ['乙君']);

  const chips = MemberTableFilter.getActiveChips(state, 'official');
  assert.equal(chips.length, 2);
  assert.equal(chips[0].type, 'filter');
  assert.equal(chips[0].label, '防覆寫與鎖定狀態');
  assert.equal(chips[1].type, 'sort');
  assert.equal(chips[1].summary, '會員姓名 ↑');
});

test('members.html wires filter triggers, popover, and index.html loads member-table-filter.js', () => {
  assert.match(indexHtmlSource, /member-table-filter\.js/);
  for (const col of ['name', 'uid', 'gender', 'group', 'createdAt', 'note', 'status']) {
    assert.match(memberUiSource, new RegExp(`data-table="general" data-col="${col}"`));
  }
  for (const col of ['name', 'category', 'uid', 'lockStatus', 'votingRights', 'isResident']) {
    assert.match(memberUiSource, new RegExp(`data-table="official" data-col="${col}"`));
  }
  assert.match(memberUiSource, /id="colFilterPopover"/);
  assert.match(memberUiSource, /id="generalActiveFiltersBar"/);
  assert.match(memberUiSource, /id="officialActiveFiltersBar"/);
});

test('members.html UI integration applies column filter and updates summary & active chip bar', () => {
  const scriptContent = memberUiSource
    .split('<script')
    .find(part => part.includes('allMembersRawData'))
    .split('</script>')[0]
    .replace(/^[^>]*>/, '');

  const elements = {};
  function getEl(id) {
    if (!elements[id]) {
      elements[id] = {
        id,
        style: {},
        className: '',
        textContent: '',
        innerText: '',
        value: '',
        placeholder: '',
        innerHTML: '',
        checked: false,
        disabled: false,
        classList: {
          toggle() {}
        }
      };
    }
    return elements[id];
  }

  const context = {
    console,
    setTimeout: () => {},
    document: {
      getElementById: getEl,
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener: () => {}
    },
    window: {
      MemberTableFilter,
      addEventListener: () => {}
    },
    google: {
      script: {
        run: {
          withSuccessHandler: () => ({
            withFailureHandler: () => ({
              getMemberManagementData: () => {},
              getOfficialMembers: () => {}
            })
          })
        }
      }
    },
    alert: () => {},
    confirm: () => true
  };

  vm.createContext(context);
  vm.runInContext(scriptContent, context);

  context.isMembersLoading = false;
  context.allMembersRawData = sampleGeneralRows;
  context.memberUsageByUid = sampleUsage;
  context.currentMemberView = 'GENERAL';

  // Open gender filter popover, uncheck 男, apply
  context.openColumnFilterPopover('general', 'gender', null, null);
  context.activeColFilterPopover.draftSelected.delete('男');
  context.applyColumnFilterPopover();

  assert.equal(getEl('memberListSummary').textContent, '顯示 2 / 4 位會友');
  assert.match(getEl('memberTableBody').innerHTML, /陳美玲/);
  assert.match(getEl('memberTableBody').innerHTML, /張恩典/);
  assert.equal(getEl('memberTableBody').innerHTML.includes('王小明'), false);
  assert.equal(getEl('generalActiveFiltersBar').style.display, 'flex');
  assert.match(getEl('generalActiveFiltersBar').innerHTML, /性別：女/);

  // Clear all filters
  context.clearAllTableFilters('general');
  assert.equal(getEl('memberListSummary').textContent, '共 4 位會友');
  assert.equal(getEl('generalActiveFiltersBar').style.display, 'none');
});
