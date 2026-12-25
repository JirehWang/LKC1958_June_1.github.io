const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const HelpBot = require('../help-bot.js');

const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_PATH = path.join(ROOT_DIR, 'help-data', 'LKC_SundayserviceAttendance.json');
const GROUP_DATA_PATH = path.join(ROOT_DIR, 'help-data', 'LKC_Group.json');
const MINISTRY_DATA_PATH = path.join(ROOT_DIR, 'help-data', 'LKC_MinistrySchedule.json');
const BULLETIN_DATA_PATH = path.join(ROOT_DIR, 'help-data', 'LKC_SundayBulletin.json');
const WORSHIP_PPT_DATA_PATH = path.join(ROOT_DIR, 'help-data', 'LKC_WorshipPPT.json');
const MASTER_DATA_PATH = path.join(ROOT_DIR, 'help-data', 'LKC_MasterSchedule.json');
const NEW_FAMILY_DATA_PATH = path.join(ROOT_DIR, 'help-data', 'LKC_NewFamily.json');
const WORSHIP_DATA_PATH = path.join(ROOT_DIR, 'help-data', 'LKC_worship.json');
const WORSHIP_ADMIN_DATA_PATH = path.join(ROOT_DIR, 'help-data', 'LKC_worship_admin.json');
const GIFTS_DATA_PATH = path.join(ROOT_DIR, 'help-data', 'LKC_SpiritualGifts.json');
const GIFTS_DIR_DATA_PATH = path.join(ROOT_DIR, 'help-data', 'LKC_SpiritualGifts_Directory.json');
const VIDEO_SYNC_DATA_PATH = path.join(ROOT_DIR, 'help-data', 'LKC_VideoSync.json');
const VIDEO_SYNC_HOST_DATA_PATH = path.join(ROOT_DIR, 'help-data', 'LKC_VideoSync_Host.json');
const BIBLE_PPT_DATA_PATH = path.join(ROOT_DIR, 'help-data', 'LKC_ppt_generator.json');
const INDEX_PATH = path.join(ROOT_DIR, 'apps', 'LKC_SundayserviceAttendance', 'index.html');
const WORSHIP_PPT_INDEX_PATH = path.join(ROOT_DIR, 'apps', 'LKC_WorshipPPT', 'index.html');
const NEW_FAMILY_INDEX_PATH = path.join(ROOT_DIR, 'apps', 'LKC_NewFamily', 'index.html');
const NEW_FAMILY_BOARD_PATH = path.join(ROOT_DIR, 'apps', 'LKC_NewFamily', 'board.html');
const WORSHIP_PAGES = ['index.html', 'admin.html', 'worship_songs.html'].map(f =>
  path.join(ROOT_DIR, 'apps', 'LKC_worship', f)
);
const GIFTS_PUBLIC_PAGES = ['index.html', 'query.html'].map(f =>
  path.join(ROOT_DIR, 'apps', 'LKC_SpiritualGifts', f)
);
const GIFTS_DIR_PAGE = path.join(ROOT_DIR, 'apps', 'LKC_SpiritualGifts', 'directory.html');
const VIDEO_SYNC_VIEWER_PAGE = path.join(ROOT_DIR, 'apps', 'LKC_VideoSync', 'index.html');
const VIDEO_SYNC_HOST_PAGE = path.join(ROOT_DIR, 'apps', 'LKC_VideoSync', 'host.html');
const BIBLE_PPT_PAGE = path.join(ROOT_DIR, 'apps', 'LKC_ppt_generator', 'index.html');
const MASTER_PAGES = ['calendar.html', 'types.html', 'dashboard.html'].map(f =>
  path.join(ROOT_DIR, 'apps', 'LKC_MasterSchedule', f)
);
const MASTER_EXCLUDED_PAGES = ['board.html', 'index.html'].map(f =>
  path.join(ROOT_DIR, 'apps', 'LKC_MasterSchedule', f)
);
const MINISTRY_INDEX_PATH = path.join(ROOT_DIR, 'apps', 'LKC_MinistrySchedule', 'index.html');
const MINISTRY_BOARD_PATH = path.join(ROOT_DIR, 'apps', 'LKC_MinistrySchedule', 'groupboard.html');
const MINISTRY_VERSE_PATH = path.join(ROOT_DIR, 'apps', 'LKC_MinistrySchedule', 'verse_view.html');
const GROUP_PAGES = ['index.html', 'group.html', 'manage.html', 'stats.html'].map(f =>
  path.join(ROOT_DIR, 'apps', 'LKC_Group', f)
);
const BULLETIN_PAGES = ['index.html', 'reports.html', 'praise.html', 'steward.html'].map(f =>
  path.join(ROOT_DIR, 'apps', 'LKC_SundayBulletin', f)
);

