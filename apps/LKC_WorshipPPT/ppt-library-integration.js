(function() {
  const library = window.TaiwaneseWorshipPptxLibrary;
  const fileCache = new Map();
  let indexPromise = null;
  let gasIndexPromise = null;
  let fileLoadQueue = Promise.resolve();
  const PPT_MAX_ATTEMPTS = 2;
  const PPT_RETRY_DELAY_MS = 1500;

  function isRetryablePptError(error) {
    if (!error) return false;
    if (['TIMEOUT', 'GAS_TIMEOUT', 'INVALID_RESPONSE', 'GAS_HTML_ERROR'].includes(error.type)) return true;
    const message = String(error.message || error).toLowerCase();
    return /逾時|timeout|timed out|failed to fetch|network|(?:^|[^a-z])load failed|無法連線|not valid json|gas|html/.test(message);
  }

  function waitForPptRetry() {
    const configuredDelay = Number(window.LKC_PPT_RETRY_DELAY_MS);
    const delay = Number.isFinite(configuredDelay) && configuredDelay >= 0
      ? configuredDelay
      : PPT_RETRY_DELAY_MS;
    if (!delay) return Promise.resolve();
    return new Promise(resolve => setTimeout(resolve, delay));
  }

  function extractIndexRows(result) {
    if (Array.isArray(result)) return result;
    if (!result || typeof result !== 'object') return null;

    const candidates = [result.data, result.records, result.entries, result.items, result.rows, result.index];
    for (const candidate of candidates) {
      if (Array.isArray(candidate)) return candidate;
      if (!candidate || typeof candidate !== 'object') continue;
      for (const nestedKey of ['entries', 'items', 'rows', 'records', 'index']) {
        if (Array.isArray(candidate[nestedKey])) return candidate[nestedKey];
      }
      const grouped = ['hymn', 'response']
        .flatMap(kind => Array.isArray(candidate[kind]) ? candidate[kind] : []);
      if (grouped.length) return grouped;
    }
    return null;
  }

  function normalizeIndexEntry(entry) {
    const source = entry && typeof entry === 'object' ? entry : {};
    const fileName = String(source.fileName || source.file_name || source.name || '').trim();
    const fileId = source.fileId || source.file_id || source.gasFileId || source.gas_file_id || source.id;
    let kind = String(source.kind || '').trim().toLowerCase();
    if (!['hymn', 'response'].includes(kind)) {
      const declaredType = String(source.type || '').trim().toLowerCase();
      kind = ['hymn', 'response'].includes(declaredType) ? declaredType : '';
    }
    let number = String(source.number || source.no || source.songNumber || source.song_number || '').trim();
    if ((!kind || !number) && library.parseLibraryFilename && fileName) {
      for (const candidateKind of ['hymn', 'response']) {
        const parsed = library.parseLibraryFilename(fileName, candidateKind);
        if (parsed) {
          kind = kind || parsed.kind;
          number = number || parsed.number;
          break;
        }
      }
    }
    if (!fileId || !kind || !number) return null;
    return {
      fileId: String(fileId),
      kind,
      number,
      title: String(source.title || source.displayName || '').trim(),
      fileName
    };
  }

  async function downloadAndRasterize(entry) {
    let lastError;
    for (let attempt = 1; attempt <= PPT_MAX_ATTEMPTS; attempt += 1) {
      try {
        const pages = await library.downloadAndParse(entry, window.JSZip, window.worshipReadAPI);
        if (!Array.isArray(pages) || !pages.length) {
          throw new Error('PPTX 沒有可用的投影片');
        }
        const nativeExport = entry.kind === 'hymn' || entry.kind === 'response';
        let previewPages;
        try {
          previewPages = await library.rasterizeImportedPages(pages);
        } catch (error) {
          if (!nativeExport) throw error;
          // Preview support must not prevent exporting a valid original deck.
          previewPages = pages.map(page => ({ ...page, previewError: String(error.message || error) }));
        }
        return previewPages.map(page => ({ ...page, nativeExport }));
      } catch (error) {
        lastError = error;
        if (attempt >= PPT_MAX_ATTEMPTS || !isRetryablePptError(error)) throw error;
        await waitForPptRetry();
      }
    }
    throw lastError;
  }

  async function fetchNormalizedIndex(bypassSupabase) {
    const payload = bypassSupabase ? { bypassSupabase: true } : {};
    const result = await window.worshipReadAPI('cal_getPptLibraryIndex', payload);
    const rows = extractIndexRows(result);
    if (!rows) throw new Error('PPT 資料庫索引格式不正確');
    return rows.map(normalizeIndexEntry).filter(Boolean);
  }

  async function getIndex(options = {}) {
    if (options.bypassSupabase) {
      if (!gasIndexPromise) {
        const request = fetchNormalizedIndex(true).catch(error => {
          if (gasIndexPromise === request) gasIndexPromise = null;
          throw error;
        });
        gasIndexPromise = request;
      }
      return gasIndexPromise;
    }
    if (!indexPromise) {
      const request = fetchNormalizedIndex(false).catch(error => {
        if (indexPromise === request) indexPromise = null;
        throw error;
      });
      indexPromise = request;
    }
    return indexPromise;
  }

  function pagesForEntry(entry) {
    if (!fileCache.has(entry.fileId)) {
      const loadPromise = fileLoadQueue.then(() => downloadAndRasterize(entry)).catch(error => {
        fileCache.delete(entry.fileId);
        throw error;
      });
      fileLoadQueue = loadPromise.catch(() => undefined);
      fileCache.set(entry.fileId, loadPromise);
    }
    return fileCache.get(entry.fileId);
  }

  async function loadExternalPresentationSource(source) {
    if (!source || !source.id || !source.fileId) throw new Error('固定簡報來源設定不完整');
    const pages = await pagesForEntry({
      id: source.id,
      kind: 'external-presentation',
      title: source.title || '',
      fileId: source.fileId,
      sourceUrl: source.sourceUrl || ''
    });
    const mappings = Array.isArray(source.mappings) ? source.mappings : [];
    const prepared = mappings.map(mapping => {
      const item = model[mapping.sectionId];
      if (!item) throw new Error(`固定簡報找不到流程段落：${mapping.sectionId}`);
      const pageIndexes = Array.isArray(mapping.pageIndexes) ? mapping.pageIndexes : [];
      const selectedPages = pageIndexes.map(index => pages[index]);
      if (!selectedPages.length || selectedPages.some(page => !page)) {
        throw new Error(`${source.title || source.id} 的投影片頁碼設定不正確`);
      }
      return { mapping, item, selectedPages };
    });

    prepared.forEach(({ mapping, item, selectedPages }) => {
      item.pptPages = selectedPages.map((page, index) => ({
        ...page,
        id: `${mapping.sectionId}:${index + 1}`
      }));
      item.externalSourceId = source.id;
      item.externalSourceFileId = source.fileId;
      item.externalSourceUrl = source.sourceUrl || '';
      item.libraryError = '';
    });
    return {
      sourceId: source.id,
      fileId: source.fileId,
      sectionIds: prepared.map(({ mapping }) => mapping.sectionId)
    };
  }

  async function loadSection(sectionId, kind, entries) {
    const item = model[sectionId];
    const profile = window.activeWorshipTemplateProfile || {};
    if (item && (profile.hymnTitleSectionIds || []).includes(sectionId)) {
      item.includeSectionTitle = true;
    }
    const number = library.normalizeLibraryNumber(item && item.sourceValue);
    if (!item) return { sectionId, state: 'empty' };
    if (!number) {
      delete item.pptPages;
      delete item.libraryFileId;
      delete item.libraryEntry;
      item.includeSectionTitle = false;
      item.libraryError = '';
      return { sectionId, state: 'empty' };
    }
    const entry = library.findLibraryEntry(entries, kind, number);
    if (!entry) {
      delete item.pptPages;
      delete item.libraryFileId;
      delete item.libraryEntry;
      item.includeSectionTitle = false;
      item.libraryError = `資料庫找不到 ${kind === 'hymn' ? '聖詩' : '啟應文'} ${number}`;
      return { sectionId, state: 'missing', message: item.libraryError };
    }
    if (item.libraryFileId === entry.fileId && Array.isArray(item.pptPages) && item.pptPages.length
      && item.pptPages.every(page => page.nativeExport && library.getNativeSource && library.getNativeSource(page.nativeSource))) {
      return { sectionId, state: 'cached', pageCount: item.pptPages.length };
    }
    let pages;
    try {
      pages = await pagesForEntry(entry);
      if (!Array.isArray(pages) || !pages.length || pages.some(page => !page)) {
        throw new Error('PPTX 沒有可載入的投影片頁面');
      }
    } catch (error) {
      // Never leave stale or unmergeable imported pages in the export deck.
      delete item.pptPages;
      delete item.libraryFileId;
      delete item.libraryEntry;
      item.includeSectionTitle = false;
      item.libraryError = 'PPTX 載入失敗：' + String(error && error.message || error);
      return { sectionId, state: 'error', message: item.libraryError };
    }
    item.pptPages = pages.map((page, index) => ({ ...page, id: `${sectionId}:${index + 1}` }));
    item.libraryFileId = entry.fileId;
    item.libraryEntry = { kind: entry.kind, number: entry.number, title: entry.title, fileName: entry.fileName };
    if (sectionId === 'offering') {
      item.title = '奉獻';
      item.kicker = '';
    } else if (sectionId === 'amen') {
      item.title = '阿們頌';
      item.kicker = '';
    } else if (sectionId === 'prayer-song') {
      item.title = entry.fileName.replace(/\.pptx$/i, '');
      item.kicker = '';
    } else if (sectionId === 'doxology') {
      item.title = `頌榮 – 第${entry.number}首`;
      item.kicker = entry.title || '';
    } else if (kind === 'hymn') {
      item.title = `聖詩 – 第 ${entry.number} 首`;
      item.kicker = entry.title || '';
    } else {
      item.title = entry.title;
    }
    item.libraryError = '';
    return { sectionId, state: 'loaded', pageCount: pages.length, entry };
  }

  window.syncHymnLibraryIndex = async function(number) {
    if (typeof window.worshipSyncAPI !== 'function') {
      throw new Error('聖詩索引同步介面尚未載入');
    }
    const data = { kind: 'hymn' };
    const requestedNumber = library.normalizeLibraryNumber(number);
    if (requestedNumber) data.number = requestedNumber;
    let result;
    try {
      result = await window.worshipSyncAPI('cal_syncPptHymnIndex', data);
    } finally {
      // GAS can commit its upsert even if the browser loses the response.
      indexPromise = null;
    }
    if (result && result.success === false) {
      throw new Error(result.message || '聖詩索引同步失敗');
    }
    return result && result.data ? result.data : result;
  };

  window.loadPptLibraryContent = async function(sectionIds) {
    const profile = window.activeWorshipTemplateProfile || {};
    const defaultTargets = [
      ['pre-hymn-1', 'hymn'],
      ['pre-hymn-2', 'hymn'],
      ['hymn-1', 'hymn'],
      ['hymn-2', 'hymn'],
      ['doxology', 'hymn'],
      ['response', 'response'],
      ['prayer-song', 'hymn'],
      ['offering', 'hymn'],
      ['amen', 'hymn']
    ];
    const targets = (Array.isArray(profile.librarySections) ? profile.librarySections : defaultTargets)
      .filter(([sectionId]) => !sectionIds || sectionIds.includes(sectionId));
    if (!targets.length) return [];
    const needsHymn = targets.some(([, kind]) => kind === 'hymn');
    const needsResponse = targets.some(([, kind]) => kind === 'response');
    const hymnEntries = needsHymn ? await getIndex() : [];
    // 啟應文會定期更換整套配色檔案（Drive fileId 隨之改變），直接向 Library GAS 取得最新資料夾索引，不依賴 Supabase 舊 fileId。
    const responseEntries = needsResponse ? await getIndex({ bypassSupabase: true }) : [];
    const results = [];
    for (const [sectionId, kind] of targets) {
      const entries = kind === 'response' ? responseEntries : hymnEntries;
      results.push(await loadSection(sectionId, kind, entries));
    }
    return results;
  };

  window.loadExternalPresentationSources = async function(sourceIds) {
    const profile = window.activeWorshipTemplateProfile || {};
    const sources = (Array.isArray(profile.externalPresentations) ? profile.externalPresentations : [])
      .filter(source => !sourceIds || sourceIds.includes(source.id));
    const loadPromise = Promise.all(sources.map(source =>
      loadExternalPresentationSource(source).catch(error => {
        console.warn('固定簡報匯入失敗，將略過這份簡報。', source.id, error);
        return null;
      })
    )).then(results => results.filter(Boolean));
    const configuredWaitMs = Number(window.LKC_PPT_EXPORT_IMPORT_WAIT_MS);
    const waitMs = Number.isFinite(configuredWaitMs) && configuredWaitMs >= 0 ? configuredWaitMs : 8000;
    return new Promise(resolve => {
      const timeout = setTimeout(() => {
        console.warn('固定簡報匯入逾時；匯出將略過尚未載入的投影片。');
        resolve([]);
      }, waitMs);
      loadPromise.then(results => {
        clearTimeout(timeout);
        resolve(results);
      }).catch(error => {
        clearTimeout(timeout);
        console.warn('固定簡報匯入失敗；匯出將略過無法載入的投影片。', error);
        resolve([]);
      });
    });
  };

  window.worshipExternalPresentationsReady = Promise.resolve([]);

  window.ensureNativeLibrarySources = async function() {
    const results = await window.loadPptLibraryContent();
    const failed = results.filter(result => ['error', 'missing'].includes(result.state));
    if (failed.length) throw new Error(failed.map(result => result.message).join('；'));
    return results;
  };

  window.reloadCurrentPptLibrarySection = async function(sectionId = active) {
    if (sectionId === 'response') gasIndexPromise = null;
    const result = await window.loadPptLibraryContent([sectionId]);
    render();
    return result[0];
  };

  window.addEventListener('load', () => {
    const profile = window.activeWorshipTemplateProfile || {};
    const fixedSections = Array.isArray(profile.fixedLibrary)
      ? profile.fixedLibrary.map(item => item.sectionId)
      : ['prayer-song', 'offering', 'amen'];
    if (!fixedSections.length) return;
    window.loadPptLibraryContent(fixedSections)
      .then(() => render())
      .catch(error => console.warn('固定聖詩載入失敗：', error));
  });

  window.addEventListener('load', () => {
    const profile = window.activeWorshipTemplateProfile || {};
    if (!Array.isArray(profile.externalPresentations) || !profile.externalPresentations.length) return;
    window.worshipExternalPresentationsReady = window.loadExternalPresentationSources()
      .then(result => {
        render();
        return result;
      })
      .catch(error => {
        console.warn('固定 Google 簡報載入失敗，保留內建備援頁面：', error);
        return [];
      });
  });
})();
