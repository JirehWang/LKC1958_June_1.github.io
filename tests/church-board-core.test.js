const assert = require('node:assert/strict');
const test = require('node:test');
const core = require('../apps/LKC_ChurchBoard/board-core.js');
const meetingTimes = require('../apps/LKC_MinistrySchedule/group-meeting-times.js');

test('getWeekBounds uses Monday start through Sunday end (including Sunday itself and year rollover)', () => {
  const sun = core.getWeekBounds('2026-12-27');
  assert.equal(sun.start, '2026-12-21');
  assert.equal(sun.end, '2026-12-27');
  assert.equal(sun.days.length, 7);

  const mon = core.getWeekBounds('2026-12-28');
  assert.equal(mon.start, '2026-12-28');
  assert.equal(mon.end, '2027-01-03');
  assert.equal(mon.label, '2026/12/28（一） — 2027/01/03（日）');

  const next = core.shiftWeek('2026-12-28', 1);
  assert.equal(next.start, '2027-01-04');
  assert.equal(next.end, '2027-01-10');
});

test('buildMinistrySections includes only active ministry pages and enabled fields', () => {
  const pages = [
    { page_name: '台語司琴班表', template_type: 'ministry', status: '顯示' },
    { page_name: '華語招待', template_type: 'ministry', status: '顯示' },
    { page_name: '提摩太小組', template_type: 'gathering', status: '顯示' },
    { page_name: '停用事工', template_type: 'ministry', status: '停用' }
  ];
  const fields = [
    { page_name: '台語司琴班表', field_name: '聚會名稱', enabled: false, sort_order: 1 },
    { page_name: '台語司琴班表', field_name: '司琴', enabled: true, sort_order: 2 },
    { page_name: '華語招待', field_name: '小組', enabled: true, sort_order: 1 }
  ];
  const schedules = [
    { page_name: '台語司琴班表', date: '2027-01-03', assignments: { '聚會名稱': '主日', '司琴': '鄭逸華' } },
    { page_name: '台語司琴班表', date: '2027-01-10', assignments: { '司琴': '潘書妤' } }
  ];

  const summary = core.buildMinistrySections(pages, fields, schedules, '2026-12-28', '2027-01-03');
  assert.equal(summary.total, 2);
  assert.equal(summary.scheduledCount, 1);

  const piano = summary.items.find(i => i.pageName === '台語司琴班表');
  assert.equal(piano.hasSchedule, true);
  assert.deepEqual(piano.rows[0].entries, [{ role: '司琴', value: '鄭逸華' }]);
});

test('buildWorshipCards handles closed status and both Chinese and English position keys', () => {
  const cards = core.buildWorshipCards([
    {
      date: '2027-01-03',
      meeting_name: '',
      meeting_category: '華語',
      preacher: '卓志傑牧師',
      topic: '住在祢院宇的一日',
      positions_assignment: { Leader: '王以勒', 'E. Piano': '徐聆', Drum: '邱亞拿' }
    },
    {
      date: '2027-02-21',
      meeting_name: '和會禮拜',
      meeting_category: '華語',
      positions_assignment: { '狀態': '停開', Leader: '' }
    }
  ], '2027-01-01', '2027-02-28');

  assert.equal(cards.length, 2);
  assert.equal(cards[0].isClosed, false);
  assert.deepEqual(cards[0].positions.map(p => p.role), ['Leader', 'E. Piano', 'Drum']);
  assert.equal(cards[1].isClosed, true);
});

