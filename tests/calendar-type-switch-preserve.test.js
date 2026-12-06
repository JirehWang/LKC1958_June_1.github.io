const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const calendarPath = path.join(
  __dirname,
  '..',
  'apps',
  'LKC_MasterSchedule',
  'calendar.js'
);
const calendarSource = fs.readFileSync(calendarPath, 'utf8');

function createHarness() {
  const elements = new Map();
  const fieldInputs = [];

  function makeEl(id, initialValue = '') {
    const el = {
      id,
      value: initialValue,
      innerText: '',
      _innerHTML: '',
      style: {},
      dataset: {},
      focus() {},
      querySelectorAll() { return []; }
    };
    Object.defineProperty(el, 'innerHTML', {
      get() { return this._innerHTML; },
      set(html) {
        this._innerHTML = String(html);
        if (id === 'evf_fieldsContainer') {
          parseRenderedInputs(this._innerHTML);
        }
      }
    });
    elements.set(id, el);
    return el;
  }

  function parseRenderedInputs(html) {
    fieldInputs.length = 0;
    const tagRegex = /<(input|textarea|select|div)\b([^>]*)>([\s\S]*?)(?:<\/\1>)?/gi;
    let match;
    while ((match = tagRegex.exec(html)) !== null) {
      const attrs = match[2];
      const fidMatch = attrs.match(/data-fid="([^"]*)"/);
      if (!fidMatch) continue;
      const fnameMatch = attrs.match(/data-fname="([^"]*)"/);
      const reqMatch = attrs.match(/data-req="([^"]*)"/);
      const valMatch = attrs.match(/\bvalue="([^"]*)"/);
      let value = valMatch ? valMatch[1] : '';
      if (match[1].toLowerCase() === 'textarea') {
        value = match[3];
      }
      fieldInputs.push({
        dataset: {
          fid: fidMatch[1],
          fname: fnameMatch ? fnameMatch[1] : '',
          req: reqMatch ? reqMatch[1] : 'false'
        },
        value
      });
    }
  }

  [
    'eventModalTitle',
    'evf_eventId',
    'evf_typeId',
    'evf_date',
    'evf_title',
    'evf_fieldsContainer',
    'evf_deleteBtn',
    'eventModal'
  ].forEach(id => makeEl(id));

  const document = {
    readyState: 'loading',
    getElementById(id) {
      return elements.get(id) || makeEl(id);
    },
    querySelectorAll(selector) {
      if (selector === '#evf_fieldsContainer [data-fid]') {
        return fieldInputs;
      }
      return [];
    },
    addEventListener() {}
  };

  const sandbox = {
    console,
    document,
    window: {
      formatYMD: d => (typeof d === 'string' ? d.slice(0, 10) : '2026-12-06')
    },
    FullCalendar: {
      Calendar: class {
        render() {}
        refetchEvents() {}
      }
    },
    bootstrap: {
      Modal: {
        getOrCreateInstance() {
          return { show() {}, hide() {} };
        }
      }
    },
    escapeHtml: s => String(s == null ? '' : s),
    escapeAttr: s => String(s == null ? '' : s)
  };
  sandbox.globalThis = sandbox;

  vm.runInNewContext(calendarSource, sandbox);

  // Seed _fieldsByType for two sermon sessions (sub-types of 講道資訊) + one partial sub-type
  vm.runInNewContext(`
    _fieldsByType = {
      sermon_mandarin: [
        { fieldId: 'f_topic', '顯示名稱': '講題', '欄位類型': 'text', required: true },
        { fieldId: 'f_speaker', '顯示名稱': '講員', '欄位類型': 'text', required: true },
        { fieldId: 'f_scripture', '顯示名稱': '經文', '欄位類型': 'text', required: false }
      ],
      sermon_taiwanese: [
        { fieldId: 'f_topic', '顯示名稱': '講題', '欄位類型': 'text', required: true },
        { fieldId: 'f_speaker', '顯示名稱': '講員', '欄位類型': 'text', required: true },
        { fieldId: 'f_scripture', '顯示名稱': '經文', '欄位類型': 'text', required: false }
      ],
      sermon_special: [
        { fieldId: 'f_topic', '顯示名稱': '講題', '欄位類型': 'text', required: true }
      ],
      other_type: [
        { fieldId: 'f_other_topic', '顯示名稱': '講題', '欄位類型': 'text', required: false }
      ]
    };
  `, sandbox);

  return { sandbox, elements, fieldInputs };
}

