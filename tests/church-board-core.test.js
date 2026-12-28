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

test('buildGroupStatuses distinguishes meeting vs no meeting, resolves previous-Sunday sermons, tracks attendance, and skips hidden groups', () => {
  const groups = [
    { name: '提摩太小組', status: '顯示' },
    { name: '芥菜種A組', status: '顯示' },
    { name: '學青小組', status: '顯示' },
    { name: '芥菜種C組', status: '隱藏' }
  ];
  const pages = [
    { page_name: '提摩太小組', template_type: 'gathering', status: '顯示' },
    { page_name: '芥菜種A組', template_type: 'gathering', status: '顯示' },
    { page_name: '學青小組', template_type: 'gathering', status: '顯示' }
  ];
  const schedules = [
    {
      page_name: '芥菜種A組',
      date: '2027-01-08',
      assignments: { '套用講道': '華語/聯合', '主題': '主日信息・讀經分享', '地點': 'Ann & Ben家', '聚會時間': '', '破冰': '王以勒' }
    },
    {
      page_name: '提摩太小組',
      date: '2027-01-09',
      assignments: { '套用講道': '華語/聯合', '主題': '舊文字', '經文': '舊經文', '地點': '209' }
    }
  ];
  const attendance = [{ group_name: '芥菜種A組', date: '2027-01-08' }];
  const sermonPool = [
    { date: '2027-01-03', isSermon: true, typeName: '華語', title: '住在祢院宇的一日（卓志傑牧師）', detailMap: { '講題': '住在祢院宇的一日', '經文': '詩篇 84:10-12' } },
    { date: '2027-01-10', isSermon: true, typeName: '華語', title: '道成了肉身，住在我們中間', detailMap: { '講題': '道成了肉身，住在我們中間', '經文': '約翰福音 1:14-18' } }
  ];

  const summary = core.buildGroupStatuses(groups, pages, schedules, attendance, sermonPool, meetingTimes, '2027-01-04', '2027-01-10');
  assert.equal(summary.total, 3);
  assert.equal(summary.activeCount, 2);
  assert.equal(summary.attendedCount, 1);

  const mustard = summary.items.find(i => i.groupName === '芥菜種A組');
  assert.equal(mustard.hasMeeting, true);
  assert.equal(mustard.hasAttendance, true);
  assert.equal(mustard.meetings[0].topic, '住在祢院宇的一日');
  assert.equal(mustard.meetings[0].scripture, '詩篇 84:10-12');
  assert.equal(mustard.meetings[0].timeText, '晚上 8:00-10:00');
  assert.deepEqual(mustard.meetings[0].duties, [{ role: '破冰', value: '王以勒' }]);

  const timothy = summary.items.find(i => i.groupName === '提摩太小組');
  assert.equal(timothy.hasMeeting, true);
  assert.equal(timothy.meetings[0].topic, '住在祢院宇的一日');
  assert.equal(timothy.meetings[0].scripture, '詩篇 84:10-12');
  assert.equal(timothy.meetings[0].timeText, '晚上 7:30-9:30');

  const youth = summary.items.find(i => i.groupName === '學青小組');
  assert.equal(youth.hasMeeting, false);
  assert.equal(youth.fixedTimeHint, '星期六 晚上 7:30-9:00');
});

