const assert = require('node:assert/strict');
const test = require('node:test');

const {
  mapRowsToLabels,
  normalizeSettings,
  paginateLabels,
  parseDelimitedText,
  parseUploadText
} = require('../apps/LKC_MemberLabelPrint/label-print-core.js');

test('CSV parser preserves quoted commas and line breaks', () => {
  assert.deepEqual(
    parseDelimitedText('name,note\n"王小明","A, B\nsecond line"', ','),
    [
      ['name', 'note'],
      ['王小明', 'A, B\nsecond line']
    ]
  );
});

test('plain text uploads become one label per non-empty line', () => {
  assert.deepEqual(parseUploadText('\uFEFF 王小明 \r\n\r\n林美玲\n', 'members.txt'), [
    ['王小明'],
    ['林美玲']
  ]);
});

test('Excel combines codes and names, retaining formatted zeros and row order', () => {
  const XLSX = require('../apps/LKC_MemberLabelPrint/xlsx.full.min.js');
  const {readMembers} = require('../apps/LKC_MemberLabelPrint/label-print-core.js');
  const book = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([['代號','姓名'],[1,'測試甲'],[],['A002','測試乙']]);
  sheet.A2.z = '0000';
  XLSX.utils.book_append_sheet(book, sheet, '任意表名');
  for (const bookType of ['xls','xlsx']) {
    const data = XLSX.write(book, {bookType, type:'array'});
    assert.deepEqual(readMembers(data, XLSX), [['0001 測試甲'], ['A002 測試乙']]);
  }
});

test('Excel picks only the roster sheet and never prints extra columns or incomplete rows', () => {
  const XLSX = require('../apps/LKC_MemberLabelPrint/xlsx.full.min.js');
  const { readMembers } = require('../apps/LKC_MemberLabelPrint/label-print-core.js');
  for (const bookType of ['xls', 'xlsx']) {
    const book = XLSX.utils.book_new();
    const read = () => readMembers(XLSX.write(book, { bookType, type: 'array' }), XLSX);
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['說明']]), '說明');
    assert.throws(read, /代號.*姓名/);
    const rows = [['代號', '姓名', '備註'], ['A001', '測試甲、測試乙', '不列印']];
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), '名冊');
    assert.deepEqual(read(), [['A001 測試甲、測試乙']]);
    book.Sheets['名冊'] = XLSX.utils.aoa_to_sheet([...rows, ['A002']]);
    assert.throws(read, /第 3 列/);
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), '副本');
    assert.throws(read, /只有一張/);
  }
});

test('column mapping can skip a header and emits paired labels in row order', () => {
  const labels = mapRowsToLabels(
    [
      ['左欄', '右欄'],
      ['王小明', '林美玲'],
      ['', '張雅婷']
    ],
    { leftColumn: 0, rightColumn: 1, hasHeader: true }
  );

  assert.deepEqual(labels, ['王小明', '林美玲', '張雅婷']);
});

test('pagination fills every page slot and keeps row-major label order', () => {
  const pages = paginateLabels(
    Array.from({ length: 27 }, (_, index) => `label-${index + 1}`),
    { columns: 2, rowsPerPage: 13 }
  );

  assert.equal(pages.length, 2);
  assert.equal(pages[0].length, 26);
  assert.equal(pages[1].length, 26);
  assert.equal(pages[0][25], 'label-26');
  assert.equal(pages[1][0], 'label-27');
  assert.equal(pages[1][25], '');
});

test('start slot leaves only the beginning of the first sheet blank', () => {
  const labels = Array.from({length: 27}, (_, i) => String(i + 1));
  const pages = paginateLabels(labels, {columns: 2, rowsPerPage: 13, startSlot: 25});
  assert.equal(pages.length, 2);
  assert.deepEqual(pages[0].slice(0, 24), Array(24).fill(''));
  assert.deepEqual(pages[0].slice(24), ['1', '2']);
  assert.equal(pages[1][0], '3');
  assert.equal(pages[1][24], '27');
  assert.deepEqual(paginateLabels([], {startSlot: 26}), []);
  assert.equal(paginateLabels(['A'], {columns: 2, rowsPerPage: 13, startSlot: 100})[0][25], 'A');
});

test('layout settings clamp to printable and calibration ranges', () => {
  assert.deepEqual(
    normalizeSettings({ columns: 99, rowsPerPage: 0, labelWidthMm: 4, offsetX: 30 }),
    {
      columns: 4,
      rowsPerPage: 1,
      labelWidthMm: 40,
      labelHeightMm: 22.8,
      offsetX: 10,
      offsetY: 0,
      offsetYLeft: 0,
      offsetYRight: 0,
      printLines: [],
      fontSize: 20
    }
  );
});