test('buildGroupStatuses distinguishes meeting vs no meeting, resolves sermons, tracks attendance, and skips hidden groups', () => {
  const groups = [
    { name: '提摩太小組', status: '顯示' },
    { name: '學青小組', status: '顯示' },
    { name: '芥菜種C組', status: '隱藏' }
  ];
  const pages = [
    { page_name: '提摩太小組', template_type: 'gathering', status: '顯示' },
    { page_name: '學青小組', template_type: 'gathering', status: '顯示' }
  ];
  const schedules = [
    { page_name: '提摩太小組', date: '2027-01-02', assignments: { '套用講道': '華語', '地點': '209', '聚會時間': '', '破冰': '阿金' } }
  ];
  const attendance = [{ group_name: '提摩太小組', date: '2027-01-02' }];
  const calEvents = [
    { isSermon: true, typeName: '華語', title: '道', detailMap: { '講題': '住在祢院宇的一日', '經文': '詩篇 84:10-12' } }
  ];

  const summary = core.buildGroupStatuses(groups, pages, schedules, attendance, calEvents, meetingTimes, '2026-12-28', '2027-01-03');
  assert.equal(summary.total, 2);
  assert.equal(summary.activeCount, 1);
  assert.equal(summary.attendedCount, 1);

  const timothy = summary.items.find(i => i.groupName === '提摩太小組');
  assert.equal(timothy.hasMeeting, true);
  assert.equal(timothy.hasAttendance, true);
  assert.equal(timothy.meetings[0].topic, '住在祢院宇的一日');
  assert.equal(timothy.meetings[0].timeText, '晚上 7:30-9:30');
  assert.deepEqual(timothy.meetings[0].duties, [{ role: '破冰', value: '阿金' }]);

  const youth = summary.items.find(i => i.groupName === '學青小組');
  assert.equal(youth.hasMeeting, false);
  assert.equal(youth.fixedTimeHint, '星期六 晚上 7:30-9:00');
});

test('escapeHtml neutralizes HTML special characters', () => {
  assert.equal(core.escapeHtml('<script>"x"&\'y\'</script>'), '&lt;script&gt;&quot;x&quot;&amp;&#39;y&#39;&lt;/script&gt;');
});

test('getWeekSundayTitle extracts meeting name events cleanly and defaults to 一般主日', () => {
  assert.deepEqual(
    { isSpecial: core.getWeekSundayTitle([], '2027-01-03').isSpecial, text: core.getWeekSundayTitle([], '2027-01-03').text },
    { isSpecial: false, text: '一般主日' }
  );

  const single = core.getWeekSundayTitle([
    { date: '2027-02-07', typeName: '聚會名稱', typeFullName: '聚會名稱', title: '聯合暨新春禮拜' },
    { date: '2027-02-07', typeName: '長執會', typeFullName: '會議 · 長執會', title: '長執會' }
  ], '2027-02-07');
  assert.equal(single.isSpecial, true);
  assert.equal(single.text, '聯合暨新春禮拜');

  const multiDay = core.getWeekSundayTitle([
    { date: '2027-12-25', typeName: '聚會名稱', typeFullName: '聚會名稱', title: '聖誕聯合讚美禮拜' },
    { date: '2027-12-26', typeName: '聚會名稱', typeFullName: '聚會名稱', title: '同工就任/敬老' }
  ], '2027-12-26');
  assert.equal(multiDay.isSpecial, true);
  assert.equal(multiDay.text, '12/25（六） 聖誕聯合讚美禮拜 ／ 12/26（日） 同工就任/敬老');
});

test('splitCalendarBySermon separates sermons first and buildPlainTextDigest orders sections correctly', () => {
  const events = [
    { date: '2027-01-03', isSermon: false, typeName: '長執會', typeFullName: '會議 · 長執會', title: '長執會', detailMap: {} },
    { date: '2027-01-03', isSermon: true, typeName: '台語', typeFullName: '講道資訊 · 台語', title: '住在祢院宇的一日', detailMap: { '講員': '卓志傑牧師', '經文': '詩篇 84:10-12' } }
  ];
  const { sermons, others } = core.splitCalendarBySermon(events);
  assert.equal(sermons.length, 1);
  assert.equal(others.length, 1);

  const digest = core.buildPlainTextDigest(core.getWeekBounds('2027-01-03'), {
    calendar: events,
    ministry: { items: [] },
    worship: [],
    groups: { total: 0, activeCount: 0, items: [] }
  });
  assert.ok(digest.indexOf('【一、講道資訊】') < digest.indexOf('【二、行事曆事項】'));
  assert.ok(digest.indexOf('【二、行事曆事項】') < digest.indexOf('【三、主日事工排班】'));
  assert.ok(digest.indexOf('【三、主日事工排班】') < digest.indexOf('【四、敬拜團服事】'));
  assert.ok(digest.indexOf('【四、敬拜團服事】') < digest.indexOf('【五、小組聚會狀況'));
});

