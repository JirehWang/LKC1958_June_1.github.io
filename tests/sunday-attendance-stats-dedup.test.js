const test = require('node:test');
const assert = require('node:assert/strict');

const { AttendanceSupabaseService } = require('../apps/LKC_SundayserviceAttendance/attendance-supabase.js');

const mockState = { members: [], records: [] };

global.window = {
  _SUPABASE_CONFIG: { url: 'https://fake.supabase.co', anonKey: 'fake' },
  supabase: {
    createClient: () => ({
      from: (table) => {
        if (table === 'church_members') {
          return {
            select: () => ({
              order: () => ({
                range: (start, end) => Promise.resolve({ data: mockState.members.slice(start, end + 1) })
              })
            })
          };
        }
        if (table === 'group_members') {
          return {
            select: () => ({
              order: () => ({
                range: () => Promise.resolve({ data: [] })
              })
            })
          };
        }
        if (table === 'attendance_records') {
          const chain = {
            in: () => chain,
            eq: () => chain,
            gte: () => chain,
            lte: () => Promise.resolve({ data: mockState.records }),
            then: (resolve, reject) => Promise.resolve({ data: mockState.records }).then(resolve, reject)
          };
          return {
            select: () => chain
          };
        }
        return { select: () => Promise.resolve({ data: [] }) };
      }
    })
  }
};

function getRecentDateStr(daysAgo) {
  const d = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

test('getAttendanceStats 單日合計模式針對同日跨場次重複出席應去重計算人數', async () => {
  const dateStr = getRecentDateStr(7);
  const members = [
    { uid: 'LK001', name: '王小明', gender: '男', group_name: '小組A', is_excluded: false },
    { uid: 'LK002', name: '李小華', gender: '女', group_name: '未分組', is_excluded: false }
  ];
  const records = [
    { service_type: '台語', date: dateStr, present_uids: ['LK001'], new_friends_male: 1, new_friends_female: 0 },
    { service_type: '華語', date: dateStr, present_uids: ['LK001', 'LK002'], new_friends_male: 0, new_friends_female: 2 }
  ];

  mockState.members = members;
  mockState.records = records;

  const res = await AttendanceSupabaseService.getAttendanceStats({
    mode: 'single',
    type: '禮拜合計',
    targetGroups: ['台語', '華語'],
    date: dateStr
  });

  assert.equal(res.presentCount, 2);
  assert.equal(res.presentMale, 1);
  assert.equal(res.presentFemale, 1);
  assert.equal(res.nfMale, 1);
  assert.equal(res.nfFemale, 2);
  assert.equal(res.newFriends, 3);
  assert.equal(res.details.find(d => d.uid === 'LK001').count, 1);
  assert.equal(res.details.find(d => d.uid === 'LK002').count, 1);
});

test('getAttendanceStats 區間合計模式針對同日跨場次重複出席應去重計算平均人數與男女數', async () => {
  const d1 = getRecentDateStr(14);
  const d2 = getRecentDateStr(7);
  const members = [
    { uid: 'LK001', name: '王小明', gender: '男', group_name: '小組A', is_excluded: false },
    { uid: 'LK002', name: '李小華', gender: '女', group_name: '小組A', is_excluded: false }
  ];
  // d1: LK001 參加兩場 (去重後 1 男); d2: LK001 參加兩場 + LK002 參加一場 (去重後 1 男 1 女)
  // 合計去重後共 3 人次 / 2 天 -> presentCount=2, presentMale=1, presentFemale=1
  const records = [
    { service_type: '台語', date: d1, present_uids: ['LK001'], new_friends_male: 0, new_friends_female: 0 },
    { service_type: '華語', date: d1, present_uids: ['LK001'], new_friends_male: 0, new_friends_female: 0 },
    { service_type: '台語', date: d2, present_uids: ['LK001'], new_friends_male: 0, new_friends_female: 0 },
    { service_type: '華語', date: d2, present_uids: ['LK001', 'LK002'], new_friends_male: 0, new_friends_female: 0 }
  ];

  mockState.members = members;
  mockState.records = records;

  const res = await AttendanceSupabaseService.getAttendanceStats({
    mode: 'range',
    type: '禮拜合計',
    targetGroups: ['台語', '華語'],
    start: d1,
    end: getRecentDateStr(6)
  });

  assert.equal(res.validDays, 2);
  assert.equal(res.presentCount, 2);
  assert.equal(res.avgCount, 2);
  assert.equal(res.presentMale, 1);
  assert.equal(res.presentFemale, 1);
  assert.equal(res.details.find(d => d.uid === 'LK001').count, 2);
  assert.equal(res.details.find(d => d.uid === 'LK002').count, 1);
});