function createMockDoc({ visibleSelectors = [], innerWidth = 390, innerHeight = 844 } = {}) {
  const styles = [];
  const byId = new Map();
  const keyListeners = [];

  function makeClassList(initial = []) {
    const set = new Set(initial);
    return {
      add(...cls) { cls.forEach(c => set.add(c)); },
      remove(...cls) { cls.forEach(c => set.delete(c)); },
      contains(c) { return set.has(c); }
    };
  }

  function makeEl(tag) {
    const attrs = {};
    const listeners = {};
    const children = [];
    const el = {
      tagName: tag.toUpperCase(),
      nodeType: 1,
      id: '',
      className: '',
      classList: makeClassList(),
      type: '',
      textContent: '',
      innerHTML: '',
      hidden: false,
      disabled: false,
      scrollTop: 0,
      style: {},
      children,
      parentNode: null,
      get firstChild() { return children[0] || null; },
      setAttribute(k, v) { attrs[k] = String(v); },
      getAttribute(k) { return attrs[k]; },
      appendChild(child) {
        child.parentNode = el;
        children.push(child);
        if (child.id) byId.set(child.id, child);
        return child;
      },
      removeChild(child) {
        const idx = children.indexOf(child);
        if (idx >= 0) children.splice(idx, 1);
        child.parentNode = null;
      },
      addEventListener(type, fn) {
        listeners[type] = listeners[type] || [];
        listeners[type].push(fn);
      },
      dispatchEvent(type, ev = {}) {
        ev.preventDefault = ev.preventDefault || (() => {});
        for (const fn of listeners[type] || []) fn(ev);
      },
      getBoundingClientRect() {
        return el._rect || { top: 100, left: 20, width: 120, height: 44 };
      },
      scrollIntoView() { el._scrolled = true; }
    };
    return el;
  }

  const head = makeEl('head');
  const body = makeEl('body');
  const documentElement = makeEl('html');

  // Pre-seed queryable elements matching visibleSelectors
  const queryMap = new Map();
  visibleSelectors.forEach(({ selector, rect }) => {
    const node = makeEl('div');
    node._rect = rect || { top: 120, left: 20, width: 200, height: 48 };
    queryMap.set(selector, [node]);
  });

  const doc = {
    head,
    body,
    documentElement,
    createElement: makeEl,
    createTextNode(text) {
      return { nodeType: 3, textContent: String(text), parentNode: null };
    },
    getElementById(id) {
      return byId.get(id) || styles.find(s => s.id === id) || null;
    },
    querySelectorAll(selector) {
      return queryMap.get(selector) || [];
    },
    addEventListener(type, fn) {
      if (type === 'keydown') keyListeners.push(fn);
    },
    _triggerKey(key) {
      for (const fn of keyListeners) fn({ key, preventDefault() {} });
    },
    _queryMap: queryMap,
    _setVisible(selector, rect) {
      const node = makeEl('div');
      node._rect = rect || { top: 120, left: 20, width: 200, height: 48 };
      queryMap.set(selector, [node]);
    },
    _setHidden(selector) {
      queryMap.delete(selector);
    }
  };

  const win = {
    innerWidth,
    innerHeight,
    getComputedStyle: () => ({ display: 'block', visibility: 'visible', opacity: '1' }),
    addEventListener() {},
    matchMedia: () => ({ matches: false })
  };

  return { doc, win };
}

test('LKC_SundayserviceAttendance help JSON passes strict schema and link validation', () => {
  const raw = fs.readFileSync(DATA_PATH, 'utf8');
  const data = JSON.parse(raw);
  const errors = HelpBot.validateHelpData(data);
  assert.deepEqual(errors, []);
  assert.equal(data.system, 'LKC_SundayserviceAttendance');
  assert.ok(data.hideOnVisibleSelectors.includes('#page-AGM_VIEWER'));
  assert.equal(data.views.length, 6);

  const totalTasks = data.views.reduce((sum, v) => sum + v.tasks.length, 0);
  assert.ok(totalTasks >= 30, `Expected at least 30 tasks, got ${totalTasks}`);
});

test('Sunday Attendance index.html mounts help-bot.js with matching data path', () => {
  const html = fs.readFileSync(INDEX_PATH, 'utf8');
  assert.match(html, /src="\.\.\/\.\.\/help-bot\.js"/);
  assert.match(html, /data-help-system="LKC_SundayserviceAttendance"/);
  assert.match(html, /data-help-src="\.\.\/\.\.\/help-data\/LKC_SundayserviceAttendance\.json"/);
});

test('parseRichTextSegments safely splits bold tokens without HTML parsing', () => {
  const segs = HelpBot.parseRichTextSegments('請按 **確認送出** 並注意 <script>');
  assert.deepEqual(segs, [
    { bold: false, text: '請按 ' },
    { bold: true, text: '確認送出' },
    { bold: false, text: ' 並注意 <script>' }
  ]);
});

test('computeTourPlacement docks card opposite to highlighted target on mobile', () => {
  assert.equal(HelpBot.computeTourPlacement({ top: 60, height: 48 }, 844, true), 'bottom');
  assert.equal(HelpBot.computeTourPlacement({ top: 680, height: 60 }, 844, true), 'top');
});

test('resolveHelpSrc resolves explicit and relative help JSON paths', () => {
  assert.equal(
    HelpBot.resolveHelpSrc({
      getAttribute(name) {
        if (name === 'data-help-src') return '../../help-data/custom.json';
        return '';
      }
    }, 'Ignored'),
    '../../help-data/custom.json'
  );
  assert.equal(
    HelpBot.resolveHelpSrc({
      getAttribute(name) {
        if (name === 'src') return '../../help-bot.js?v=1';
        return '';
      }
    }, 'LKC_Group'),
    '../../help-data/LKC_Group.json'
  );
});

test('computeUnionRect frames multiple paired controls cleanly', () => {
  const union = HelpBot.computeUnionRect([
    { top: 20, left: 800, width: 90, height: 40 },
    { top: 20, left: 896, width: 100, height: 40 }
  ]);
  assert.deepEqual(union, { left: 800, top: 20, width: 196, height: 40 });
  assert.equal(HelpBot.computeUnionRect([]), null);
});

test('chart-switch-cat has 3 complete highlight steps ending on refreshCurrentChart', () => {
  const data = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
  const chartView = data.views.find(v => v.id === 'chart');
  const task = chartView.tasks.find(t => t.id === 'chart-switch-cat');
  assert.equal(task.steps.length, 3);
  assert.deepEqual(task.steps[0].selectors, [
    'label[for="catWorship"]',
    'label[for="catSundaySchool"]'
  ]);
  assert.deepEqual(task.steps[1].selectors, [
    '#page-TREND_CHART .col-md-3:has(#chartStartDate)',
    '#page-TREND_CHART .col-md-3:has(#chartEndDate)'
  ]);
  assert.equal(task.steps[2].selector, '#page-TREND_CHART button[onclick="refreshCurrentChart()"]');
});

test('every tour task ends with a highlighted final step (never text-only trailing step)', () => {
  const data = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
  const missingFinal = [];
  for (const view of data.views) {
    for (const task of view.tasks) {
      const hasAnyTarget = task.steps.some(s =>
        s && typeof s === 'object' && (s.selector || (Array.isArray(s.selectors) && s.selectors.length > 0))
      );
      if (!hasAnyTarget) continue;
      const last = task.steps[task.steps.length - 1];
      const lastHasTarget = last && typeof last === 'object' &&
        (last.selector || (Array.isArray(last.selectors) && last.selectors.length > 0));
      if (!lastHasTarget) missingFinal.push(`${view.id}:${task.id}`);
    }
  }
  assert.deepEqual(missingFinal, []);
});

