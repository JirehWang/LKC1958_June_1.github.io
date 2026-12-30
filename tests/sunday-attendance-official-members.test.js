'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { AttendanceSupabaseService } = require('../apps/LKC_SundayserviceAttendance/attendance-supabase.js');
const {
  buildOfficialMemberRows,
  buildOfficialMembersSql
} = require('../scripts/sync_official_members_to_supabase.js');

function recentDate(daysAgo) {
  const d = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function setupMockSupabase({ churchMembers = [], officialMembers = [], groupMembers = [], records = [] }) {
  global.window = {
    _RESET_SUPABASE_FOR_TEST: true,
    _SUPABASE_CONFIG: { url: 'https://fake.supabase.co', anonKey: 'fake' },
    supabase: {
      createClient: () => ({
        from: (table) => {
          const paginate = (rows) => ({
            order: () => ({
              range: (start, end) => Promise.resolve({ data: rows.slice(start, end + 1), error: null })
            }),
            then: (resolve, reject) => Promise.resolve({ data: rows, error: null }).then(resolve, reject)
          });

          if (table === 'church_members') return { select: () => paginate(churchMembers) };
          if (table === 'official_members') return { select: () => paginate(officialMembers) };
          if (table === 'group_members') return { select: () => paginate(groupMembers) };
          if (table === 'attendance_records') {
            const chain = {
              in: () => chain,
              eq: () => chain,
              gte: () => chain,
              lte: () => Promise.resolve({ data: records, error: null }),
              then: (resolve, reject) => Promise.resolve({ data: records, error: null }).then(resolve, reject)
            };
            return { select: () => chain };
          }
          return { select: () => paginate([]) };
        }
      })
    }
  };
}

test('getAttendanceStats (single) filters details and summary counts by official_members when baseSheet is 會員名單', async () => {
  const d = recentDate(3);
  setupMockSupabase({
    churchMembers: [
      { uid: 'LK00001', name: '正式會員甲', gender: '男', group_name: '', is_excluded: false },
      { uid: 'LK00002', name: '一般會友乙', gender: '女', group_name: '', is_excluded: false }
    ],
    officialMembers: [
      { id: '1', seq: 1, name: '正式會員甲', category_code: 'CAT_1', category_name: '1. 應到會員', uid: 'LK00001', status: 'MATCHED', voting_rights: true, is_resident: true, is_active: true },
      { id: '2', seq: 2, name: '不在主檔會員丙', category_code: 'CAT_4', category_name: '4. 外出會員(籍在人不在)', uid: 'LK00540', status: 'MATCHED', voting_rights: false, is_resident: false, is_active: true },
      { id: '3', seq: 3, name: '未陪餐丁', category_code: 'CAT_5', category_name: '5. 未陪餐會員', uid: '', status: 'CHILD_ONLY', voting_rights: false, is_resident: true, is_active: true },
      { id: '4', seq: 4, name: '停用會員戊', category_code: 'CAT_1', category_name: '1. 應到會員', uid: 'LK00099', status: 'MATCHED', voting_rights: true, is_resident: true, is_active: false }
    ],
    groupMembers: [
      { id: 'g1', uid: 'LK00001', group_name: '喜樂組', role: '小羊' }
    ],
    records: [
      { service_type: '華語', date: d, present_uids: ['LK00001', 'LK00002', 'LK00540', 'LK00099'], new_friends_male: 1, new_friends_female: 2 }
    ]
  });

  const res = await AttendanceSupabaseService.getAttendanceStats({
    type: '華語',
    mode: 'single',
    date: d,
    baseSheet: '會員名單'
  });

  assert.equal(res.presentCount, 2, '只應計算啟用中正式會員 LK00001 與 LK00540');
  assert.equal(res.presentMale, 1);
  assert.equal(res.presentFemale, 0);
  assert.equal(res.newFriends, 3);
  assert.equal(res.details.length, 3, '應排除停用會員，保留無 UID 未陪餐會員');
  assert.deepEqual(
    res.details.map(x => x.name),
    ['正式會員甲', '不在主檔會員丙', '未陪餐丁']
  );
  assert.deepEqual(
    res.details.map(x => [x.categoryCode, x.categoryName]),
    [
      ['CAT_1', '1. 應到會員'],
      ['CAT_4', '4. 外出會員(籍在人不在)'],
      ['CAT_5', '5. 未陪餐會員']
    ]
  );
  assert.equal(res.details[0].inGroup, true);
  assert.equal(res.details[2].attended, false);
});

test('getAttendanceStats (range) scopes averages and gender counts to official_members', async () => {
  const d1 = recentDate(14);
  const d2 = recentDate(7);
  setupMockSupabase({
    churchMembers: [
      { uid: 'LK00001', name: '正式男', gender: '男', group_name: '', is_excluded: false },
      { uid: 'LK00002', name: '一般女', gender: '女', group_name: '', is_excluded: false }
    ],
    officialMembers: [
      { id: '1', seq: 1, name: '正式男', category_code: 'CAT_1', category_name: '1. 應到會員', uid: 'LK00001', status: 'MATCHED', voting_rights: true, is_resident: true, is_active: true },
      { id: '2', seq: 2, name: '未陪餐', category_code: 'CAT_6', category_name: '6. 未陪餐籍在人不在', uid: '', status: 'CHILD_ONLY', voting_rights: false, is_resident: false, is_active: true }
    ],
    records: [
      { service_type: '台語', date: d1, present_uids: ['LK00001', 'LK00002'], new_friends_male: 0, new_friends_female: 0 },
      { service_type: '台語', date: d2, present_uids: ['LK00001', 'LK00002'], new_friends_male: 2, new_friends_female: 0 }
    ]
  });

  const res = await AttendanceSupabaseService.getAttendanceStats({
    type: '台語',
    mode: 'range',
    start: d1,
    end: recentDate(1),
    baseSheet: '會員名單'
  });

  assert.equal(res.validDays, 2);
  assert.equal(res.presentCount, 1, '不應計入一般會友 LK00002');
  assert.equal(res.presentMale, 1);
  assert.equal(res.presentFemale, 0);
  assert.equal(res.avgCount, 2, 'avgCount=(2 正式會員人次 + 2 新朋友)/2');
  assert.equal(res.details.length, 2);
  assert.deepEqual(
    res.details.map(x => x.categoryCode),
    ['CAT_1', 'CAT_6']
  );
});

test('getOfficialMembers reads public.official_members with full schema', async () => {
  setupMockSupabase({
    officialMembers: [
      {
        id: 'uuid-1',
        seq: 1,
        official_member_code: 'CAT1-001',
        name: '余威達',
        category_code: 'CAT_1',
        category_name: '1. 應到會員',
        uid: 'LK00001',
        status: 'MATCHED',
        voting_rights: true,
        is_resident: true,
        notes: '',
        is_active: true
      }
    ]
  });

  const list = await AttendanceSupabaseService.getOfficialMembers();
  assert.deepEqual(list, [{
    rowIndex: 1,
    id: 'uuid-1',
    officialMemberCode: 'CAT1-001',
    name: '余威達',
    categoryCode: 'CAT_1',
    categoryName: '1. 應到會員',
    uid: 'LK00001',
    status: 'MATCHED',
    votingRights: true,
    isResident: true,
    notes: '',
    isActive: true
  }]);
});

test('getAttendanceTrend uses official_members when baseSheet is 會員名單', async () => {
  const now = Date.now();
  const ONE_WEEK = 7 * 24 * 60 * 60 * 1000;
  const records = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now - i * ONE_WEEK).toISOString().slice(0, 10);
    records.push({
      service_type: '華語',
      date: d,
      present_uids: i >= 3 ? ['LK00001', 'LK00002'] : ['LK00002'],
      new_friends_male: 0,
      new_friends_female: 0
    });
  }

  setupMockSupabase({
    churchMembers: [
      { uid: 'LK00001', name: '正式會員', gender: '男', group_name: '喜樂組' },
      { uid: 'LK00002', name: '非正式會友', gender: '女', group_name: '' }
    ],
    officialMembers: [
      { id: '1', seq: 1, name: '正式會員', uid: 'LK00001', is_active: true },
      { id: '2', seq: 2, name: '無UID會員', uid: '', is_active: true }
    ],
    records
  });

  const res = await AttendanceSupabaseService.getAttendanceTrend({
    type: '華語',
    start: new Date(now - 120 * 24 * 3600 * 1000).toISOString().slice(0, 10),
    end: new Date(now + 24 * 3600 * 1000).toISOString().slice(0, 10),
    recentWeeks: 3,
    baseSheet: '會員名單'
  });

  assert.equal(res.details.length, 1);
  assert.equal(res.details[0].uid, 'LK00001');
  assert.equal(res.details[0].inGroup, true);
});

