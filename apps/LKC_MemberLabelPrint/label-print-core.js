(function exposeLabelPrintCore(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.MemberLabelPrintCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function createLabelPrintCore() {
  const DEFAULT_SETTINGS = Object.freeze({
    columns: 2,
    rowsPerPage: 13,
    labelWidthMm: 85,
    labelHeightMm: 22.8,
    offsetX: 0,
    offsetY: 0,
    fontSize: 20
  });

  function finiteNumber(value, fallback) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  function clampInteger(value, fallback, min, max) {
    return Math.min(max, Math.max(min, Math.round(finiteNumber(value, fallback))));
  }

  function clampDecimal(value, fallback, min, max) {
    const parsed = Math.min(max, Math.max(min, finiteNumber(value, fallback)));
    return Math.round(parsed * 10) / 10;
  }

  function normalizeSettings(settings = {}) {
    return {
      columns: clampInteger(settings.columns, DEFAULT_SETTINGS.columns, 1, 4),
      rowsPerPage: clampInteger(settings.rowsPerPage, DEFAULT_SETTINGS.rowsPerPage, 1, 20),
      labelWidthMm: clampDecimal(settings.labelWidthMm, DEFAULT_SETTINGS.labelWidthMm, 40, 100),
      labelHeightMm: clampDecimal(settings.labelHeightMm, DEFAULT_SETTINGS.labelHeightMm, 10, 40),
      offsetX: clampDecimal(settings.offsetX, DEFAULT_SETTINGS.offsetX, -10, 10),
      offsetY: clampDecimal(settings.offsetY, DEFAULT_SETTINGS.offsetY, -10, 10),
      fontSize: clampDecimal(settings.fontSize, DEFAULT_SETTINGS.fontSize, 10, 24)
    };
  }

  function parseDelimitedText(text, delimiter = ',') {
    const source = String(text ?? '').replace(/^\uFEFF/, '');
    if (!source.trim()) return [];

    const rows = [];
    let row = [];
    let value = '';
    let inQuotes = false;

    for (let index = 0; index < source.length; index += 1) {
      const character = source[index];
      const nextCharacter = source[index + 1];

      if (character === '"') {
        if (inQuotes && nextCharacter === '"') {
          value += '"';
          index += 1;
        } else {
          inQuotes = !inQuotes;
        }
        continue;
      }

      if (!inQuotes && character === delimiter) {
        row.push(value);
        value = '';
        continue;
      }

      if (character === '\r' || character === '\n') {
        if (inQuotes) {
          value += '\n';
          if (character === '\r' && nextCharacter === '\n') index += 1;
          continue;
        }

        row.push(value);
        if (row.some(cell => String(cell).trim())) rows.push(row);
        row = [];
        value = '';
        if (character === '\r' && nextCharacter === '\n') index += 1;
        continue;
      }

      value += character;
    }

    if (inQuotes) throw new Error('CSV 引號未成對，請檢查檔案內容。');

    row.push(value);
    if (row.some(cell => String(cell).trim())) rows.push(row);
    return rows;
  }

  function parseUploadText(text, fileName = 'list.txt') {
    const extension = String(fileName).toLowerCase().split('.').pop();
    const source = String(text ?? '').replace(/^\uFEFF/, '');

    if (extension === 'csv') return parseDelimitedText(source, ',');
    if (extension === 'tsv') return parseDelimitedText(source, '\t');
    if (extension !== 'txt') {
      throw new Error('目前支援 CSV、TSV、TXT。Excel 欄位格式會依你提供的清單調整。');
    }

    if (source.split(/\r?\n/).some(line => line.includes('\t'))) {
      return parseDelimitedText(source, '\t');
    }

    return source
      .split(/\r\n|\n|\r/)
      .map(line => line.trim())
      .filter(Boolean)
      .map(line => [line]);
  }

  function mapRowsToLabels(rows, options = {}) {
    const startIndex = options.hasHeader ? 1 : 0;
    const leftColumn = Math.max(0, Number(options.leftColumn) || 0);
    const rightColumn = options.rightColumn === null || options.rightColumn === undefined
      ? null
      : Math.max(0, Number(options.rightColumn) || 0);
    const labels = [];

    rows.slice(startIndex).forEach(row => {
      const left = String(row[leftColumn] ?? '').trim();
      const right = rightColumn === null || rightColumn === leftColumn
        ? ''
        : String(row[rightColumn] ?? '').trim();
      if (left) labels.push(left);
      if (right) labels.push(right);
    });

    return labels;
  }

  function paginateLabels(labels, layout = {}) {
    const columns = clampInteger(layout.columns, DEFAULT_SETTINGS.columns, 1, 4);
    const rowsPerPage = clampInteger(layout.rowsPerPage, DEFAULT_SETTINGS.rowsPerPage, 1, 20);
    const pageCapacity = columns * rowsPerPage;
    if (!labels.length) return [];

    const pages = [];
    for (let offset = 0; offset < labels.length; offset += pageCapacity) {
      const page = labels.slice(offset, offset + pageCapacity);
      while (page.length < pageCapacity) page.push('');
      pages.push(page);
    }
    return pages;
  }

  return {
    DEFAULT_SETTINGS,
    mapRowsToLabels,
    normalizeSettings,
    paginateLabels,
    parseDelimitedText,
    parseUploadText
  };
});