test('LKC_Group help JSON passes strict schema, link, and final-step highlight invariants', () => {
  const data = JSON.parse(fs.readFileSync(GROUP_DATA_PATH, 'utf8'));
  assert.deepEqual(HelpBot.validateHelpData(data), []);
  assert.equal(data.system, 'LKC_Group');
  assert.equal(data.views.length, 4);

  const missingFinal = [];
  for (const view of data.views) {
    for (const task of view.tasks) {
      const hasAnyTarget = task.steps.some(s =>
        s && typeof s === 'object' && (s.selector || (Array.isArray(s.selectors) && s.selectors.length > 0))
      );
      if (!hasAnyTarget) continue;
      const last = task.steps[task.steps.length - 1];
      const lastHasTarget = last && typeof last === 'object' &&
        (last.selector || (Array.isArray(last.selectors) && last.selectors.length > 0));
      if (!lastHasTarget) missingFinal.push(`${view.id}:${task.id}`);
    }
  }
  assert.deepEqual(missingFinal, []);
});

test('all 4 LKC_Group HTML pages mount help-bot.js with matching data path', () => {
  for (const pagePath of GROUP_PAGES) {
    const html = fs.readFileSync(pagePath, 'utf8');
    assert.match(html, /src="\.\.\/\.\.\/help-bot\.js"/, `Missing help-bot.js in ${pagePath}`);
    assert.match(html, /data-help-system="LKC_Group"/, `Missing system attr in ${pagePath}`);
    assert.match(html, /data-help-src="\.\.\/\.\.\/help-data\/LKC_Group\.json"/, `Missing src attr in ${pagePath}`);
  }
});

test('detectActiveViewId matches multi-page apps by pathname including trailing slash', () => {
  const data = JSON.parse(fs.readFileSync(GROUP_DATA_PATH, 'utf8'));
  const cases = [
    ['/apps/LKC_Group/', 'home'],
    ['/apps/LKC_Group/index.html', 'home'],
    ['/apps/LKC_Group/group.html', 'group'],
    ['/apps/LKC_Group/manage.html', 'manage'],
    ['/apps/LKC_Group/stats.html', 'stats']
  ];
  for (const [pathname, expectedView] of cases) {
    const { doc, win } = createMockDoc();
    win.location = { pathname };
    const bot = HelpBot.createController({ document: doc, window: win, data });
    bot.open();
    assert.equal(bot.getState().activeViewId, expectedView, `Expected ${pathname} -> ${expectedView}`);
  }
});

test('LKC_MinistrySchedule help JSON passes strict schema, link, and final-step highlight invariants', () => {
  const data = JSON.parse(fs.readFileSync(MINISTRY_DATA_PATH, 'utf8'));
  assert.deepEqual(HelpBot.validateHelpData(data), []);
  assert.equal(data.system, 'LKC_MinistrySchedule');
  assert.equal(data.views.length, 4);
  assert.equal(data.views[0].id, 'bulletinGuest');
  assert.equal(data.views[0].match.isolateWhenActive, true);

  // Guest bulletin view must only link to its own guest tasks
  const guestTaskIds = new Set(data.views[0].tasks.map(t => t.id));
  for (const task of data.views[0].tasks) {
    for (const nextId of task.next || []) {
      assert.ok(guestTaskIds.has(nextId), `Guest task ${task.id} links outside bulletinGuest: ${nextId}`);
    }
  }

  const missingFinal = [];
  for (const view of data.views) {
    for (const task of view.tasks) {
      const hasAnyTarget = task.steps.some(s =>
        s && typeof s === 'object' && (s.selector || (Array.isArray(s.selectors) && s.selectors.length > 0))
      );
      if (!hasAnyTarget) continue;
      const last = task.steps[task.steps.length - 1];
      const lastHasTarget = last && typeof last === 'object' &&
        (last.selector || (Array.isArray(last.selectors) && last.selectors.length > 0));
      if (!lastHasTarget) missingFinal.push(`${view.id}:${task.id}`);
    }
  }
  assert.deepEqual(missingFinal, []);
});

test('LKC_MinistrySchedule isolates bulletinGuest view before login and hides guest pill when logged in', () => {
  const data = JSON.parse(fs.readFileSync(MINISTRY_DATA_PATH, 'utf8'));
  const collectClass = (node, cls, out = []) => {
    if (!node) return out;
    if (node.className && String(node.className).includes(cls)) out.push(node);
    for (const c of node.children || []) collectClass(c, cls, out);
    return out;
  };

  // Before login: unauthenticated bulletin modal open -> isolated, NO view-switcher pills
  {
    const { doc, win } = createMockDoc({
      visibleSelectors: [
        { selector: '#bulletinModal.show #modalCloseBtn.btn-warning' },
        { selector: '#reportSection' }
      ]
    });
    const bot = HelpBot.createController({ document: doc, window: win, data });
    bot.open();
    assert.equal(bot.getState().activeViewId, 'bulletinGuest');
    assert.equal(collectClass(doc.body, 'lkc-hb-view-bar').length, 0);
  }

  // Logged in / lobby: bulletin guest modal not active -> view bar shown without guest pill
  {
    const { doc, win } = createMockDoc({
      visibleSelectors: [{ selector: '#adminMain' }]
    });
    const bot = HelpBot.createController({ document: doc, window: win, data });
    bot.open();
    assert.equal(bot.getState().activeViewId, 'adminMain');
    const bars = collectClass(doc.body, 'lkc-hb-view-bar');
    assert.equal(bars.length, 1);
    const pillLabels = bars[0].children.map(p => p.textContent);
    assert.deepEqual(pillLabels, ['目錄大廳', '建立分頁', '排班編輯']);
  }
});

test('LKC_MinistrySchedule mounts help-bot only on index.html (not groupboard or verse_view)', () => {
  const indexHtml = fs.readFileSync(MINISTRY_INDEX_PATH, 'utf8');
  assert.match(indexHtml, /src="\.\.\/\.\.\/help-bot\.js"/);
  assert.match(indexHtml, /data-help-system="LKC_MinistrySchedule"/);
  assert.match(indexHtml, /data-help-src="\.\.\/\.\.\/help-data\/LKC_MinistrySchedule\.json"/);

  const boardHtml = fs.readFileSync(MINISTRY_BOARD_PATH, 'utf8');
  assert.doesNotMatch(boardHtml, /help-bot\.js/);

  const verseHtml = fs.readFileSync(MINISTRY_VERSE_PATH, 'utf8');
  assert.doesNotMatch(verseHtml, /help-bot\.js/);
});