test('STATS.html triggers fetchStatsData on baseSheetSource change', () => {
  const html = fs.readFileSync(
    path.join(__dirname, '..', 'apps', 'LKC_SundayserviceAttendance', 'STATS.html'),
    'utf8'
  );
  assert.match(html, /id="baseSheetSource"[^>]*onchange="fetchStatsData\(\)"/);
});

test('sync_official_members_to_supabase maps variant alias and emits idempotent SQL', () => {
  const rows = buildOfficialMemberRows({
    sourceMode: 'stats_plus_seed',
    liveMembers: [
      { name: '黃四眞', uid: 'LK00007' },
      { name: '黃四真', uid: '' },
      { name: '林約葭', uid: '' }
    ],
    seedMembers: [
      { seq: 7, name: '黃四真', category_code: 'CAT_1', category_name: '1. 應到會員', voting_rights: true, is_resident: true },
      { seq: 8, name: '林約葭', category_code: 'CAT_5', category_name: '5. 未陪餐會員', voting_rights: false, is_resident: true }
    ]
  });

  assert.equal(rows.length, 2);
  assert.equal(rows[0].name, '黃四眞');
  assert.equal(rows[0].status, 'MATCHED');
  assert.equal(rows[0].category_code, 'CAT_1');
  assert.equal(rows[1].name, '林約葭');
  assert.equal(rows[1].status, 'CHILD_ONLY');

  const sql = buildOfficialMembersSql(rows);
  assert.match(sql, /INSERT INTO public\.official_members/);
  assert.match(sql, /ON CONFLICT \(name\) DO UPDATE/);
  assert.match(sql, /UPDATE public\.church_members AS cm/);
});

