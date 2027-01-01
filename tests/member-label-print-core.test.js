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

test('Excel files receive a clear format-pending message', () => {
  assert.throws(
    () => parseUploadText('binary placeholder', 'members.xls'),
    /Excel 欄位格式會依你提供的清單調整/
  );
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
      fontSize: 20
    }
  );
});