test('getPreviousSundayYmd and resolveSermonForGroupRow strictly match the preceding Sunday', () => {
  assert.equal(core.getPreviousSundayYmd('2027-01-04'), '2027-01-03'); // Mon
  assert.equal(core.getPreviousSundayYmd('2027-01-08'), '2027-01-03'); // Fri
  assert.equal(core.getPreviousSundayYmd('2027-01-09'), '2027-01-03'); // Sat
  assert.equal(core.getPreviousSundayYmd('2027-01-10'), '2027-01-03'); // Sun -> 7 days prior
  assert.equal(core.getPreviousSundayYmd('2027-01-02'), '2026-12-27'); // Year rollover

  const sermonPool = [
    { date: '2027-01-03', isSermon: true, typeName: '華語', title: '住在祢院宇的一日（卓志傑牧師）', detailMap: { '講題': '住在祢院宇的一日', '經文': '詩篇 84:10-12' } },
    { date: '2027-01-10', isSermon: true, typeName: '華語', title: '道成了肉身，住在我們中間', detailMap: { '講題': '道成了肉身，住在我們中間', '經文': '約翰福音 1:14-18' } }
  ];

  // 1/8 (五) 必須對應前一主日 1/3，不可誤抓當週最後一天 1/10 或停在佔位文字
  const fri = core.resolveSermonForGroupRow({ '套用講道': '華語/聯合', '主題': '主日信息・讀經分享' }, sermonPool, '2027-01-08');
  assert.equal(fri.topic, '住在祢院宇的一日');
  assert.equal(fri.scripture, '詩篇 84:10-12');

  // 1/2 (六) 若前一主日 12/27 沒有資料，應回退預設「主日講道信息」而非誤抓 1/3 或舊文字
  const missing = core.resolveSermonForGroupRow({ '套用講道': '華語/聯合', '主題': '主日信息・讀經分享', '經文': '舊經文' }, sermonPool, '2027-01-02');
  assert.equal(missing.topic, '主日講道信息');
  assert.equal(missing.scripture, '');

  // 未啟用套用講道時，維持原排班表自填主題與經文
  const custom = core.resolveSermonForGroupRow({ '套用講道': 'N', '主題': '啟示錄21~22章', '經文': '啟 21' }, sermonPool, '2027-01-08');
  assert.equal(custom.topic, '啟示錄21~22章');
  assert.equal(custom.scripture, '啟 21');
});

test('buildGroupStatuses uses pre-resolved v_group_meeting_schedules rows directly without re-running sermon lookup', () => {
  const groups = [{ name: '芥菜種A組', status: '顯示' }];
  const pages = [{ page_name: '芥菜種A組', template_type: 'gathering', status: '顯示' }];
  const viewRows = [
    {
      page_name: '芥菜種A組',
      date: '2027-01-08',
      sermon_linked: true,
      topic: '住在祢院宇的一日',
      scripture: '詩篇 84:10-12',
      assignments: { '套用講道': '華語/聯合', '主題': '主日信息・讀經分享', '地點': 'Ann & Ben家', '破冰': '王以勒' },
      resolved_assignments: { '套用講道': '華語/聯合', '主題': '住在祢院宇的一日', '經文': '詩篇 84:10-12', '地點': 'Ann & Ben家', '破冰': '王以勒' }
    }
  ];
  // 即使傳入空 sermonPool，也應直接採用 view 的最終 topic / scripture
  const summary = core.buildGroupStatuses(groups, pages, viewRows, [], [], meetingTimes, '2027-01-04', '2027-01-10');
  assert.equal(summary.activeCount, 1);
  assert.equal(summary.items[0].meetings[0].topic, '住在祢院宇的一日');
  assert.equal(summary.items[0].meetings[0].scripture, '詩篇 84:10-12');
  assert.deepEqual(summary.items[0].meetings[0].duties, [{ role: '破冰', value: '王以勒' }]);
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

test('buildPlainTextDigest reports read errors instead of unscheduled defaults', () => {
  const digest = core.buildPlainTextDigest(
    core.getWeekBounds('2027-01-03'),
    {
      calendar: [],
      ministry: { items: [] },
      worship: [],
      groups: { total: 0, activeCount: 0, items: [] }
    },
    {
      calendar: '行事曆逾時',
      ministry: '權限錯誤',
      worship: '連線中斷',
      groups: '檢視錯誤'
    }
  );
  assert.match(digest, /當週主日：讀取失敗/);
  assert.match(digest, /讀取失敗（行事曆逾時）/);
  assert.match(digest, /讀取失敗（權限錯誤）/);
  assert.match(digest, /讀取失敗（連線中斷）/);
  assert.match(digest, /讀取失敗（檢視錯誤）/);
  assert.equal(digest.includes('一般主日'), false);
  assert.equal(digest.includes('尚未登錄'), false);
  assert.equal(digest.includes('尚未排定'), false);
  assert.equal(digest.includes('有聚會 0 / 0'), false);
});
