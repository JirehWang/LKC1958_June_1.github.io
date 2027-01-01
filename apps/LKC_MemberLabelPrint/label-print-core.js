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
    offsetYLeft: 0,
    offsetYRight: 0,
    printLines: [],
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
      offsetYLeft: clampDecimal(settings.offsetYLeft, DEFAULT_SETTINGS.offsetYLeft, -10, 10),
      offsetYRight: clampDecimal(settings.offsetYRight, DEFAULT_SETTINGS.offsetYRight, -10, 10),
      printLines: Array.isArray(settings.printLines)
        ? [...new Set(settings.printLines.filter(line => typeof line === 'string' && /^[hv](?:[0-9]|1[0-9]|20)$/.test(line)))]
        : [],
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
      throw new Error('請選擇 XLS、XLSX、CSV、TSV 或 TXT 檔案。');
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

    const startSlot = clampInteger(layout.startSlot, 1, 1, pageCapacity);
    const positioned = [...Array(startSlot - 1).fill(''), ...labels];
    const pages = [];
    for (let offset = 0; offset < positioned.length; offset += pageCapacity) {
      const page = positioned.slice(offset, offset + pageCapacity);
      while (page.length < pageCapacity) page.push('');
      pages.push(page);
    }
    return pages;
  }

  function readMembers(data, XLSX) {
    if (!XLSX) throw new Error('無法載入 Excel 解析器，請重新整理頁面。');
    const book = XLSX.read(data, {type:'array', cellFormula:false, cellHTML:false});
    const value = cell => XLSX.utils.format_cell(cell).trim();
    const sheets = book.SheetNames.map(name => book.Sheets[name]).filter(sheet =>
      value(sheet.A1) === '代號' && value(sheet.B1) === '姓名');
    if (sheets.length !== 1) throw new Error('請確認只有一張工作表的 A1 為「代號」、B1 為「姓名」。');
    const sheet = sheets[0];
    const labels = [];
    for (const row of Object.keys(sheet).filter(key => /^[AB][1-9]\d*$/.test(key))
      .map(key => Number(key.slice(1))).filter(n => n > 1)
      .sort((a,b) => a-b).filter((n,i,rows) => rows[i-1] !== n)) {
      const code = value(sheet['A' + row]);
      const name = value(sheet['B' + row]);
      if (!code && !name) continue;
      if (!code || !name || sheet['A' + row].t === 'e' || sheet['B' + row].t === 'e') {
        throw new Error('第 ' + row + ' 列的代號或姓名缺漏或有錯誤，請修正後重新匯入。');
      }
      labels.push([code + ' ' + name]);
    }
    return labels;
  }

  return {
    readMembers,
    DEFAULT_SETTINGS,
    mapRowsToLabels,
    normalizeSettings,
    paginateLabels,
    parseDelimitedText,
    parseUploadText
  };
});
