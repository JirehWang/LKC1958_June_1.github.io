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