test('saveOfficialMember supports insert, category update, soft-disable, and UID lock protection', async () => {
  const db = {
    official_members: [
      { id: 'om-1', seq: 1, name: '既有會員', category_code: 'CAT_1', category_name: '1. 應到會員', uid: 'LK00001', status: 'MATCHED', voting_rights: true, is_resident: true, notes: '', is_active: true }
    ],
    church_members: [
      { uid: 'LK00001', name: '既有會員', is_official_member: true, official_category: '1. 應到會員' },
      { uid: 'LK00002', name: '新加入會友', is_official_member: false, official_category: '' }
    ]
  };

  function makeTable(table) {
    return {
      select: () => {
        const filters = [];
        const chain = {
          eq: (col, val) => { filters.push([col, val]); return chain; },
          order: () => ({ range: (s, e) => Promise.resolve({ data: db[table].slice(s, e + 1), error: null }) }),
          maybeSingle: () => {
            const found = db[table].find(row => filters.every(([c, v]) => row[c] === v)) || null;
            return Promise.resolve({ data: found, error: null });
          },
          then: (resolve, reject) => {
            const found = db[table].filter(row => filters.every(([c, v]) => row[c] === v));
            return Promise.resolve({ data: found, error: null }).then(resolve, reject);
          }
        };
        return chain;
      },
      insert: (payload) => {
        const row = { id: `om-${db[table].length + 1}`, ...payload };
        db[table].push(row);
        return { select: () => ({ single: () => Promise.resolve({ data: row, error: null }) }) };
      },
      update: (payload) => {
        const filters = [];
        const chain = {
          eq: (col, val) => { filters.push([col, val]); return chain; },
          select: () => ({
            single: () => {
              const target = db[table].find(row => filters.every(([c, v]) => row[c] === v));
              Object.assign(target, payload);
              return Promise.resolve({ data: target, error: null });
            }
          }),
          then: (resolve, reject) => {
            db[table].forEach(row => {
              if (filters.every(([c, v]) => row[c] === v)) Object.assign(row, payload);
            });
            return Promise.resolve({ data: null, error: null }).then(resolve, reject);
          }
        };
        return chain;
      }
    };
  }

  global.window = {
    _RESET_SUPABASE_FOR_TEST: true,
    _SUPABASE_CONFIG: { url: 'https://fake.supabase.co', anonKey: 'fake' },
    supabase: { createClient: () => ({ from: makeTable }) }
  };

  // 1. 新增 CAT_1（自動對應既有會友編號並同步 church_members 旗標）
  const added = await AttendanceSupabaseService.saveOfficialMember({
    name: '新加入會友',
    categoryCode: 'CAT_1',
    votingRights: true,
    isResident: true,
    isActive: true
  });
  assert.equal(added.success, true);
  assert.equal(added.data.officialMemberCode, 'CAT1-002');
  assert.equal(added.data.uid, 'LK00002');
  assert.equal(added.data.status, 'MATCHED');
  assert.equal(db.church_members.find(m => m.uid === 'LK00002').is_official_member, true);
  assert.equal(db.church_members.find(m => m.uid === 'LK00002').official_category, '1. 應到會員');

  // 2. 新增 CAT_5 未陪餐（無會友編號，標記 CHILD_ONLY）
  const child = await AttendanceSupabaseService.saveOfficialMember({
    name: '未陪餐新朋友',
    categoryCode: 'CAT_5',
    votingRights: false,
    isResident: true,
    isActive: true
  });
  assert.equal(child.data.uid, '');
  assert.equal(child.data.status, 'CHILD_ONLY');

  // 3. 編輯既有會員並停用（保留原鎖定 UID，清除 church_members 旗標）
  const disabled = await AttendanceSupabaseService.saveOfficialMember({
    id: 'om-1',
    name: '既有會員',
    uid: 'LK99999',
    categoryCode: 'CAT_4',
    votingRights: false,
    isResident: false,
    isActive: false
  });
  assert.equal(disabled.data.uid, 'LK00001', '既有 UID 應受防覆寫鎖定保護');
  assert.equal(disabled.data.categoryName, '4. 外出會員(籍在人不在)');
  assert.equal(disabled.data.isActive, false);
  assert.equal(db.church_members.find(m => m.uid === 'LK00001').is_official_member, false);
  assert.equal(db.church_members.find(m => m.uid === 'LK00001').official_category, '');
});

