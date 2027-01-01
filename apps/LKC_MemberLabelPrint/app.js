(function initializeMemberLabelPrint() {
  const Core = window.MemberLabelPrintCore;
  if (!Core) return;

  const SETTINGS_KEY = 'lkc.member-label-print.settings.v1';
  const els = {
    fileInput: document.getElementById('member-file'),
    dropzone: document.getElementById('dropzone'),
    uploadSummary: document.getElementById('upload-summary'),
    fileBadge: document.getElementById('file-badge'),
    fileName: document.getElementById('file-name'),
    fileCount: document.getElementById('file-count'),
    uploadMessage: document.getElementById('upload-message'),
    clearFile: document.getElementById('clear-file'),
    mappingPanel: document.getElementById('mapping-panel'),
    hasHeader: document.getElementById('has-header'),
    pairColumns: document.getElementById('pair-columns'),
    leftColumn: document.getElementById('left-column'),
    rightColumn: document.getElementById('right-column'),
    rightColumnField: document.getElementById('right-column-field'),
    dataPreview: document.getElementById('data-preview'),
    settings: {
      columns: document.getElementById('columns'),
      rowsPerPage: document.getElementById('rows-per-page'),
      labelWidthMm: document.getElementById('label-width'),
      labelHeightMm: document.getElementById('label-height'),
      offsetX: document.getElementById('offset-x'),
      offsetY: document.getElementById('offset-y'),
      offsetYLeft: document.getElementById('offset-y-left'),
      offsetYRight: document.getElementById('offset-y-right'),
      fontSize: document.getElementById('font-size')
    },
    resetSettings: document.getElementById('reset-settings'),
    settingsSaveStatus: document.getElementById('settings-save-status'),
    startSlot: document.getElementById('start-slot'),
    clearPrintLines: document.getElementById('clear-print-lines'),
    printButton: document.getElementById('print-button'),
    labelTotal: document.getElementById('label-total'),
    pageTotal: document.getElementById('page-total'),
    pageIndicator: document.getElementById('page-indicator'),
    previousPage: document.getElementById('previous-page'),
    nextPage: document.getElementById('next-page'),
    layoutWarning: document.getElementById('layout-warning'),
    screenPage: document.getElementById('screen-page'),
    printRoot: document.getElementById('print-root')
  };

  const state = {
    importedRows: [],
    fileName: '',
    labels: [],
    pages: [],
    currentPage: 0,
    startSlot: 1,
    settings: loadSettings()
  };

  function loadSettings() {
    try {
      const saved = window.localStorage.getItem(SETTINGS_KEY);
      return Core.normalizeSettings(saved ? JSON.parse(saved) : Core.DEFAULT_SETTINGS);
    } catch (_) {
      return Core.normalizeSettings(Core.DEFAULT_SETTINGS);
    }
  }

  function saveSettings() {
    try {
      window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings));
      if (els.settingsSaveStatus) els.settingsSaveStatus.textContent = '校正參數已自動儲存在這個瀏覽器。';
    } catch (_) {
      if (els.settingsSaveStatus) els.settingsSaveStatus.textContent = '無法儲存校正參數，關閉頁面後可能需要重新設定。';
    }
  }

  function setMessage(message, tone = '') {
    els.uploadMessage.textContent = message;
    els.uploadMessage.className = `message${tone ? ` is-${tone}` : ''}`;
  }

  function settingsFromInputs() {
    const raw = {};
    Object.entries(els.settings).forEach(([key, input]) => {
      if (input.type === 'checkbox') raw[key] = input.checked;
      else if (input.value !== '') raw[key] = input.value;
    });
    return Core.normalizeSettings({ ...state.settings, ...raw });
  }

  function syncSettingsInputs() {
    Object.entries(els.settings).forEach(([key, input]) => {
      if (input.type === 'checkbox') input.checked = state.settings[key];
      else input.value = String(state.settings[key]);
    });
  }

  function applySettings(syncInputs = false) {
    state.settings = settingsFromInputs();
    if (syncInputs) syncSettingsInputs();
    saveSettings();
    render();
  }

  function updateColumnOptions() {
    const maxColumns = Math.max(1, ...state.importedRows.map(row => row.length));
    const headerRow = state.importedRows[0] || [];
    const makeOption = index => {
      const title = String(headerRow[index] || '').trim();
      return `${index + 1} 欄${title ? ` · ${title}` : ''}`;
    };

    [els.leftColumn, els.rightColumn].forEach(select => {
      const priorValue = Number(select.value);
      select.replaceChildren();
      for (let index = 0; index < maxColumns; index += 1) {
        const option = document.createElement('option');
        option.value = String(index);
        option.textContent = makeOption(index);
        select.appendChild(option);
      }
      select.value = String(Number.isInteger(priorValue) && priorValue < maxColumns ? priorValue : 0);
    });

    if (maxColumns > 1) {
      els.rightColumn.value = '1';
      els.pairColumns.disabled = false;
      els.pairColumns.checked = false;
      els.rightColumnField.hidden = false;
    } else {
      els.pairColumns.checked = false;
      els.pairColumns.disabled = true;
      els.rightColumnField.hidden = true;
    }

    els.mappingPanel.hidden = false;
  }

  function getLabels() {
    const paired = els.pairColumns.checked && state.importedRows.some(row => row.length > 1);
    return Core.mapRowsToLabels(state.importedRows, {
      leftColumn: Number(els.leftColumn.value) || 0,
      rightColumn: paired ? Number(els.rightColumn.value) : null,
      hasHeader: els.hasHeader.checked
    });
  }

  function getGeometryWarning() {
    const width = state.settings.columns * state.settings.labelWidthMm;
    const height = state.settings.rowsPerPage * state.settings.labelHeightMm;
    if (width > 210 || height > 297) {
      return `標籤格線目前是 ${width.toFixed(1)} × ${height.toFixed(1)} mm，超出 A4 範圍。請調整每格寬高或每頁列欄數。`;
    }
    return '';
  }

  function makePageTable(pageLabels, page) {
    const table = document.createElement('table');
    table.className = 'label-table';
    const {columns, rowsPerPage, labelWidthMm, labelHeightMm, offsetX, offsetY} = state.settings;
    // Excel 總清單 B1:C13 的列高，以 1/20 pt 計。
    const heights = rowsPerPage === 13
      ? [963,1353,1359,1359,1359,1359,1359,1359,1302,1359,1302,1302,963]
        .map(h => h * 25.4 / 1440 * labelHeightMm / 22.8)
      : Array(rowsPerPage).fill(labelHeightMm);
    table.style.width = columns * labelWidthMm + 'mm';
    table.style.height = heights.reduce((a,b) => a+b) + 'mm';
    table.style.setProperty('--text-offset-x', offsetX + 'mm');
    table.style.setProperty('--text-offset-y', offsetY + 'mm');
    table.style.setProperty('--column-width', 100 / columns + '%');
    const body = document.createElement('tbody');
    const capacity = state.settings.columns * state.settings.rowsPerPage;

    for (let rowIndex = 0; rowIndex < state.settings.rowsPerPage; rowIndex += 1) {
      const row = document.createElement('tr');
      row.style.height = heights[rowIndex] + 'mm';
      for (let columnIndex = 0; columnIndex < state.settings.columns; columnIndex += 1) {
        const cellIndex = rowIndex * state.settings.columns + columnIndex;
        const cell = document.createElement('td');
        const columnOffset = columnIndex === 0 ? state.settings.offsetYLeft : columnIndex === 1 ? state.settings.offsetYRight : 0;
        cell.style.setProperty('--text-offset-y', (offsetY + columnOffset) + 'mm');
        cell.dataset.verticalOffset = String(offsetY + columnOffset);
        const text = String(pageLabels[cellIndex] || '');
        cell.setAttribute('aria-label', text || '空白標籤');
        if (text) {
          const textElement = document.createElement('span');
          textElement.className = 'label-text';
          textElement.textContent = text;
          textElement.dataset.baseFontSize = String(state.settings.fontSize);
          cell.appendChild(textElement);
        }
        row.appendChild(cell);
      }
      body.appendChild(row);
    }

    table.appendChild(body);
    page.dataset.capacity = String(capacity);
    page.appendChild(table);
  }

  function fitTextElements() {
    let failures = 0;
    const {offsetX, offsetY, fontSize} = state.settings;
    for (const span of els.printRoot.querySelectorAll('.label-text')) {
      const cell = span.parentElement;
      const width = cell.clientWidth - (4 + 2 * Math.abs(offsetX)) * 96 / 25.4;
      const height = cell.clientHeight - (2 + 2 * Math.abs(Number(cell.dataset.verticalOffset) || 0)) * 96 / 25.4;
      span.style.width = Math.max(1, width) + 'px';
      let size = fontSize;
      while (true) {
        span.style.fontSize = size + 'pt';
        if (span.scrollWidth <= width + 0.51 && span.scrollHeight <= height) break;
        if (size <= 8) {
          cell.classList.add('has-overflow');
          failures++;
          break;
        }
        size = Math.max(8, size - 0.5);
      }
    }
    return failures;
  }

  function setPageNavigation() {
    const total = state.pages.length;
    els.labelTotal.textContent = String(state.labels.length);
    els.pageTotal.textContent = String(total);
    if (!total) {
      els.pageIndicator.textContent = '尚無頁面';
      els.previousPage.disabled = true;
      els.nextPage.disabled = true;
      return;
    }
    state.currentPage = Math.min(state.currentPage, total - 1);
    els.pageIndicator.textContent = `第 ${state.currentPage + 1} / ${total} 頁`;
    els.previousPage.disabled = state.currentPage === 0;
    els.nextPage.disabled = state.currentPage >= total - 1;
  }

  function createGuides(page, printable) {
    const guides = document.createElement('div');
    guides.className = printable ? 'label-guides label-guides-print' : 'label-guides label-guides-select';
    const { columns, rowsPerPage } = state.settings;
    guides.style.width = page.querySelector('table').style.width;
    guides.style.height = rowsPerPage === 13 ? '100%' : page.querySelector('table').style.height;
    for (const [axis, count] of [['h', rowsPerPage], ['v', columns]]) {
      for (let i = 0; i <= count; i++) {
        const key = axis + i;
        const line = document.createElement(printable ? 'div' : 'button');
        line.className = 'guide-line guide-' + axis;
        line.dataset.line = key;
        if (!printable) {
          line.type = 'button';
          line.setAttribute('aria-label', (axis === 'h' ? '橫線 ' : '直線 ') + (i + 1));
          line.setAttribute('aria-pressed', String(state.settings.printLines.includes(key)));
        }
        line.classList.toggle('is-selected', state.settings.printLines.includes(key));
        line.style[axis === 'h' ? 'top' : 'left'] = (i * 100 / count) + '%';
        guides.appendChild(line);
      }
    }
    if (!printable) {
      let dragging = false;
      let select = false;
      const visited = new Set();
      function mark(line) {
        if (!line || !line.dataset.line || visited.has(line.dataset.line)) return;
        visited.add(line.dataset.line);
        const lines = new Set(state.settings.printLines);
        if (select) lines.add(line.dataset.line); else lines.delete(line.dataset.line);
        state.settings.printLines = [...lines];
        line.classList.toggle('is-selected', select);
        line.setAttribute('aria-pressed', String(select));
      }
      guides.addEventListener('pointerdown', event => {
        const line = event.target.closest('.guide-line');
        if (!line) return;
        event.preventDefault();
        dragging = true;
        select = !state.settings.printLines.includes(line.dataset.line);
        visited.clear();
        guides.setPointerCapture(event.pointerId);
        mark(line);
      });
      guides.addEventListener('pointermove', event => {
        if (!dragging) return;
        const line = document.elementFromPoint(event.clientX, event.clientY)?.closest('.guide-line');
        if (line && guides.contains(line)) mark(line);
      });
      function finish() {
        if (!dragging) return;
        dragging = false;
        saveSettings();
        render();
      }
      guides.addEventListener('pointerup', finish);
      guides.addEventListener('pointercancel', finish);
      guides.addEventListener('click', event => {
        if (event.detail !== 0) return;
        const line = event.target.closest('.guide-line');
        if (!line) return;
        visited.clear();
        select = !state.settings.printLines.includes(line.dataset.line);
        mark(line);
        saveSettings();
        render();
      });
    }
    return guides;
  }

  function renderPrintPages() {
    els.printRoot.replaceChildren();
    state.pages.forEach((pageLabels, pageIndex) => {
      const page = document.createElement('section');
      page.className = 'print-page';
      page.setAttribute('aria-label', `第 ${pageIndex + 1} 頁`);
      makePageTable(pageLabels, page);
      page.appendChild(createGuides(page, true));
      els.printRoot.appendChild(page);
    });
  }

  function renderScreenPage() {
    const target = els.screenPage;
    target.replaceChildren();
    const source = els.printRoot.children[state.currentPage];
    target.classList.toggle('has-content', Boolean(source));
    if (!source) return;
    const preview = source.cloneNode(true);
    // 只在預覽副本疊加等高刀模線，保留原表格的列印補償。
    preview.querySelector('.label-guides-print')?.remove();
    preview.appendChild(createGuides(preview, false));
    preview.style.transformOrigin = 'top left';
    preview.style.transform = 'scale(' + target.clientWidth / source.getBoundingClientRect().width + ')';
    target.appendChild(preview);
  }

  function render() {
    sample.hidden = Boolean(state.importedRows.length);
    els.rightColumnField.hidden = !els.pairColumns.checked;
    const capacity = state.settings.columns * state.settings.rowsPerPage;
    state.startSlot = Math.max(1, Math.min(capacity, state.startSlot));
    els.startSlot.replaceChildren();
    for (let index = 0; index < capacity; index++) {
      const option = document.createElement('option');
      const column = index % state.settings.columns;
      const columnName = state.settings.columns === 2 ? (column === 0 ? '左' : '右') : '第 ' + (column + 1) + ' 欄';
      option.value = String(index + 1);
      option.textContent = '第 ' + (index + 1) + ' 格（第 ' + (Math.floor(index / state.settings.columns) + 1) + ' 排' + columnName + '）';
      els.startSlot.appendChild(option);
    }
    els.startSlot.value = String(state.startSlot);
    state.pages = Core.paginateLabels(state.labels, { ...state.settings, startSlot: state.startSlot });
    state.currentPage = Math.min(state.currentPage, Math.max(0, state.pages.length - 1));
    setPageNavigation();
    renderPrintPages();
    const failures = fitTextElements();
    const warning = getGeometryWarning() || (failures ? failures + ' 格空間不足，請減少偏移、縮短文字或加大格子。' : '');
    els.layoutWarning.hidden = !warning;
    els.layoutWarning.textContent = warning;
    els.printButton.disabled = !state.labels.length || Boolean(warning);
    document.body.classList.toggle('invalid', Boolean(warning));
    renderScreenPage();

    if (state.importedRows.length) {
      els.dataPreview.innerHTML = '';
      const dataRows = state.importedRows.slice(els.hasHeader.checked ? 1 : 0).filter(row => row.some(value => String(value).trim()));
      const sample = dataRows[0] || [];
      const preview = document.createElement('span');
      preview.textContent = sample.slice(0, 3).map(value => String(value).trim()).filter(Boolean).join('　·　');
      els.dataPreview.appendChild(preview);
      els.fileCount.textContent = `${state.labels.length} 張標籤 · ${state.pages.length} 頁`;
    }

  }

  new ResizeObserver(renderScreenPage).observe(els.screenPage);
  const sample = document.getElementById('sample');
  sample.onclick = () => importFile(new File([Array.from({length:26}, (_,i) =>
    '校正 ' + String(i+1).padStart(2,'0')).join('\n')], '校正試印.txt'));

  function rebuildLabels() {
    state.labels = state.importedRows.length ? getLabels() : [];
    state.currentPage = 0;
    render();
  }

  async function importFile(file) {
    if (!file) return;
    try {
      const excel = /\.xlsx?$/i.test(file.name);
      const rows = excel
        ? Core.readMembers(await file.arrayBuffer(), window.XLSX)
        : Core.parseUploadText(await file.text(), file.name);
      if (!rows.length) throw new Error('檔案裡沒有可列印的內容。');

      state.importedRows = rows;
      state.startSlot = 1;
      state.fileName = file.name;
      const extension = file.name.toLowerCase().split('.').pop();
      els.hasHeader.checked = !excel && /^(姓名|編號|名稱|左欄|name)$/i.test(rows[0][0].trim());
      els.fileName.textContent = file.name;
      els.fileBadge.textContent = extension.toUpperCase();
      els.uploadSummary.hidden = false;
      els.fileCount.textContent = `${rows.length} 列資料`;
      updateColumnOptions();
      els.mappingPanel.hidden = excel;
      setMessage(excel ? '已依原順序合併代號和姓名，請確認預覽。' : '檔案已在本機讀取。請確認欄位對應，再查看列印預覽。', 'success');
      rebuildLabels();
    } catch (error) {
      state.importedRows = [];
      state.fileName = '';
      els.uploadSummary.hidden = true;
      els.mappingPanel.hidden = true;
      rebuildLabels();
      setMessage(error instanceof Error ? error.message : '無法讀取檔案。', 'error');
    } finally {
      els.fileInput.value = '';
    }
  }

  function clearFile() {
    state.importedRows = [];
    state.fileName = '';
    state.labels = [];
    state.currentPage = 0;
    els.uploadSummary.hidden = true;
    els.mappingPanel.hidden = true;
    els.dataPreview.replaceChildren();
    els.leftColumn.replaceChildren();
    els.rightColumn.replaceChildren();
    els.fileName.textContent = '';
    setMessage('名單已清除。');
    render();
  }

  els.fileInput.addEventListener('change', event => importFile(event.target.files[0]));
  els.clearFile.addEventListener('click', clearFile);
  els.startSlot.addEventListener('change', () => {
    state.startSlot = Number(els.startSlot.value) || 1;
    state.currentPage = 0;
    render();
  });
  els.dropzone.addEventListener('dragover', event => {
    event.preventDefault();
    els.dropzone.classList.add('is-dragging');
  });
  ['dragleave', 'drop'].forEach(type => {
    els.dropzone.addEventListener(type, event => {
      event.preventDefault();
      els.dropzone.classList.remove('is-dragging');
    });
  });
  els.dropzone.addEventListener('drop', event => importFile(event.dataTransfer.files[0]));

  [els.hasHeader, els.pairColumns, els.leftColumn, els.rightColumn].forEach(control => {
    control.addEventListener('change', rebuildLabels);
  });
  Object.values(els.settings).forEach(input => {
    input.addEventListener('input', () => {
      if (input.value === '') return;
      applySettings();
    });
    input.addEventListener('change', () => applySettings(true));
  });

  els.resetSettings.addEventListener('click', () => {
    state.settings = Core.normalizeSettings(Core.DEFAULT_SETTINGS);
    syncSettingsInputs();
    saveSettings();
    render();
  });
  els.clearPrintLines.addEventListener('click', () => {
    state.settings.printLines = [];
    saveSettings();
    render();
  });
  els.previousPage.addEventListener('click', () => {
    state.currentPage = Math.max(0, state.currentPage - 1);
    setPageNavigation();
    renderScreenPage();

  });
  els.nextPage.addEventListener('click', () => {
    state.currentPage = Math.min(state.pages.length - 1, state.currentPage + 1);
    setPageNavigation();
    renderScreenPage();

  });
  els.printButton.addEventListener('click', () => window.print());

  syncSettingsInputs();
  render();
})();