test('LKC_SundayBulletin help JSON passes strict schema, link, and final-step highlight invariants', () => {
  const data = JSON.parse(fs.readFileSync(BULLETIN_DATA_PATH, 'utf8'));
  assert.deepEqual(HelpBot.validateHelpData(data), []);
  assert.equal(data.system, 'LKC_SundayBulletin');
  assert.equal(data.views.length, 4);

  const missingFinal = [];
  for (const view of data.views) {
    for (const task of view.tasks) {
      const hasAnyTarget = task.steps.some(s =>
        s && typeof s === 'object' && (s.selector || (Array.isArray(s.selectors) && s.selectors.length > 0))
      );
      if (!hasAnyTarget) continue;
      const last = task.steps[task.steps.length - 1];
      const lastHasTarget = last && typeof last === 'object' &&
        (last.selector || (Array.isArray(last.selectors) && last.selectors.length > 0));
      if (!lastHasTarget) missingFinal.push(`${view.id}:${task.id}`);
    }
  }
  assert.deepEqual(missingFinal, []);
});

test('all 4 LKC_SundayBulletin HTML pages mount help-bot.js with matching data path', () => {
  for (const pagePath of BULLETIN_PAGES) {
    const html = fs.readFileSync(pagePath, 'utf8');
    assert.match(html, /src="\.\.\/\.\.\/help-bot\.js"/, `Missing help-bot.js in ${pagePath}`);
    assert.match(html, /data-help-system="LKC_SundayBulletin"/, `Missing system attr in ${pagePath}`);
    assert.match(html, /data-help-src="\.\.\/\.\.\/help-data\/LKC_SundayBulletin\.json"/, `Missing src attr in ${pagePath}`);
  }
});

test('detectActiveViewId matches LKC_SundayBulletin multi-page URLs including trailing slash', () => {
  const data = JSON.parse(fs.readFileSync(BULLETIN_DATA_PATH, 'utf8'));
  const cases = [
    ['/apps/LKC_SundayBulletin/', 'index'],
    ['/apps/LKC_SundayBulletin/index.html', 'index'],
    ['/apps/LKC_SundayBulletin/reports.html', 'reports'],
    ['/apps/LKC_SundayBulletin/praise.html', 'praise'],
    ['/apps/LKC_SundayBulletin/steward.html', 'steward']
  ];
  for (const [pathname, expectedView] of cases) {
    const { doc, win } = createMockDoc();
    win.location = { pathname };
    const bot = HelpBot.createController({ document: doc, window: win, data });
    bot.open();
    assert.equal(bot.getState().activeViewId, expectedView, `Expected ${pathname} -> ${expectedView}`);
  }
});

test('LKC_WorshipPPT help JSON passes strict schema, link, and final-step highlight invariants', () => {
  const data = JSON.parse(fs.readFileSync(WORSHIP_PPT_DATA_PATH, 'utf8'));
  assert.deepEqual(HelpBot.validateHelpData(data), []);
  assert.equal(data.system, 'LKC_WorshipPPT');
  assert.equal(data.views.length, 1);
  assert.equal(data.views[0].roles.length, 3);

  const missingFinal = [];
  for (const view of data.views) {
    for (const task of view.tasks) {
      const hasAnyTarget = task.steps.some(s =>
        s && typeof s === 'object' && (s.selector || (Array.isArray(s.selectors) && s.selectors.length > 0))
      );
      if (!hasAnyTarget) continue;
      const last = task.steps[task.steps.length - 1];
      const lastHasTarget = last && typeof last === 'object' &&
        (last.selector || (Array.isArray(last.selectors) && last.selectors.length > 0));
      if (!lastHasTarget) missingFinal.push(`${view.id}:${task.id}`);
    }
  }
  assert.deepEqual(missingFinal, []);
});

test('LKC_WorshipPPT index.html mounts help-bot.js with matching data path', () => {
  const html = fs.readFileSync(WORSHIP_PPT_INDEX_PATH, 'utf8');
  assert.match(html, /src="\.\.\/\.\.\/help-bot\.js"/);
  assert.match(html, /data-help-system="LKC_WorshipPPT"/);
  assert.match(html, /data-help-src="\.\.\/\.\.\/help-data\/LKC_WorshipPPT\.json"/);

  const data = JSON.parse(fs.readFileSync(WORSHIP_PPT_DATA_PATH, 'utf8'));
  const reminderTask = data.views[0].tasks.find(t => t.id === 'wppt-reminder-modal');
  assert.equal(reminderTask.steps.length, 2);
  assert.equal(reminderTask.steps[1].selector, '#load-library-section');
  assert.match(reminderTask.steps[1].text, /同步聖詩索引並載入/);

  const syncTask = data.views[0].tasks.find(t => t.id === 'wppt-library-sync');
  assert.equal(syncTask.steps.length, 3);
  assert.equal(syncTask.steps[1].selector, '#editor-form [data-key="sourceValue"]');
  assert.equal(syncTask.steps[2].selector, '#load-library-section');
});

test('LKC_MasterSchedule help JSON passes strict schema, link, and final-step highlight invariants', () => {
  const data = JSON.parse(fs.readFileSync(MASTER_DATA_PATH, 'utf8'));
  assert.deepEqual(HelpBot.validateHelpData(data), []);
  assert.equal(data.system, 'LKC_MasterSchedule');
  assert.equal(data.views.length, 3);

  const missingFinal = [];
  for (const view of data.views) {
    for (const task of view.tasks) {
      const hasAnyTarget = task.steps.some(s =>
        s && typeof s === 'object' && (s.selector || (Array.isArray(s.selectors) && s.selectors.length > 0))
      );
      if (!hasAnyTarget) continue;
      const last = task.steps[task.steps.length - 1];
      const lastHasTarget = last && typeof last === 'object' &&
        (last.selector || (Array.isArray(last.selectors) && last.selectors.length > 0));
      if (!lastHasTarget) missingFinal.push(`${view.id}:${task.id}`);
    }
  }
  assert.deepEqual(missingFinal, []);
});