test('getMonthBounds, shiftMonth, shiftDay, and buildMonthGrid align Monday through Sunday with dots and highlights', () => {
  const jan2027 = core.getMonthBounds(2027, 1);
  assert.equal(jan2027.firstDay, '2027-01-01');
  assert.equal(jan2027.lastDay, '2027-01-31');
  assert.equal(jan2027.gridStart, '2026-12-28'); // Monday
  assert.equal(jan2027.gridEnd, '2027-01-31');   // Sunday
  assert.equal(jan2027.label, '2027 年 1 月');

  const dec2026 = core.shiftMonth(2027, 1, -1);
  assert.equal(dec2026.year, 2026);
  assert.equal(dec2026.month, 12);

  assert.equal(core.shiftDay('2026-12-31', 1), '2027-01-01');
  assert.equal(core.shiftDay('2027-01-01', -1), '2026-12-31');

  const indicators = core.buildDayIndicatorsMap(
    [
      { date: '2027-01-03', isSermon: true, typeName: '台語', typeFullName: '講道資訊 · 台語' },
      { date: '2027-01-07', isSermon: false, typeName: '晚間禱告會', typeFullName: '晚間禱告會' }
    ],
    [
      { page_name: '台語司琴班表', date: '2027-01-03', assignments: { '司琴': '鄭逸華' } },
      { page_name: '提摩太小組', date: '2027-01-02', assignments: { '破冰': '阿金' } },
      { page_name: '司會班表', date: '2027-01-10', assignments: { '聚會名稱': '主日', '台語司會': '' } }
    ],
    [{ date: '2027-01-03' }],
    ['提摩太小組'],
    [{ date: '2027-01-02' }]
  );

  const grid = core.buildMonthGrid(2027, 1, '2027-01-03', core.getWeekBounds('2027-01-03'), indicators, '2026-12-28');
  assert.equal(grid.cells.length, 35);
  assert.equal(grid.cells[0].ymd, '2026-12-28');
  assert.equal(grid.cells[0].inMonth, false);
  assert.equal(grid.cells[0].isToday, true);
  assert.equal(grid.cells[0].isInActiveWeek, true);

  const sun = grid.cells.find(c => c.ymd === '2027-01-03');
  assert.equal(sun.isSelected, true);
  assert.equal(sun.isInActiveWeek, true);
  assert.deepEqual(sun.dots, ['sermon', 'service']);

  const thu = grid.cells.find(c => c.ymd === '2027-01-07');
  assert.deepEqual(thu.dots, ['calendar']);

  const sat = grid.cells.find(c => c.ymd === '2027-01-02');
  assert.deepEqual(sat.dots, ['group']);

  const emptyJan10 = grid.cells.find(c => c.ymd === '2027-01-10');
  assert.deepEqual(emptyJan10.dots, []);
});

test('buildPlainTextDigest supports day mode using weekCalendar for 當週主日 banner', () => {
  const weekBounds = core.getWeekBounds('2027-02-07');
  const digest = core.buildPlainTextDigest(weekBounds, {
    calendar: [],
    ministry: { items: [] },
    worship: [],
    groups: { total: 1, activeCount: 0, items: [{ groupName: '提摩太小組', hasMeeting: false, meetings: [] }] }
  }, {
    mode: 'day',
    selectedDate: '2027-02-06',
    weekCalendar: [{ date: '2027-02-07', isSermon: false, typeName: '聚會名稱', typeFullName: '聚會名稱', title: '聯合暨新春禮拜' }]
  });
  assert.ok(digest.includes('林口教會 當日佈告欄'));
  assert.ok(digest.includes('2027/02/06（六）'));
  assert.ok(digest.includes('當週主日：聯合暨新春禮拜'));
  assert.ok(digest.includes('當日無排定聚會'));
});