test('lkc-write-proxy allows soft-disable writes (insert/update/upsert) but forbids delete on official_members', () => {
  const edgeSrc = fs.readFileSync(
    path.join(__dirname, '..', 'supabase', 'functions', 'lkc-write-proxy', 'index.ts'),
    'utf8'
  );
  assert.match(edgeSrc, /official_members:\s*new Set\(\['insert',\s*'update',\s*'upsert'\]\)/);
});

test('members.html exposes official member add button, status filter, quick disable toggle, and member datalist', () => {
  const html = fs.readFileSync(
    path.join(__dirname, '..', 'apps', 'LKC_SundayserviceAttendance', 'members.html'),
    'utf8'
  );
  assert.match(html, /onclick="openAddOfficialModal\(\)"/);
  assert.match(html, /id="officialActiveFilter"/);
  assert.match(html, /id="officialMemberNameSuggestions"/);
  assert.match(html, /function toggleOfficialMemberActive\(/);
  assert.doesNotMatch(html, /deleteOfficialMember/);
});

test('STATS.js builds six-category summary and exports only the currently displayed rows', () => {
  const vm = require('node:vm');
  const statsPath = path.join(__dirname, '..', 'apps', 'LKC_SundayserviceAttendance', 'STATS.js');
  const statsSrc = fs.readFileSync(statsPath, 'utf8');

  const elements = {};
  const makeEl = (id, value = '') => ({
    id,
    value,
    innerText: '',
    innerHTML: '',
    style: { display: '' },
    disabled: false,
    options: [],
    add() {},
    querySelectorAll() { return []; },
    querySelector() { return null; },
    appendChild() {},
    setAttribute() {}
  });
  [
    'statsStart', 'statsEnd', 'statsSingleDate', 'statsCategorySelect', 'statsGroupSelect',
    'baseSheetSource', 'threshold', 'statsNameSearch', 'statsNameClearBtn', 'statsTableBody',
    'tableHeaderRow', 'officialCategoryPanel', 'trendAnalysisRow', 'lblMainStat', 'valMainStat',
    'valMemberStat', 'valMemberMale', 'valMemberFemale', 'valNewFriendStat', 'valNfMale', 'valNfFemale'
  ].forEach(id => { elements[id] = makeEl(id); });
  elements.baseSheetSource.value = '會員名單';
  elements.statsStart.value = '2026-12-01';
  elements.statsEnd.value = '2026-12-27';
  elements.statsSingleDate.value = '2026-12-20';
  elements.threshold.value = '100';

  const context = {
    console,
    Date,
    Number,
    String,
    Array,
    Object,
    Math,
    Boolean,
    Set,
    Map,
    RegExp,
    parseInt,
    isNaN,
    window: {},
    document: {
      getElementById: (id) => elements[id] || null,
      querySelector: () => null,
      createElement: (tag) => makeEl(tag),
      addEventListener: () => {},
      body: { appendChild() {}, removeChild() {} }
    },
    google: {
      script: {
        run: {
          withFailureHandler() { return this; },
          withSuccessHandler() { return this; },
          getGroupConfig() {}
        }
      }
    }
  };
  vm.createContext(context);
  vm.runInContext(statsSrc, context, { filename: statsPath });

  // Range mode test with 6-category summary + filtering
  const rangeData = {
    presentCount: 2,
    newFriends: 1,
    nfMale: 1,
    nfFemale: 0,
    presentMale: 1,
    presentFemale: 1,
    avgCount: 3,
    validDays: 2,
    details: [
      { name: '應到甲', gender: '男', uid: 'LK00001', count: 2, rate: 100, inGroup: true, categoryCode: 'CAT_1', categoryName: '1. 應到會員' },
      { name: '應到乙', gender: '女', uid: 'LK00002', count: 1, rate: 50, inGroup: false, categoryCode: 'CAT_1', categoryName: '1. 應到會員' },
      { name: '外出丙', gender: '女', uid: 'LK00003', count: 0, rate: 0, inGroup: false, categoryCode: 'CAT_4', categoryName: '4. 外出會員(籍在人不在)' },
      { name: '未陪餐丁', gender: '', uid: '', count: 0, rate: 0, inGroup: false, categoryCode: 'CAT_5', categoryName: '5. 未陪餐會員' }
    ]
  };
  context.currentStatsData = rangeData;
  context.currentMode = 'range';
  context.activeTab = '華語';
  context.renderStatsTable(rangeData);

  assert.equal(context.currentCategorySummary.all.total, 4);
  assert.equal(context.currentCategorySummary.categories.length, 6);
  const cat1 = context.currentCategorySummary.categories.find(c => c.code === 'CAT_1');
  const cat5 = context.currentCategorySummary.categories.find(c => c.code === 'CAT_5');
  assert.equal(cat1.total, 2);
  assert.equal(cat1.avgPresent, 1.5);
  assert.equal(cat1.rate, 75);
  assert.equal(cat5.total, 1);
  assert.equal(cat5.withUid, 0);
  assert.match(elements.officialCategoryPanel.innerHTML, /正式會員六大類出席狀況/);
  assert.match(elements.officialCategoryPanel.innerHTML, /無編號 1/);

  // Filter by CAT_1 + threshold 60 -> only 應到乙 should remain in export
  elements.threshold.value = '60';
  context.selectOfficialCategory('CAT_1');
  const rowsFiltered = context.buildStatsExportRows();
  const headerIdx = rowsFiltered.findIndex(r => r[0] === '會員類別');
  assert.notEqual(headerIdx, -1, '會員名單匯出應包含會員類別欄位');
  const detailRows = JSON.parse(JSON.stringify(rowsFiltered.slice(headerIdx + 1)));
  assert.deepEqual(detailRows, [
    ['1. 應到會員', '應到乙', '女', '否', 1, '50%']
  ]);

  // Search filter also applies to exported list
  elements.threshold.value = '100';
  context.selectOfficialCategory('ALL');
  elements.statsNameSearch.value = '未陪餐';
  const rowsSearched = context.buildStatsExportRows();
  const searchHeaderIdx = rowsSearched.findIndex(r => r[0] === '會員類別');
  assert.deepEqual(JSON.parse(JSON.stringify(rowsSearched.slice(searchHeaderIdx + 1))), [
    ['5. 未陪餐會員', '未陪餐丁', '', '否', 0, '0%']
  ]);

  // Single mode test
  elements.statsNameSearch.value = '';
  context.currentMode = 'single';
  const singleData = {
    presentCount: 1,
    newFriends: 0,
    nfMale: 0,
    nfFemale: 0,
    presentMale: 1,
    presentFemale: 0,
    details: [
      { name: '應到甲', gender: '男', uid: 'LK00001', count: 1, attended: true, rate: 0, inGroup: true, categoryCode: 'CAT_1', categoryName: '1. 應到會員' },
      { name: '未陪餐丁', gender: '', uid: '', count: 0, attended: false, rate: 0, inGroup: false, categoryCode: 'CAT_5', categoryName: '5. 未陪餐會員' }
    ]
  };
  context.currentStatsData = singleData;
  context.renderStatsTable(singleData);
  const singleExport = context.buildStatsExportRows();
  const singleHeaderIdx = singleExport.findIndex(r => r[0] === '會員類別');
  assert.deepEqual(JSON.parse(JSON.stringify(singleExport.slice(singleHeaderIdx + 1))), [
    ['1. 應到會員', '應到甲', '男', '是', '出席', ''],
    ['5. 未陪餐會員', '未陪餐丁', '', '否', '缺席', '無編號']
  ]);

  // Switching back to 會友名單 hides category panel and omits category column in export
  elements.baseSheetSource.value = '會友名單';
  elements.threshold.value = '80';
  context.currentMode = 'range';
  context.currentStatsData = {
    presentCount: 1,
    newFriends: 0,
    nfMale: 0,
    nfFemale: 0,
    presentMale: 1,
    presentFemale: 0,
    avgCount: 1,
    validDays: 2,
    details: [
      { name: '一般甲', gender: '男', uid: 'LK00010', count: 2, rate: 100, inGroup: true },
      { name: '一般乙', gender: '女', uid: 'LK00011', count: 1, rate: 50, inGroup: false }
    ]
  };
  context.renderStatsTable(context.currentStatsData);
  assert.equal(elements.officialCategoryPanel.style.display, 'none');
  const generalExport = context.buildStatsExportRows();
  const generalHeaderIdx = generalExport.findIndex(r => r[0] === '姓名');
  assert.deepEqual(JSON.parse(JSON.stringify(generalExport.slice(generalHeaderIdx + 1))), [
    ['一般乙', '女', '否', 1, '50%']
  ]);
});