test('LKC_MasterSchedule mounts help-bot on calendar/types/dashboard only (not board or index redirect)', () => {
  for (const pagePath of MASTER_PAGES) {
    const html = fs.readFileSync(pagePath, 'utf8');
    assert.match(html, /src="\.\.\/\.\.\/help-bot\.js"/, `Missing help-bot.js in ${pagePath}`);
    assert.match(html, /data-help-system="LKC_MasterSchedule"/, `Missing system attr in ${pagePath}`);
    assert.match(html, /data-help-src="\.\.\/\.\.\/help-data\/LKC_MasterSchedule\.json"/, `Missing src attr in ${pagePath}`);
  }
  for (const pagePath of MASTER_EXCLUDED_PAGES) {
    const html = fs.readFileSync(pagePath, 'utf8');
    assert.doesNotMatch(html, /help-bot\.js/, `Should not mount help-bot.js in ${pagePath}`);
  }
});

test('detectActiveViewId matches LKC_MasterSchedule multi-page URLs', () => {
  const data = JSON.parse(fs.readFileSync(MASTER_DATA_PATH, 'utf8'));
  const cases = [
    ['/apps/LKC_MasterSchedule/calendar.html', 'calendar'],
    ['/apps/LKC_MasterSchedule/types.html', 'types'],
    ['/apps/LKC_MasterSchedule/dashboard.html', 'dashboard']
  ];
  for (const [pathname, expectedView] of cases) {
    const { doc, win } = createMockDoc();
    win.location = { pathname };
    const bot = HelpBot.createController({ document: doc, window: win, data });
    bot.open();
    assert.equal(bot.getState().activeViewId, expectedView, `Expected ${pathname} -> ${expectedView}`);
  }
});

test('LKC_NewFamily help JSON passes strict schema, link, and final-step highlight invariants', () => {
  const data = JSON.parse(fs.readFileSync(NEW_FAMILY_DATA_PATH, 'utf8'));
  assert.deepEqual(HelpBot.validateHelpData(data), []);
  assert.equal(data.system, 'LKC_NewFamily');
  assert.equal(data.views.length, 5);

  const missingFinal = [];
  for (const view of data.views) {
    for (const task of view.tasks) {
      const hasAnyTarget = task.steps.some(s =>
        s && typeof s === 'object' && (s.selector || (Array.isArray(s.selectors) && s.selectors.length > 0))
      );
      if (!hasAnyTarget) continue;
      const last = task.steps[task.steps.length - 1];
      const lastHasTarget = last && typeof last === 'object' &&
        (last.selector || (Array.isArray(last.selectors) && last.selectors.length > 0));
      if (!lastHasTarget) missingFinal.push(`${view.id}:${task.id}`);
    }
  }
  assert.deepEqual(missingFinal, []);
});

test('LKC_NewFamily mounts help-bot only on index.html (not public board.html)', () => {
  const indexHtml = fs.readFileSync(NEW_FAMILY_INDEX_PATH, 'utf8');
  assert.match(indexHtml, /src="\.\.\/\.\.\/help-bot\.js"/);
  assert.match(indexHtml, /data-help-system="LKC_NewFamily"/);
  assert.match(indexHtml, /data-help-src="\.\.\/\.\.\/help-data\/LKC_NewFamily\.json"/);

  const boardHtml = fs.readFileSync(NEW_FAMILY_BOARD_PATH, 'utf8');
  assert.doesNotMatch(boardHtml, /help-bot\.js/);
});

test('LKC_worship help JSONs split public index from admin/songs and keep final-step highlights', () => {
  const pubRaw = fs.readFileSync(WORSHIP_DATA_PATH, 'utf8');
  const pubData = JSON.parse(pubRaw);
  assert.deepEqual(HelpBot.validateHelpData(pubData), []);
  assert.equal(pubData.system, 'LKC_worship');
  assert.equal(pubData.views.length, 1);
  assert.equal(pubData.views[0].id, 'public');

  for (const forbidden of ['admin.html', 'worship_songs.html', '團員名單', '位置與同工', '服事安排預覽', '行事曆連結', '敬拜曲目']) {
    assert.equal(pubRaw.includes(forbidden), false, `Public LKC_worship.json must not contain "${forbidden}"`);
  }

  const admData = JSON.parse(fs.readFileSync(WORSHIP_ADMIN_DATA_PATH, 'utf8'));
  assert.deepEqual(HelpBot.validateHelpData(admData), []);
  assert.equal(admData.system, 'LKC_worship_admin');
  assert.equal(admData.views.length, 6);

  for (const [label, data] of [['public', pubData], ['admin', admData]]) {
    const missingFinal = [];
    for (const view of data.views) {
      for (const task of view.tasks) {
        const hasAnyTarget = task.steps.some(s =>
          s && typeof s === 'object' && (s.selector || (Array.isArray(s.selectors) && s.selectors.length > 0))
        );
        if (!hasAnyTarget) continue;
        const last = task.steps[task.steps.length - 1];
        const lastHasTarget = last && typeof last === 'object' &&
          (last.selector || (Array.isArray(last.selectors) && last.selectors.length > 0));
        if (!lastHasTarget) missingFinal.push(`${label}:${view.id}:${task.id}`);
      }
    }
    assert.deepEqual(missingFinal, []);
  }
});

