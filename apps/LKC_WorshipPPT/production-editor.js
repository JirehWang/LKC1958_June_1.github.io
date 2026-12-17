(function() {
  const previousEditor = editor;
  const profile = window.activeWorshipTemplateProfile || {};
  const generatedIds = new Set(Array.isArray(profile.bibleSections)
    ? profile.bibleSections.map(item => item.sectionId)
    : ['call', 'scripture', 'verse']);
  const defaultLibrarySections = [
    ['pre-hymn-1', 'hymn'],
    ['pre-hymn-2', 'hymn'],
    ['hymn-1', 'hymn'],
    ['hymn-2', 'hymn'],
    ['response', 'response'],
    ['prayer-song', 'hymn'],
    ['offering', 'hymn'],
    ['doxology', 'hymn'],
    ['amen', 'hymn']
  ];
  const librarySectionKinds = new Map(Array.isArray(profile.librarySections)
    ? profile.librarySections
    : defaultLibrarySections);
  const portIds = new Set(librarySectionKinds.keys());
  const hymnOpacityIds = new Set(window.hymnOpacitySectionIds || []);

  editor = function() {
    if (!generatedIds.has(active) && !portIds.has(active)) return previousEditor();
    const item = model[active];
    const form = document.getElementById('editor-form');
    const sourceLabel = generatedIds.has(active) ? '行事曆輸入值（經文範圍）' : '行事曆輸入值（資料庫索引）';
    const activeLibraryKind = librarySectionKinds.get(active);
    const note = generatedIds.has(active)
      ? `此值只作為經文查詢條件；投影片內容由${Array.isArray(profile.bibleVersions) && profile.bibleVersions.length > 1 ? '台語／華語' : '台語'}聖經資料產生器建立。`
      : '此值只作為資料庫索引；按下方按鈕後會從雲端下載並解析原始 PPTX。';
    form.innerHTML = `<div class="inline-note">${note}</div>${field(sourceLabel, 'sourceValue', item.sourceValue || '')}`;
    let bibleCheckOutput = null;
    if (generatedIds.has(active)) {
      form.insertAdjacentHTML('beforeend', '<button type="button" class="button" id="regenerate-section">依輸入值重新產生</button>');
      const checkField = document.createElement('div');
      checkField.className = 'field bible-check-field';
      const checkLabel = document.createElement('strong');
      checkLabel.textContent = '經節確認';
      bibleCheckOutput = document.createElement('div');
      bibleCheckOutput.className = 'inline-note';
      bibleCheckOutput.setAttribute('role', 'status');
      bibleCheckOutput.setAttribute('aria-live', 'polite');
      bibleCheckOutput.style.whiteSpace = 'pre-line';
      const checkLabels = {
        verified: '核對完整',
        partial: '經節不完整',
        missing: '沒有查到經節',
        error: '查詢失敗',
        unverified: '需要人工確認'
      };
      const checks = Array.isArray(item.bibleChecks) ? item.bibleChecks : [];
      bibleCheckOutput.textContent = checks.length
        ? checks.map(check => `${check.languageLabel || check.version || '聖經'}｜${check.reference || item.sourceValue || '經文範圍'}：${checkLabels[check.status] || check.status}${check.message ? `；${check.message}` : ''}`).join('\n')
        : (item.sourceValue ? '尚未執行核對，請依輸入值重新產生。' : '尚未輸入經文範圍。');
      checkField.append(checkLabel, bibleCheckOutput);
      form.appendChild(checkField);
    } else {
      const libraryButtonLabel = activeLibraryKind === 'hymn'
        ? '同步聖詩索引並載入'
        : activeLibraryKind === 'response'
          ? '同步啟應文索引並載入'
          : '載入雲端 PPT 資料庫';
      form.insertAdjacentHTML('beforeend', `<button type="button" class="button" id="load-library-section">${libraryButtonLabel}</button>${item.libraryError ? `<p class="inline-note">${item.libraryError}</p>` : ''}`);
      if (active !== 'response') form.insertAdjacentHTML('beforeend', `<label class="field"><span>聖詩頁白色色塊透明度</span><div class="range-wrap"><input id="library-image-opacity" type="range" min="40" max="80" value="${item.opacity || 60}"><output class="range-value">${item.opacity || 60}%</output></div><small>數值越高，背景越淡。調整後會自動記住，下次開啟沿用。</small></label>`);
    }
    form.querySelector('[data-key="sourceValue"]').addEventListener('input', event => {
      item.sourceValue = event.target.value;
      if (generatedIds.has(active)) {
        item.bibleChecks = [];
        item.bibleErrors = [];
        item.pptPages = [];
        if (bibleCheckOutput) bibleCheckOutput.textContent = '輸入值已變更，尚未重新查詢。';
        if (typeof preview === 'function') preview();
      }
    });
    const regenerate = document.getElementById('regenerate-section');
    if (regenerate) regenerate.onclick = async () => {
      try {
        regenerate.disabled = true;
        status('正在依輸入值產生投影片…');
        await window.generateCalendarContent();
        render();
        status('已重新產生投影片內容');
      } catch (error) {
        status(`內容產生失敗：${error.message}`);
      } finally {
        regenerate.disabled = false;
      }
    };
    const loadLibrary = document.getElementById('load-library-section');
    if (loadLibrary) loadLibrary.onclick = async () => {
      const sectionId = active;
      let syncSummary = '';
      try {
        loadLibrary.disabled = true;
        let syncResult = null;
        if (['hymn', 'response'].includes(activeLibraryKind)) {
          const libraryKindLabel = activeLibraryKind === 'hymn' ? '聖詩' : '啟應文';
          status(`正在掃描並同步${libraryKindLabel}索引…`);
          try {
            const syncIndex = typeof window.syncPptLibraryIndex === 'function'
              ? number => window.syncPptLibraryIndex(activeLibraryKind, number)
              : activeLibraryKind === 'hymn' && typeof window.syncHymnLibraryIndex === 'function'
                ? number => window.syncHymnLibraryIndex(number)
                : null;
            if (!syncIndex) throw new Error(`${libraryKindLabel}索引同步介面尚未載入`);
            syncResult = await syncIndex(item.sourceValue);
            if (typeof window.reloadPptLibraryKind === 'function') {
              const primaryNumber = String(item.sourceValue || '').trim();
              const extraNumbers = Array.from(new Set(
                Array.from(librarySectionKinds.entries())
                  .filter(([id, kind]) => id !== sectionId && kind === activeLibraryKind)
                  .map(([id]) => model[id])
                  .filter(other => other && String(other.sourceValue || '').trim()
                    && String(other.sourceValue || '').trim() !== primaryNumber
                    && (!Array.isArray(other.pptPages) || !other.pptPages.length))
                  .map(other => String(other.sourceValue || '').trim())
              ));
              for (const extraNumber of extraNumbers) {
                const extraResult = await syncIndex(extraNumber);
                if (extraResult && syncResult) {
                  syncResult = {
                    ...syncResult,
                    inserted: (syncResult.inserted || 0) + (extraResult.inserted || 0),
                    updated: (syncResult.updated || 0) + (extraResult.updated || 0),
                    unchanged: (syncResult.unchanged || 0) + (extraResult.unchanged || 0),
                    cooldown: Boolean(syncResult.cooldown && (extraResult.cooldown || extraResult.status === 'COOLDOWN'))
                  };
                }
              }
            }
          } catch (error) {
            // Still read the index: the sync may have committed before timing out.
            syncSummary = `索引同步未能確認：${error.message}；`;
          }
          if (syncResult) {
            const reusedResult = syncResult.cooldown || syncResult.status === 'COOLDOWN';
            syncSummary = `${reusedResult ? '沿用上次同步結果；' : ''}索引新增 ${syncResult.inserted || 0}、更新 ${syncResult.updated || 0}、未變更 ${syncResult.unchanged || 0}；`;
          }
        }
        status(`${syncSummary}正在下載並解析雲端 PPTX…`);
        const result = typeof window.reloadPptLibraryKind === 'function'
          ? await window.reloadPptLibraryKind(activeLibraryKind, sectionId)
          : await window.reloadCurrentPptLibrarySection(sectionId);
        if (result && ['missing', 'error'].includes(result.state)) {
          status(`${syncSummary}${result.message}`);
          return;
        }
        if (!result || result.state === 'empty') {
          status(`${syncSummary}請輸入要載入的${activeLibraryKind === 'hymn' ? '聖詩' : '啟應文'}編號`);
          return;
        }
        status(`${syncSummary}已載入 ${result && result.pageCount || 0} 頁`);
      } catch (error) {
        status(`${syncSummary}資料庫載入失敗：${error.message}`);
      } finally {
        loadLibrary.disabled = false;
      }
    };
    const imageOpacity = document.getElementById('library-image-opacity');
    if (imageOpacity) imageOpacity.oninput = event => {
      window.TaiwaneseWorshipSlideProduction.applyHymnOpacity(model, window.hymnOpacitySectionIds, active, Number(event.target.value), hymnOpacityIds.has(active) && window.isHymnOpacitySyncEnabled());
      window.rememberHymnOpacity();
      imageOpacity.nextElementSibling.textContent = `${item.opacity}%`;
      preview();
    };
  };
  render();
})();