test('openEditEventModal preserves existing and edited field values when switching session (typeId)', async () => {
  const { sandbox, elements, fieldInputs } = createHarness();

  await sandbox.openEditEventModal({
    eventId: 'ev_1',
    typeId: 'sermon_mandarin',
    date: '2026-12-06',
    title: '恩典之路(王牧師)',
    values: [
      { fieldId: 'f_topic', fieldName: '講題', value: '恩典之路' },
      { fieldId: 'f_speaker', fieldName: '講員', value: '王牧師' },
      { fieldId: 'f_scripture', fieldName: '經文', value: '詩篇23:1' }
    ]
  });

  assert.equal(fieldInputs.length, 3);
  assert.equal(fieldInputs[0].value, '恩典之路');
  assert.equal(fieldInputs[1].value, '王牧師');
  assert.equal(fieldInputs[2].value, '詩篇23:1');

  // User edits one field before switching session
  fieldInputs[0].value = '恩典之路（修訂）';

  // Switch session to Taiwanese service
  elements.get('evf_typeId').value = 'sermon_taiwanese';
  await sandbox.onTypeChanged();

  assert.equal(fieldInputs.length, 3);
  assert.equal(fieldInputs[0].value, '恩典之路（修訂）');
  assert.equal(fieldInputs[1].value, '王牧師');
  assert.equal(fieldInputs[2].value, '詩篇23:1');
});

test('preserves values across excluded-field sub-type, empty selection, and matching field name', async () => {
  const { sandbox, elements, fieldInputs } = createHarness();

  await sandbox.openEditEventModal({
    eventId: 'ev_2',
    typeId: 'sermon_mandarin',
    date: '2026-12-13',
    title: '',
    values: [
      { fieldId: 'f_topic', fieldName: '講題', value: '盼望' },
      { fieldId: 'f_speaker', fieldName: '講員', value: '李長老' }
    ]
  });

  // Switch to a sub-type that hides speaker
  elements.get('evf_typeId').value = 'sermon_special';
  await sandbox.onTypeChanged();
  assert.equal(fieldInputs.length, 1);
  assert.equal(fieldInputs[0].value, '盼望');

  // Switch to empty selection then back to Taiwanese service -> speaker is still preserved
  elements.get('evf_typeId').value = '';
  await sandbox.onTypeChanged();
  assert.equal(fieldInputs.length, 0);

  elements.get('evf_typeId').value = 'sermon_taiwanese';
  await sandbox.onTypeChanged();
  assert.equal(fieldInputs[0].value, '盼望');
  assert.equal(fieldInputs[1].value, '李長老');

  // Switch to a different root type sharing field name '講題'
  elements.get('evf_typeId').value = 'other_type';
  await sandbox.onTypeChanged();
  assert.equal(fieldInputs.length, 1);
  assert.equal(fieldInputs[0].value, '盼望');
});

test('openAddEventModal resets draft values so prior event values do not leak', async () => {
  const { sandbox, elements, fieldInputs } = createHarness();

  await sandbox.openEditEventModal({
    eventId: 'ev_3',
    typeId: 'sermon_mandarin',
    date: '2026-12-20',
    title: '',
    values: [{ fieldId: 'f_topic', fieldName: '講題', value: '舊講題' }]
  });

  sandbox.openAddEventModal('2026-12-27');
  elements.get('evf_typeId').value = 'sermon_mandarin';
  await sandbox.onTypeChanged();

  assert.equal(fieldInputs[0].value, '');
  assert.equal(fieldInputs[1].value, '');
});