test('all 3 LKC_worship HTML pages mount split public/admin help JSONs and worship_songs offsets above #saveAllBtn', () => {
  const pubHtml = fs.readFileSync(WORSHIP_PAGES[0], 'utf8');
  assert.match(pubHtml, /src="\.\.\/\.\.\/help-bot\.js"/);
  assert.match(pubHtml, /data-help-system="LKC_worship"/);
  assert.match(pubHtml, /data-help-src="\.\.\/\.\.\/help-data\/LKC_worship\.json"/);

  for (const pagePath of WORSHIP_PAGES.slice(1)) {
    const html = fs.readFileSync(pagePath, 'utf8');
    assert.match(html, /src="\.\.\/\.\.\/help-bot\.js"/, `Missing help-bot.js in ${pagePath}`);
    assert.match(html, /data-help-system="LKC_worship_admin"/, `Missing admin system attr in ${pagePath}`);
    assert.match(html, /data-help-src="\.\.\/\.\.\/help-data\/LKC_worship_admin\.json"/, `Missing admin src attr in ${pagePath}`);
  }
  const songsHtml = fs.readFileSync(WORSHIP_PAGES[2], 'utf8');
  assert.match(songsHtml, /#lkc-help-bot-root\s*\{[^}]*--lkc-hb-bottom:\s*86px;/);
});

test('detectActiveViewId matches LKC_worship public URL and admin/songs views', () => {
  const pubData = JSON.parse(fs.readFileSync(WORSHIP_DATA_PATH, 'utf8'));
  const admData = JSON.parse(fs.readFileSync(WORSHIP_ADMIN_DATA_PATH, 'utf8'));
  for (const [pathname, expectedView] of [
    ['/apps/LKC_worship/', 'public'],
    ['/apps/LKC_worship/index.html', 'public']
  ]) {
    const { doc, win } = createMockDoc();
    win.location = { pathname };
    const bot = HelpBot.createController({ document: doc, window: win, data: pubData });
    bot.open();
    assert.equal(bot.getState().activeViewId, expectedView, `Expected ${pathname} -> ${expectedView}`);
  }

  {
    const { doc, win } = createMockDoc();
    win.location = { pathname: '/apps/LKC_worship/worship_songs.html' };
    const bot = HelpBot.createController({ document: doc, window: win, data: admData });
    bot.open();
    assert.equal(bot.getState().activeViewId, 'songs');
  }

  const tabCases = [
    ['#dashboard.active', 'admin-dashboard'],
    ['#teamMembers.active', 'admin-team'],
    ['#settings.active', 'admin-settings'],
    ['#schedule.active', 'admin-schedule'],
    ['#calLink.active', 'admin-calLink']
  ];
  for (const [visibleSelector, expectedView] of tabCases) {
    const { doc, win } = createMockDoc({ visibleSelectors: [{ selector: visibleSelector }] });
    win.location = { pathname: '/apps/LKC_worship/admin.html' };
    const bot = HelpBot.createController({ document: doc, window: win, data: admData });
    bot.open();
    assert.equal(bot.getState().activeViewId, expectedView, `Expected admin.html (${visibleSelector}) -> ${expectedView}`);
  }
});

test('LKC_SpiritualGifts help JSONs pass schema, final-step highlight, and DESIGN.md isolation invariants', () => {
  const pubRaw = fs.readFileSync(GIFTS_DATA_PATH, 'utf8');
  const pubData = JSON.parse(pubRaw);
  assert.deepEqual(HelpBot.validateHelpData(pubData), []);
  assert.equal(pubData.system, 'LKC_SpiritualGifts');
  assert.equal(pubData.views.length, 3);

  // Strict isolation per DESIGN.md: public quiz/query help must not leak directory or internal tech labels
  for (const forbidden of ['directory.html', '恩賜分類資料庫', '測驗人清單', 'GitHub Pages', '自動暫存草稿']) {
    assert.equal(pubRaw.includes(forbidden), false, `Public LKC_SpiritualGifts.json must not contain "${forbidden}"`);
  }

  const dirData = JSON.parse(fs.readFileSync(GIFTS_DIR_DATA_PATH, 'utf8'));
  assert.deepEqual(HelpBot.validateHelpData(dirData), []);
  assert.equal(dirData.system, 'LKC_SpiritualGifts_Directory');
  assert.equal(dirData.views.length, 2);

  for (const [label, data] of [['public', pubData], ['directory', dirData]]) {
    const missingFinal = [];
    for (const view of data.views) {
      for (const task of view.tasks) {
        const hasAnyTarget = task.steps.some(s =>
          s && typeof s === 'object' && (s.selector || (Array.isArray(s.selectors) && s.selectors.length > 0))
        );
        if (!hasAnyTarget) continue;
        const last = task.steps[task.steps.length - 1];
        const lastHasTarget = last && typeof last === 'object' &&
          (last.selector || (Array.isArray(last.selectors) && last.selectors.length > 0));
        if (!lastHasTarget) missingFinal.push(`${label}:${view.id}:${task.id}`);
      }
    }
    assert.deepEqual(missingFinal, []);
  }
});

test('LKC_SpiritualGifts pages mount strictly isolated help JSON files', () => {
  for (const pagePath of GIFTS_PUBLIC_PAGES) {
    const html = fs.readFileSync(pagePath, 'utf8');
    assert.match(html, /src="\.\.\/\.\.\/help-bot\.js"/, `Missing help-bot.js in ${pagePath}`);
    assert.match(html, /data-help-system="LKC_SpiritualGifts"/, `Missing system attr in ${pagePath}`);
    assert.match(html, /data-help-src="\.\.\/\.\.\/help-data\/LKC_SpiritualGifts\.json"/, `Missing src attr in ${pagePath}`);
  }
  const dirHtml = fs.readFileSync(GIFTS_DIR_PAGE, 'utf8');
  assert.match(dirHtml, /src="\.\.\/\.\.\/help-bot\.js"/);
  assert.match(dirHtml, /data-help-system="LKC_SpiritualGifts_Directory"/);
  assert.match(dirHtml, /data-help-src="\.\.\/\.\.\/help-data\/LKC_SpiritualGifts_Directory\.json"/);
});

test('detectActiveViewId matches LKC_SpiritualGifts URLs and SPA views', () => {
  const pubData = JSON.parse(fs.readFileSync(GIFTS_DATA_PATH, 'utf8'));
  const dirData = JSON.parse(fs.readFileSync(GIFTS_DIR_DATA_PATH, 'utf8'));

  // query.html matches by pathname
  {
    const { doc, win } = createMockDoc();
    win.location = { pathname: '/apps/LKC_SpiritualGifts/query.html' };
    const bot = HelpBot.createController({ document: doc, window: win, data: pubData });
    bot.open();
    assert.equal(bot.getState().activeViewId, 'query');
  }

  // index.html toggles between quiz and result via .hidden
  for (const [visibleSelector, expectedView] of [
    ['#quizView:not(.hidden)', 'quiz'],
    ['#resultView:not(.hidden)', 'result']
  ]) {
    const { doc, win } = createMockDoc({ visibleSelectors: [{ selector: visibleSelector }] });
    win.location = { pathname: '/apps/LKC_SpiritualGifts/index.html' };
    const bot = HelpBot.createController({ document: doc, window: win, data: pubData });
    bot.open();
    assert.equal(bot.getState().activeViewId, expectedView);
  }

  // directory.html toggles between directory and roster via .hidden
  for (const [visibleSelector, expectedView] of [
    ['#directorySection:not(.hidden)', 'directory'],
    ['#rosterSection:not(.hidden)', 'roster']
  ]) {
    const { doc, win } = createMockDoc({ visibleSelectors: [{ selector: visibleSelector }] });
    win.location = { pathname: '/apps/LKC_SpiritualGifts/directory.html' };
    const bot = HelpBot.createController({ document: doc, window: win, data: dirData });
    bot.open();
    assert.equal(bot.getState().activeViewId, expectedView);
  }
});

test('LKC_VideoSync help JSONs split viewer from host and enforce final-step highlights', () => {
  const viewerRaw = fs.readFileSync(VIDEO_SYNC_DATA_PATH, 'utf8');
  const viewerData = JSON.parse(viewerRaw);
  assert.deepEqual(HelpBot.validateHelpData(viewerData), []);
  assert.equal(viewerData.system, 'LKC_VideoSync');
  assert.equal(viewerData.views.length, 1);
  assert.equal(viewerData.views[0].id, 'viewer');
  assert.ok(viewerData.hideOnVisibleSelectors.includes('.is-pseudo-fullscreen'));
  assert.ok(viewerData.hideOnVisibleSelectors.includes('body.is-fs-locked'));

  // Viewer help must not leak host page or host-only controls
  for (const forbidden of ['host.html', '更換金鑰', '分享分頁／螢幕', '開始同步投影']) {
    assert.equal(viewerRaw.includes(forbidden), false, `Viewer LKC_VideoSync.json must not contain "${forbidden}"`);
  }

  const hostData = JSON.parse(fs.readFileSync(VIDEO_SYNC_HOST_DATA_PATH, 'utf8'));
  assert.deepEqual(HelpBot.validateHelpData(hostData), []);
  assert.equal(hostData.system, 'LKC_VideoSync_Host');
  assert.equal(hostData.views.length, 3);
  assert.ok(hostData.hideOnVisibleSelectors.includes('.is-pseudo-fullscreen'));
  assert.ok(hostData.hideOnVisibleSelectors.includes('body.is-fs-locked'));

  for (const [label, data] of [['viewer', viewerData], ['host', hostData]]) {
    const missingFinal = [];
    for (const view of data.views) {
      for (const task of view.tasks) {
        const hasAnyTarget = task.steps.some(s =>
          s && typeof s === 'object' && (s.selector || (Array.isArray(s.selectors) && s.selectors.length > 0))
        );
        if (!hasAnyTarget) continue;
        const last = task.steps[task.steps.length - 1];
        const lastHasTarget = last && typeof last === 'object' &&
          (last.selector || (Array.isArray(last.selectors) && last.selectors.length > 0));
        if (!lastHasTarget) missingFinal.push(`${label}:${view.id}:${task.id}`);
      }
    }
    assert.deepEqual(missingFinal, []);
  }
});

test('LKC_VideoSync mounts viewer and host help JSONs separately', () => {
  const viewerHtml = fs.readFileSync(VIDEO_SYNC_VIEWER_PAGE, 'utf8');
  assert.match(viewerHtml, /src="\.\.\/\.\.\/help-bot\.js"/);
  assert.match(viewerHtml, /data-help-system="LKC_VideoSync"/);
  assert.match(viewerHtml, /data-help-src="\.\.\/\.\.\/help-data\/LKC_VideoSync\.json"/);

  const hostHtml = fs.readFileSync(VIDEO_SYNC_HOST_PAGE, 'utf8');
  assert.match(hostHtml, /src="\.\.\/\.\.\/help-bot\.js"/);
  assert.match(hostHtml, /data-help-system="LKC_VideoSync_Host"/);
  assert.match(hostHtml, /data-help-src="\.\.\/\.\.\/help-data\/LKC_VideoSync_Host\.json"/);
});

test('help-bot hides automatically in native and pseudo fullscreen and restores on exit', () => {
  const data = JSON.parse(fs.readFileSync(VIDEO_SYNC_DATA_PATH, 'utf8'));
  const { doc, win } = createMockDoc();
  const bot = HelpBot.createController({ document: doc, window: win, data });
  const fab = doc.body.children[0].children[0];

  assert.equal(bot.getState().hiddenByRule, false);
  assert.equal(fab.hidden, false);

  // Native Fullscreen API
  bot.open();
  doc.fullscreenElement = { tagName: 'DIV' };
  bot.syncVisibility();
  assert.equal(bot.getState().hiddenByRule, true);
  assert.equal(fab.hidden, true);
  assert.equal(bot.getState().isOpen, false);

  // Exit native fullscreen -> restores FAB
  doc.fullscreenElement = null;
  bot.syncVisibility();
  assert.equal(bot.getState().hiddenByRule, false);
  assert.equal(fab.hidden, false);

  // Pseudo-fullscreen (iOS Safari fallback)
  doc._setVisible('.is-pseudo-fullscreen');
  bot.syncVisibility();
  assert.equal(bot.getState().hiddenByRule, true);
  assert.equal(fab.hidden, true);

  doc._setHidden('.is-pseudo-fullscreen');
  bot.syncVisibility();
  assert.equal(bot.getState().hiddenByRule, false);
  assert.equal(fab.hidden, false);
});

test('detectActiveViewId matches LKC_VideoSync host tabs', () => {
  const hostData = JSON.parse(fs.readFileSync(VIDEO_SYNC_HOST_DATA_PATH, 'utf8'));
  for (const [visibleSelector, expectedView] of [
    ['#panel-youtube:not([hidden])', 'youtube'],
    ['#panel-local:not([hidden])', 'local'],
    ['#panel-slides:not([hidden])', 'slides']
  ]) {
    const { doc, win } = createMockDoc({ visibleSelectors: [{ selector: visibleSelector }] });
    win.location = { pathname: '/apps/LKC_VideoSync/host.html' };
    const bot = HelpBot.createController({ document: doc, window: win, data: hostData });
    bot.open();
    assert.equal(bot.getState().activeViewId, expectedView);
  }
});

test('LKC_ppt_generator help JSON passes strict schema, link, and final-step highlight invariants', () => {
  const data = JSON.parse(fs.readFileSync(BIBLE_PPT_DATA_PATH, 'utf8'));
  assert.deepEqual(HelpBot.validateHelpData(data), []);
  assert.equal(data.system, 'LKC_ppt_generator');
  assert.equal(data.views.length, 1);
  assert.equal(data.views[0].roles.length, 3);

  const missingFinal = [];
  for (const view of data.views) {
    for (const task of view.tasks) {
      const hasAnyTarget = task.steps.some(s =>
        s && typeof s === 'object' && (s.selector || (Array.isArray(s.selectors) && s.selectors.length > 0))
      );
      if (!hasAnyTarget) continue;
      const last = task.steps[task.steps.length - 1];
      const lastHasTarget = last && typeof last === 'object' &&
        (last.selector || (Array.isArray(last.selectors) && last.selectors.length > 0));
      if (!lastHasTarget) missingFinal.push(`${view.id}:${task.id}`);
    }
  }
  assert.deepEqual(missingFinal, []);
});

test('LKC_ppt_generator index.html mounts help-bot.js with matching data path', () => {
  const html = fs.readFileSync(BIBLE_PPT_PAGE, 'utf8');
  assert.match(html, /src="\.\.\/\.\.\/help-bot\.js"/);
  assert.match(html, /data-help-system="LKC_ppt_generator"/);
  assert.match(html, /data-help-src="\.\.\/\.\.\/help-data\/LKC_ppt_generator\.json"/);
});

test('no help-data JSON contains raw markdown backticks in user-facing text', () => {
  for (const filePath of [DATA_PATH, GROUP_DATA_PATH, MINISTRY_DATA_PATH, BULLETIN_DATA_PATH, WORSHIP_PPT_DATA_PATH, MASTER_DATA_PATH, NEW_FAMILY_DATA_PATH, WORSHIP_DATA_PATH, WORSHIP_ADMIN_DATA_PATH, GIFTS_DATA_PATH, GIFTS_DIR_DATA_PATH, VIDEO_SYNC_DATA_PATH, VIDEO_SYNC_HOST_DATA_PATH, BIBLE_PPT_DATA_PATH]) {
    const raw = fs.readFileSync(filePath, 'utf8');
    assert.equal(raw.includes('`'), false, `Found raw backtick in ${path.basename(filePath)}`);
  }
});

test('every integrated system has a distinct matching Little Angel color theme', () => {
  const systems = [
    'LKC_SundayserviceAttendance',
    'LKC_Group',
    'LKC_MinistrySchedule',
    'LKC_SundayBulletin',
    'LKC_WorshipPPT',
    'LKC_MasterSchedule',
    'LKC_NewFamily',
    'LKC_worship',
    'LKC_SpiritualGifts',
    'LKC_VideoSync',
    'LKC_ppt_generator'
  ];
  // Directory/admin/host variants intentionally share their parent system's brand palette
  assert.deepEqual(
    HelpBot.resolveTheme('LKC_SpiritualGifts_Directory'),
    HelpBot.resolveTheme('LKC_SpiritualGifts')
  );
  assert.deepEqual(
    HelpBot.resolveTheme('LKC_worship_admin'),
    HelpBot.resolveTheme('LKC_worship')
  );
  assert.deepEqual(
    HelpBot.resolveTheme('LKC_VideoSync_Host'),
    HelpBot.resolveTheme('LKC_VideoSync')
  );
  const accents = new Set();
  for (const key of systems) {
    const t = HelpBot.resolveTheme(key);
    assert.match(t.accent, /^#[0-9a-f]{6}$/i);
    assert.match(t.accentBright, /^#[0-9a-f]{6}$/i);
    assert.match(t.accentDeep, /^#[0-9a-f]{6}$/i);
    assert.match(t.surfaceSoft, /^#[0-9a-f]{6}$/i);
    assert.match(t.spot, /^#[0-9a-f]{6}$/i);
    accents.add(t.accent.toLowerCase());
  }
  assert.equal(accents.size, systems.length, 'Expected each system to have a distinct accent color');

  // Supports optional JSON override
  const overridden = HelpBot.resolveTheme('LKC_Group', { accent: '#123456' });
  assert.equal(overridden.accent, '#123456');
  assert.equal(overridden.accentBright, HelpBot.SYSTEM_THEMES.LKC_Group.accentBright);
});

test('createController supports open, spotlight tour stepping, fallback when missing, Escape, and AGM viewer hide', () => {
  const data = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
  const { doc, win } = createMockDoc({
    visibleSelectors: [
      { selector: '#page-ATTENDANCE', rect: { top: 0, left: 0, width: 390, height: 800 } },
      { selector: '#categorySelect', rect: { top: 140, left: 20, width: 150, height: 44 } }
    ]
  });

  const bot = HelpBot.createController({ document: doc, window: win, data });
  assert.ok(bot);
  assert.equal(bot.getState().hiddenByRule, false);

  bot.open();
  assert.equal(bot.getState().isOpen, true);
  assert.equal(bot.getState().activeViewId, 'attendance');

  // Start spotlight tour on manual check-in task
  bot.startTour('att-manual-checkin');
  assert.equal(bot.getState().isOpen, false);
  assert.equal(bot.getState().tourStepIndex, 0);

  // First step targets visible #categorySelect (top half -> card docks bottom)
  const ring = doc.body.children[0].children.find(c => c.className === 'lkc-hb-spot-ring');
  const tourCard = doc.body.children[0].children.find(c => c.className.includes('lkc-hb-tour-card'));
  assert.equal(ring.hidden, false);
  assert.equal(tourCard.hidden, false);
  assert.equal(tourCard.classList.contains('dock-bottom'), true);

  // Step forward to missing #groupSelect -> graceful fallback (hides ring, centers card)
  doc._triggerKey('ArrowRight');
  assert.equal(bot.getState().tourStepIndex, 1);
  assert.equal(ring.hidden, true);
  assert.equal(tourCard.classList.contains('dock-center'), true);

  // Escape stops tour
  doc._triggerKey('Escape');
  assert.equal(bot.getState().tourStepIndex, -1);
  assert.equal(tourCard.hidden, true);

  // Showing AGM viewer hides the robot button automatically
  doc._setVisible('#page-AGM_VIEWER');
  bot.syncVisibility();
  assert.equal(bot.getState().hiddenByRule, true);
  const fab = doc.body.children[0].children[0];
  assert.equal(fab.hidden, true);
});
