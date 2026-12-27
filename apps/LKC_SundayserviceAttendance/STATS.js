  var currentStatsData = null; 
  var activeTab = '台語';
  var currentMode = 'range'; 
  var globalStatsGroupConfig = {};
  var currentStatsFetchId = 0;
  var activeOfficialCategory = 'ALL';
  var lastStatsBaseSheet = '會友名單';
  var currentRenderedRows = [];
  var currentCategorySummary = null;

  var OFFICIAL_CATEGORIES = [
    { code: 'CAT_1', shortName: '1. 應到', fullName: '1. 應到會員', badgeClass: 'bg-primary text-white' },
    { code: 'CAT_2', shortName: '2. 準會員', fullName: '2. 準會員', badgeClass: 'bg-info text-white' },
    { code: 'CAT_3', shortName: '3. 在外教派', fullName: '3. 在外教派聚會', badgeClass: 'bg-secondary text-white' },
    { code: 'CAT_4', shortName: '4. 外出', fullName: '4. 外出會員(籍在人不在)', badgeClass: 'bg-warning text-dark' },
    { code: 'CAT_5', shortName: '5. 未陪餐', fullName: '5. 未陪餐會員', badgeClass: 'bg-dark text-white' },
    { code: 'CAT_6', shortName: '6. 未陪餐籍在', fullName: '6. 未陪餐籍在人不在', badgeClass: 'bg-light text-dark border' }
  ];

  function escapeStatsHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function csvEscape(value) {
    const str = String(value == null ? '' : value);
    if (/[",\r\n]/.test(str)) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  function getSelectedBaseSheet() {
    const el = document.getElementById('baseSheetSource');
    return (el && el.value) ? el.value : '會友名單';
  }

  function isOfficialBaseSelected() {
    return getSelectedBaseSheet() === '會員名單';
  }

  function getOfficialCategoryMeta(code) {
    for (let i = 0; i < OFFICIAL_CATEGORIES.length; i++) {
      if (OFFICIAL_CATEGORIES[i].code === code) return OFFICIAL_CATEGORIES[i];
    }
    return { code: 'UNCLASSIFIED', shortName: '未分類', fullName: '未分類', badgeClass: 'bg-light text-muted border' };
  }

  function normalizeOfficialCategoryCode(row) {
    const rawCode = String((row && (row.categoryCode || row.category_code)) || '').trim().toUpperCase();
    if (/^CAT_[1-6]$/.test(rawCode)) return rawCode;
    const rawName = String((row && (row.categoryName || row.category_name)) || '').trim();
    for (let i = 0; i < OFFICIAL_CATEGORIES.length; i++) {
      const cat = OFFICIAL_CATEGORIES[i];
      if (rawName === cat.fullName || rawName === cat.shortName || rawName.indexOf(cat.code.replace('CAT_', '') + '.') === 0) {
        return cat.code;
      }
    }
    return 'UNCLASSIFIED';
  }

  function formatAvgNumber(value) {
    const n = Number(value || 0);
    if (!Number.isFinite(n)) return '0';
    return Number.isInteger(n) ? String(n) : n.toFixed(1);
  }

  function buildOfficialCategorySummary(data, mode) {
    const details = (data && Array.isArray(data.details)) ? data.details : [];
    const validDays = mode === 'range' ? Math.max(0, Number((data && data.validDays) || 0)) : 1;
    const buckets = {};
    OFFICIAL_CATEGORIES.forEach(cat => {
      buckets[cat.code] = {
        code: cat.code,
        shortName: cat.shortName,
        fullName: cat.fullName,
        badgeClass: cat.badgeClass,
        total: 0,
        withUid: 0,
        present: 0,
        absent: 0,
        sumCounts: 0,
        male: 0,
        female: 0,
        maleCountSum: 0,
        femaleCountSum: 0,
        avgPresent: 0,
        avgMale: 0,
        avgFemale: 0,
        rate: 0
      };
    });

    const allBucket = {
      code: 'ALL',
      shortName: '全部',
      fullName: '全部正式會員',
      badgeClass: 'bg-primary text-white',
      total: 0,
      withUid: 0,
      present: 0,
      absent: 0,
      sumCounts: 0,
      male: 0,
      female: 0,
      maleCountSum: 0,
      femaleCountSum: 0,
      avgPresent: 0,
      avgMale: 0,
      avgFemale: 0,
      rate: 0
    };

    const addRow = (bucket, row, count, attended) => {
      bucket.total++;
      if (row.uid) bucket.withUid++;
      if (mode === 'single') {
        if (attended) {
          bucket.present++;
          if (row.gender === '男') bucket.male++;
          else if (row.gender === '女') bucket.female++;
        } else {
          bucket.absent++;
        }
      } else {
        bucket.sumCounts += count;
        if (row.gender === '男') bucket.maleCountSum += count;
        else if (row.gender === '女') bucket.femaleCountSum += count;
      }
    };

    details.forEach(row => {
      const code = normalizeOfficialCategoryCode(row);
      if (!buckets[code]) {
        const meta = getOfficialCategoryMeta(code);
        buckets[code] = {
          code: meta.code,
          shortName: meta.shortName,
          fullName: meta.fullName,
          badgeClass: meta.badgeClass,
          total: 0,
          withUid: 0,
          present: 0,
          absent: 0,
          sumCounts: 0,
          male: 0,
          female: 0,
          maleCountSum: 0,
          femaleCountSum: 0,
          avgPresent: 0,
          avgMale: 0,
          avgFemale: 0,
          rate: 0
        };
      }
      const count = Number(row.count || 0);
      const attended = Boolean(row.attended);
      addRow(allBucket, row, count, attended);
      addRow(buckets[code], row, count, attended);
    });

    const finalize = (bucket) => {
      if (mode === 'single') {
        bucket.avgPresent = bucket.present;
        bucket.avgMale = bucket.male;
        bucket.avgFemale = bucket.female;
        bucket.rate = bucket.total > 0 ? Math.round((bucket.present / bucket.total) * 100) : 0;
      } else {
        bucket.avgPresent = validDays > 0 ? Number((bucket.sumCounts / validDays).toFixed(1)) : 0;
        bucket.avgMale = validDays > 0 ? Number((bucket.maleCountSum / validDays).toFixed(1)) : 0;
        bucket.avgFemale = validDays > 0 ? Number((bucket.femaleCountSum / validDays).toFixed(1)) : 0;
        bucket.male = bucket.avgMale;
        bucket.female = bucket.avgFemale;
        bucket.rate = (validDays > 0 && bucket.total > 0)
          ? Math.min(100, Math.round((bucket.sumCounts / (bucket.total * validDays)) * 100))
          : 0;
      }
      return bucket;
    };

    finalize(allBucket);
    const categories = OFFICIAL_CATEGORIES.map(cat => finalize(buckets[cat.code]));
    if (buckets.UNCLASSIFIED && buckets.UNCLASSIFIED.total > 0) {
      categories.push(finalize(buckets.UNCLASSIFIED));
    }

    return {
      mode,
      validDays,
      all: allBucket,
      categories,
      hasCategoryData: details.some(row => normalizeOfficialCategoryCode(row) !== 'UNCLASSIFIED')
    };
  }

  function renderOfficialCategoryPanel(data) {
    const panel = document.getElementById('officialCategoryPanel');
    if (!panel) return;
    if (!isOfficialBaseSelected() || !data || !Array.isArray(data.details) || data.details.length === 0) {
      currentCategorySummary = null;
      panel.style.display = 'none';
      panel.innerHTML = '';
      return;
    }

    const summary = buildOfficialCategorySummary(data, currentMode);
    currentCategorySummary = summary;
    const isRange = currentMode === 'range';
    const allActive = activeOfficialCategory === 'ALL';

    const cardsHtml = summary.categories.map(cat => {
      const isActive = activeOfficialCategory === cat.code;
      const missingUid = cat.total - cat.withUid;
      const metricValue = isRange ? formatAvgNumber(cat.avgPresent) : String(cat.present);
      const metricLabel = isRange ? '平均' : '實到';
      const uidNote = missingUid > 0
        ? `<span class="st-cat-uid-note">無編號 ${missingUid}</span>`
        : '';
      return `
        <button type="button" class="st-cat-card${isActive ? ' active' : ''}"
                aria-pressed="${isActive ? 'true' : 'false'}"
                onclick="selectOfficialCategory('${escapeStatsHtml(cat.code)}')">
          <div class="st-cat-card-top">
            <span class="st-cat-pill ${cat.badgeClass}">${escapeStatsHtml(cat.shortName)}</span>
            <span class="st-cat-rate">${cat.rate}%</span>
          </div>
          <div class="st-cat-metric">
            <small>${metricLabel}</small> ${metricValue} <small>/ ${cat.total} 人</small>
          </div>
          <div class="st-cat-sub">
            <span>男 ${formatAvgNumber(cat.male)}・女 ${formatAvgNumber(cat.female)}</span>
            ${uidNote}
          </div>
          <div class="st-cat-bar"><span style="width: ${cat.rate}%"></span></div>
        </button>`;
    }).join('');

    const fallbackHint = summary.hasCategoryData
      ? ''
      : '<div class="small text-warning mt-2">⚠️ 目前資料來源尚未提供正式會員類別欄位，已暫列於「未分類」。</div>';

    const modeTag = isRange
      ? `（平均 ${summary.validDays} 場次・點選可篩選清單）`
      : '（單日・點選可篩選清單）';

    panel.innerHTML = `
      <div class="st-cat-panel">
        <div class="st-cat-header">
          <div class="st-cat-title">
            <svg class="st-svg" style="color: var(--color-teal);" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 21h18M4 10h16M12 3 3 8h18Z"/><path d="M6 10v11M10 10v11M14 10v11M18 10v11"/></svg>
            <span>正式會員六大類出席狀況</span>
            <span class="text-muted fw-normal" style="font-size:0.72rem;">${modeTag}</span>
          </div>
          <button type="button" class="st-cat-all-btn${allActive ? ' active' : ''}"
                  aria-pressed="${allActive ? 'true' : 'false'}"
                  onclick="selectOfficialCategory('ALL')">
            全部 (${summary.all.total} 人)
          </button>
        </div>
        <div class="st-cat-grid">${cardsHtml}</div>
        ${fallbackHint}
      </div>`;
    panel.style.display = '';
  }

  function selectOfficialCategory(code) {
    activeOfficialCategory = code || 'ALL';
    if (currentStatsData) {
      renderStatsTable(currentStatsData);
    }
  }

  function handleThresholdInput() {
    if (currentStatsData && currentMode === 'range') {
      renderStatsTable(currentStatsData);
    }
  }

  function getDisplayedStatsRows() {
    const searchInput = document.getElementById('statsNameSearch');
    const kw = (searchInput && searchInput.value ? searchInput.value : '').trim().toLowerCase();
    return (currentRenderedRows || []).filter(row => {
      if (!kw) return true;
      return String(row.name || '').trim().toLowerCase().includes(kw);
    });
  }

  (function initStats() {
    const now = new Date();
    const toLocalISO = (d) => {
      const offset = d.getTimezoneOffset() * 60000;
      return new Date(d.getTime() - offset).toISOString().split('T')[0];
    };
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
    document.getElementById('statsStart').value = toLocalISO(firstDay);
    document.getElementById('statsEnd').value = toLocalISO(now);
    document.getElementById('statsSingleDate').value = toLocalISO(now);
    loadStatsGroupConfig();
  })();

  function loadStatsGroupConfig() {
    google.script.run
      .withFailureHandler(err => {
        console.error("Failed to load group config:", err);
        const catSelect = document.getElementById('statsCategorySelect');
        const grpSelect = document.getElementById('statsGroupSelect');
        if (catSelect) catSelect.innerHTML = '<option value="" disabled>載入失敗，請重試</option>';
        if (grpSelect) grpSelect.innerHTML = '<option value="" disabled>載入失敗，請重試</option>';
      })
      .withSuccessHandler(config => {
        globalStatsGroupConfig = config;
        renderStatsCategorySelect();
        updateStatsGroupSelect();
      }).getGroupConfig();
  }

  function renderStatsCategorySelect() {
    const catSelect = document.getElementById('statsCategorySelect');
    if (!catSelect) return;
    catSelect.innerHTML = '';
    for (let cat in globalStatsGroupConfig) {
      let opt = document.createElement('option');
      opt.value = cat;
      opt.text = (cat === '禮拜' ? '⛪ ' : (cat === '主日學' ? '📖 ' : '📂 ')) + cat;
      catSelect.add(opt);
    }
  }

  function updateStatsGroupSelect() {
    const catSelect = document.getElementById('statsCategorySelect');
    const grpSelect = document.getElementById('statsGroupSelect');
    if (!catSelect || !grpSelect) return;
    const currentCat = catSelect.value;
    grpSelect.innerHTML = ''; 
    if (currentCat && globalStatsGroupConfig[currentCat]) {
       let totalOpt = document.createElement('option');
       totalOpt.value = currentCat + '合計'; 
       totalOpt.text = `🌟 ${currentCat} 總合計`;
       grpSelect.add(totalOpt);
    }
    if (globalStatsGroupConfig[currentCat]) {
      globalStatsGroupConfig[currentCat].forEach(grp => {
        let cleanGrp = grp.replace('點名紀錄', '').trim(); 
        let opt = document.createElement('option');
        opt.value = cleanGrp;
        opt.text = cleanGrp;
        grpSelect.add(opt);
      });
    }
    fetchStatsData();
  }

  function toggleStatMode(mode) {
    currentMode = mode;
    currentStatsData = null;
    currentRenderedRows = [];
    currentCategorySummary = null;
    if (mode === 'range') {
      document.getElementById('rangeInputArea').style.display = 'flex';
      document.getElementById('singleInputArea').style.display = 'none';
    } else {
      document.getElementById('rangeInputArea').style.display = 'none';
      document.getElementById('singleInputArea').style.display = 'flex';
    }
    const colSpan = isOfficialBaseSelected() ? 5 : 4;
    document.getElementById('statsTableBody').innerHTML = `<tr><td colspan="${colSpan}" class="text-center p-5 text-muted">模式已切換，請重新查詢</td></tr>`;
    ['valMainStat', 'valMemberStat', 'valMemberMale', 'valMemberFemale', 'valNewFriendStat', 'valNfMale', 'valNfFemale'].forEach(id => {
       document.getElementById(id).innerText = '0';
    });
    const catPanel = document.getElementById('officialCategoryPanel');
    if (catPanel) {
      catPanel.style.display = 'none';
      catPanel.innerHTML = '';
    }
    const searchBox = document.getElementById('statsNameSearch');
    if (searchBox) searchBox.value = '';
    const trendRow = document.getElementById('trendAnalysisRow');
    if (trendRow) trendRow.style.display = 'none';
  }

  function getNextDayString(dateStr) {
    if (!dateStr) return "";
    var d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr; 
    d.setDate(d.getDate() + 1);
    var y = d.getFullYear();
    var m = ("0" + (d.getMonth() + 1)).slice(-2);
    var day = ("0" + d.getDate()).slice(-2);
    return y + "-" + m + "-" + day;
  }

  function fetchStatsData() {
    const catSelect = document.getElementById('statsCategorySelect');
    const grpSelect = document.getElementById('statsGroupSelect');
    if (!grpSelect || !grpSelect.value) return; 
    
    currentStatsData = null;
    currentRenderedRows = [];
    currentCategorySummary = null;
    const trendRow = document.getElementById('trendAnalysisRow');
    if (trendRow) trendRow.style.display = 'none';
    const catPanel = document.getElementById('officialCategoryPanel');
    if (catPanel) {
      catPanel.style.display = 'none';
      catPanel.innerHTML = '';
    }

    const baseSheet = getSelectedBaseSheet();
    if (baseSheet !== lastStatsBaseSheet) {
      activeOfficialCategory = 'ALL';
      lastStatsBaseSheet = baseSheet;
    }

    activeTab = grpSelect.value; 
    const currentCat = catSelect.value;
    const req = { 
      type: activeTab, 
      mode: currentMode,
      baseSheet: baseSheet,
      targetGroups: []
    };
    if (activeTab.indexOf('合計') !== -1) {
      req.targetGroups = globalStatsGroupConfig[currentCat] || [];
    }
    if (currentMode === 'range') {
      req.start = document.getElementById('statsStart').value;
      const rawEnd = document.getElementById('statsEnd').value;
      if (!req.start || !rawEnd) return (globalThis.ModernDialog ? globalThis.ModernDialog.alert("請選擇起訖日期") : globalThis.alert?.("請選擇起訖日期"));
      req.end = getNextDayString(rawEnd); 
    } else {
      req.date = document.getElementById('statsSingleDate').value;
      if (!req.date) return (globalThis.ModernDialog ? globalThis.ModernDialog.alert("請選擇日期") : globalThis.alert?.("請選擇日期"));
    }
    const colSpan = baseSheet === '會員名單' ? 5 : 4;
    const tbody = document.getElementById('statsTableBody');
    tbody.innerHTML = `<tr><td colspan="${colSpan}" class="text-center p-5"><div class="spinner-border text-primary mb-2"></div><div class="text-muted">正在分析數據...</div></td></tr>`;
    const btn = document.querySelector('button[onclick="fetchStatsData()"]');
    if(btn) btn.disabled = true;
    currentStatsFetchId++;
    const myFetchId = currentStatsFetchId;
    google.script.run
      .withFailureHandler(function(err) {
          if (myFetchId !== currentStatsFetchId) return;
          tbody.innerHTML = `<tr><td colspan="${colSpan}" class="text-center p-4 text-danger">錯誤<br><small>${escapeStatsHtml(err.message)}</small></td></tr>`;
          if(btn) btn.disabled = false;
      })
      .withSuccessHandler(function(data) {
          if (myFetchId !== currentStatsFetchId) return;
          currentStatsData = data;
          renderStatsTable(data);
          if(btn) btn.disabled = false;
      })
      .getAttendanceStats(req);
  }

  function renderStatsTable(data) {
    if (!data) return;
    const isOfficial = isOfficialBaseSelected();
    const colSpan = isOfficial ? 5 : 4;
    const nfMale = Number(data.nfMale || 0);
    const nfFemale = Number(data.nfFemale || 0);
    const presentMale = Number(data.presentMale || 0);
    const presentFemale = Number(data.presentFemale || 0);
    const presentCount = Number(data.presentCount || 0);
    const avgCount = Number(data.avgCount || 0);
    document.getElementById('valNewFriendStat').innerText = nfMale + nfFemale;
    document.getElementById('valNfMale').innerText = nfMale;
    document.getElementById('valNfFemale').innerText = nfFemale;
    document.getElementById('valMemberStat').innerText = presentCount;
    document.getElementById('valMemberMale').innerText = presentMale;
    document.getElementById('valMemberFemale').innerText = presentFemale;
    if (currentMode === 'range') {
      document.getElementById('lblMainStat').innerText = "平均總人數"; 
      document.getElementById('valMainStat').innerText = avgCount; 
    } else {
      document.getElementById('lblMainStat').innerText = "總出席人數";
      document.getElementById('valMainStat').innerText = presentCount + (nfMale + nfFemale);
    }

    renderOfficialCategoryPanel(data);

    const theadRow = document.getElementById('tableHeaderRow');
    if (currentMode === 'range') {
      theadRow.innerHTML = isOfficial
        ? `<th class="ps-3">姓名</th><th class="text-center">類別</th><th class="text-center">性別</th><th class="text-center">次數</th><th style="width: 30%;">出席率</th>`
        : `<th class="ps-3">姓名</th><th class="text-center">性別</th><th class="text-center">次數</th><th style="width: 35%;">出席率</th>`;
    } else {
      theadRow.innerHTML = isOfficial
        ? `<th class="ps-3">姓名</th><th class="text-center">類別</th><th class="text-center">性別</th><th class="text-center">狀態</th><th class="text-center">備註</th>`
        : `<th class="ps-3">姓名</th><th class="text-center">性別</th><th class="text-center">狀態</th><th class="text-center">備註</th>`;
    }

    const tbody = document.getElementById('statsTableBody');
    let html = '';
    const thresholdInput = document.getElementById('threshold').value;
    const threshold = thresholdInput === "" ? 100 : parseInt(thresholdInput, 10);
    const parsedThreshold = isNaN(threshold) ? 100 : threshold;
    currentRenderedRows = [];

    if (data.details && data.details.length > 0) {
      data.details.forEach(row => {
        const catCode = isOfficial ? normalizeOfficialCategoryCode(row) : '';
        if (isOfficial && activeOfficialCategory !== 'ALL' && catCode !== activeOfficialCategory) {
          return;
        }
        if (currentMode === 'range' && Number(row.rate || 0) > parsedThreshold) {
          return;
        }

        const catMeta = isOfficial ? getOfficialCategoryMeta(catCode) : null;
        const rowWithCat = isOfficial
          ? Object.assign({}, row, { categoryCode: catCode, categoryName: row.categoryName || catMeta.fullName, categoryShortName: catMeta.shortName })
          : row;
        currentRenderedRows.push(rowWithCat);

        const gender = row.gender || '-';
        const genderColor = gender === '男' ? '#0d6efd' : (gender === '女' ? '#dc3545' : '#6c757d');
        const groupBadge = row.inGroup ? `<span class="badge bg-success ms-1 px-1 shadow-sm" style="font-size: 0.65em;">小組</span>` : '';
        const catCell = isOfficial
          ? `<td class="text-center"><span class="st-cat-pill ${catMeta.badgeClass}">${escapeStatsHtml(catMeta.shortName)}</span></td>`
          : '';
        if (currentMode === 'range') {
          let barClass = 'bg-danger';
          if (row.rate > 80) barClass = 'bg-success';
          else if (row.rate > 50) barClass = 'bg-primary';
          else if (row.rate > 30) barClass = 'bg-warning';
          html += `<tr class="stat-row">
            <td class="ps-3 fw-bold stat-name" data-name="${escapeStatsHtml(row.name)}">${escapeStatsHtml(row.name)}${groupBadge}</td>
            ${catCell}
            <td class="text-center fw-bold" style="color:${genderColor}">${escapeStatsHtml(gender)}</td>
            <td class="text-center fw-bold text-dark">${row.count}</td>
            <td class="pe-2">
              <div class="d-flex align-items-center">
                <div class="progress flex-grow-1" style="height: 10px;">
                  <div class="progress-bar ${barClass}" style="width: ${row.rate}%"></div>
                </div>
                <span class="ms-2 small text-muted" style="width: 35px; text-align: right;">${row.rate}%</span>
              </div>
            </td>
          </tr>`;
        } else {
          const statusBadge = row.attended ? 
            `<span class="badge bg-success bg-opacity-10 text-success border border-success px-3">已出席</span>` : 
            `<span class="badge bg-light text-muted border px-3">缺席</span>`;
          const nameStyle = row.attended ? "fw-bold text-dark" : "text-muted";
          const noteText = (isOfficial && !row.uid) ? '無編號' : '-';
          html += `<tr class="stat-row">
            <td class="ps-3 ${nameStyle} stat-name" data-name="${escapeStatsHtml(row.name)}">${escapeStatsHtml(row.name)}${groupBadge}</td>
            ${catCell}
            <td class="text-center fw-bold" style="color:${genderColor}">${escapeStatsHtml(gender)}</td>
            <td class="text-center">${statusBadge}</td>
            <td class="text-center small text-muted">${noteText}</td>
          </tr>`;
        }
      });

      if (currentRenderedRows.length === 0) {
        html = `<tr><td colspan="${colSpan}" class="text-center p-4 text-muted">目前篩選條件下無資料</td></tr>`;
      }
    } else {
      html = `<tr><td colspan="${colSpan}" class="text-center p-4 text-muted">無資料</td></tr>`;
    }
    tbody.innerHTML = html;
    filterStatsTable();
    const trendRow = document.getElementById('trendAnalysisRow');
    if (trendRow) trendRow.style.display = currentMode === 'range' ? '' : 'none';
  }

  function filterStatsTable() {
    const searchInput = document.getElementById('statsNameSearch');
    if (!searchInput) return;
    const rawKw = searchInput.value;
    const kw = rawKw.trim().toLowerCase();
    const colSpan = isOfficialBaseSelected() ? 5 : 4;

    // 「✕ 清除」按鈕顯示控制
    const clearBtn = document.getElementById('statsNameClearBtn');
    if (clearBtn) clearBtn.style.display = rawKw ? '' : 'none';

    const tbody = document.getElementById('statsTableBody');
    if (!tbody) return;

    const rows = tbody.querySelectorAll('tr.stat-row');

    // 表格內沒有資料 → 提示使用者先按「開始查詢」
    if (rows.length === 0) {
      if (kw && !currentStatsData) {
        tbody.innerHTML = `<tr><td colspan="${colSpan}" class="text-center p-4 text-muted">
          🔍 您輸入了「<b class="text-primary">${escapeStatsHtml(rawKw)}</b>」
          <br><small>請先選擇日期 / 類別 / 群組後按「🔍 開始查詢」載入資料，搜尋會自動套用。</small>
        </td></tr>`;
      }
      return;
    }

    // 即時過濾現有列
    let matchCount = 0;
    rows.forEach(row => {
      const nameCell = row.querySelector('.stat-name');
      if (nameCell) {
        const rawName = nameCell.getAttribute('data-name') || nameCell.innerText;
        const name = String(rawName || '').trim().toLowerCase();
        const match = (kw === "" || name.includes(kw));
        row.style.display = match ? '' : 'none';
        if (match) matchCount++;
      }
    });

    // 過濾後一筆都沒有 → 在表格末尾顯示「無相符」提示
    let emptyTip = document.getElementById('statsFilterEmptyTip');
    if (kw && matchCount === 0) {
      if (!emptyTip) {
        emptyTip = document.createElement('tr');
        emptyTip.id = 'statsFilterEmptyTip';
        emptyTip.innerHTML = `<td colspan="${colSpan}" class="text-center p-3 text-muted bg-light">
          🔍 查無姓名含「<b class="text-danger">${escapeStatsHtml(rawKw)}</b>」的人</td>`;
        tbody.appendChild(emptyTip);
      } else {
        emptyTip.querySelector('td').setAttribute('colspan', String(colSpan));
        emptyTip.querySelector('b').innerText = rawKw;
        emptyTip.style.display = '';
      }
    } else if (emptyTip) {
      emptyTip.style.display = 'none';
    }
  }

  function buildStatsExportRows() {
    const baseSheetName = getSelectedBaseSheet();
    const isOfficial = baseSheetName === '會員名單';
    const displayedRows = getDisplayedStatsRows();
    const nfMale = Number(currentStatsData.nfMale || 0);
    const nfFemale = Number(currentStatsData.nfFemale || 0);
    const presentMale = Number(currentStatsData.presentMale || 0);
    const presentFemale = Number(currentStatsData.presentFemale || 0);
    const activeCatMeta = activeOfficialCategory === 'ALL' ? null : getOfficialCategoryMeta(activeOfficialCategory);
    const activeCatLabel = activeCatMeta ? activeCatMeta.fullName : '全部';
    const searchInput = document.getElementById('statsNameSearch');
    const searchKw = searchInput && searchInput.value ? searchInput.value.trim() : '';
    const thresholdEl = document.getElementById('threshold');
    const thresholdVal = thresholdEl && thresholdEl.value !== '' ? thresholdEl.value : '100';
    let csvRows = [];

    if (currentMode === 'range') {
      const start = document.getElementById('statsStart').value;
      const end = document.getElementById('statsEnd').value;
      csvRows.push(['區間', `${start} ~ ${end}`, '名單來源', baseSheetName, '分類篩選', isOfficial ? activeCatLabel : '不適用']);
      csvRows.push(['平均名單出席(男)', presentMale, '平均名單出席(女)', presentFemale, '出席率門檻(%)', thresholdVal]);
      csvRows.push(['期間新朋友(男)', nfMale, '期間新朋友(女)', nfFemale, '搜尋條件', searchKw || '無']);
    } else {
      const date = document.getElementById('statsSingleDate').value;
      csvRows.push(['日期', date, '名單來源', baseSheetName, '分類篩選', isOfficial ? activeCatLabel : '不適用']);
      csvRows.push(['名單出席(男)', presentMale, '名單出席(女)', presentFemale, '搜尋條件', searchKw || '無']);
      csvRows.push(['新朋友(男)', nfMale, '新朋友(女)', nfFemale]);
    }

    if (isOfficial && currentCategorySummary) {
      csvRows.push([]);
      if (currentMode === 'range') {
        csvRows.push(['正式會員六大類出席統計', '總人數', '已綁定編號', '平均出席人數', '平均男', '平均女', '平均出席率(%)']);
        csvRows.push([
          currentCategorySummary.all.fullName,
          currentCategorySummary.all.total,
          currentCategorySummary.all.withUid,
          formatAvgNumber(currentCategorySummary.all.avgPresent),
          formatAvgNumber(currentCategorySummary.all.male),
          formatAvgNumber(currentCategorySummary.all.female),
          currentCategorySummary.all.rate + '%'
        ]);
        currentCategorySummary.categories.forEach(cat => {
          csvRows.push([
            cat.fullName,
            cat.total,
            cat.withUid,
            formatAvgNumber(cat.avgPresent),
            formatAvgNumber(cat.male),
            formatAvgNumber(cat.female),
            cat.rate + '%'
          ]);
        });
      } else {
        csvRows.push(['正式會員六大類出席統計', '總人數', '已綁定編號', '實到人數', '缺席人數', '實到男', '實到女', '出席率(%)']);
        csvRows.push([
          currentCategorySummary.all.fullName,
          currentCategorySummary.all.total,
          currentCategorySummary.all.withUid,
          currentCategorySummary.all.present,
          currentCategorySummary.all.absent,
          currentCategorySummary.all.male,
          currentCategorySummary.all.female,
          currentCategorySummary.all.rate + '%'
        ]);
        currentCategorySummary.categories.forEach(cat => {
          csvRows.push([
            cat.fullName,
            cat.total,
            cat.withUid,
            cat.present,
            cat.absent,
            cat.male,
            cat.female,
            cat.rate + '%'
          ]);
        });
      }
    }

    csvRows.push([]);
    if (currentMode === 'range') {
      csvRows.push(isOfficial
        ? ['會員類別', '姓名', '性別', '小組', '出席次數', '出席率(%)']
        : ['姓名', '性別', '小組', '出席次數', '出席率(%)']);
      displayedRows.forEach(row => {
        const baseCols = [row.name, row.gender, row.inGroup ? '是' : '否', row.count, row.rate + '%'];
        csvRows.push(isOfficial ? [row.categoryName || getOfficialCategoryMeta(row.categoryCode).fullName].concat(baseCols) : baseCols);
      });
    } else {
      csvRows.push(isOfficial
        ? ['會員類別', '姓名', '性別', '小組', '出席狀態', '備註']
        : ['姓名', '性別', '小組', '出席狀態']);
      displayedRows.forEach(row => {
        if (isOfficial) {
          csvRows.push([
            row.categoryName || getOfficialCategoryMeta(row.categoryCode).fullName,
            row.name,
            row.gender,
            row.inGroup ? '是' : '否',
            row.attended ? '出席' : '缺席',
            row.uid ? '' : '無編號'
          ]);
        } else {
          csvRows.push([row.name, row.gender, row.inGroup ? '是' : '否', row.attended ? '出席' : '缺席']);
        }
      });
    }

    return csvRows;
  }

  function exportToCSV() {
    if (!currentStatsData || !currentStatsData.details) { (globalThis.ModernDialog ? globalThis.ModernDialog.alert("請先進行查詢") : globalThis.alert?.("請先進行查詢")); return; }
    const baseSheetName = getSelectedBaseSheet();
    const isOfficial = baseSheetName === '會員名單';
    const csvRows = buildStatsExportRows();
    const csvString = "\uFEFF" + csvRows.map(row => row.map(csvEscape).join(",")).join("\n");
    const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const catSuffix = (isOfficial && activeOfficialCategory !== 'ALL')
      ? `_${getOfficialCategoryMeta(activeOfficialCategory).shortName.replace(/\s+/g, '')}`
      : '';
    const fileName = currentMode === 'range' ? 
        `出席統計_區間_${activeTab}_${baseSheetName}${catSuffix}.csv` : 
        `出席名單_${document.getElementById('statsSingleDate').value}_${activeTab}_${baseSheetName}${catSuffix}.csv`;
    link.setAttribute("href", url);
    link.setAttribute("download", fileName);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  // ===== 以下為出席頻率變化分析新功能 =====

  var trendRawData = null;

  function openTrendModal() {
    if (!currentStatsData) return (globalThis.ModernDialog ? globalThis.ModernDialog.alert("請先查詢") : globalThis.alert?.("請先查詢"));
    document.getElementById('trendModal').style.display = 'flex';
    runTrendAnalysis();
  }

  function closeTrendModal() {
    document.getElementById('trendModal').style.display = 'none';
  }

  if (!window.statsKeyDownHandlerRegistered) {
    document.addEventListener('keydown', function(e) { if (e.key === 'Escape') closeTrendModal(); });
    window.statsKeyDownHandlerRegistered = true;
  }

  function runTrendAnalysis() {
    const catSelect = document.getElementById('statsCategorySelect');
    const grpSelect = document.getElementById('statsGroupSelect');
    const start = document.getElementById('statsStart').value;
    const end = document.getElementById('statsEnd').value;
    if (!start || !end || grpSelect && !grpSelect.value) return;

    let recentWeeks = parseInt(document.getElementById('trendRecentWeeks').value, 10) || 8;
    if (recentWeeks < 3) {
      (globalThis.ModernDialog ? globalThis.ModernDialog.alert("近期分析週數至少需設定為 3 週！") : globalThis.alert?.("近期分析週數至少需設定為 3 週！"));
      recentWeeks = 3;
      document.getElementById('trendRecentWeeks').value = 3;
    }

    document.getElementById('trendLoading').style.display = 'block';
    document.getElementById('trendResult').innerHTML = '';
    document.getElementById('trendSubtitle').innerHTML = '';

    const req = {
      type: grpSelect.value,
      start: start,
      end: getNextDayString(end),
      baseSheet: document.getElementById('baseSheetSource').value || '會友名單',
      recentWeeks: recentWeeks,
      targetGroups: grpSelect.value.indexOf('合計') !== -1
        ? (globalStatsGroupConfig[catSelect.value] || []) : []
    };

    google.script.run
      .withFailureHandler(function(err) {
        document.getElementById('trendLoading').style.display = 'none';
        document.getElementById('trendResult').innerHTML =
          `<div class="text-danger small p-3">錯誤：${err.message}</div>`;
      })
      .withSuccessHandler(function(data) {
        trendRawData = data;
        document.getElementById('trendLoading').style.display = 'none';
        applyTrendFilter();
      })
      .getAttendanceTrend(req);
  }

  function applyTrendFilter() {
    if (!trendRawData) return;
    const threshold = parseInt(document.getElementById('trendDropThreshold').value) || 20;
    renderTrendResult(trendRawData, threshold);
  }

function renderTrendResult(data, threshold) {
    const subtitle = document.getElementById('trendSubtitle');
    const recentWeeks = parseInt(document.getElementById('trendRecentWeeks').value, 10) || 8;

    subtitle.innerHTML =
      `🔍 綜合衰退指數分析（歷史長度最多一年 vs 近期 ${recentWeeks} 週）<br>` +
      `<span class="text-muted small">歷史：<b>${data.periodHistory}</b>（${data.sessionsHistory} 場）</span><br>` +
      `<span class="text-muted small">近期：<b>${data.periodRecent}</b>（${data.sessionsRecent} 場）</span>`;

    const container = document.getElementById('trendResult');

    if (data.sessionsRecent === 0) {
      container.innerHTML = `<div class="text-center text-muted py-4 small">近期（${recentWeeks} 週內）無任何場次，無法進行分析。</div>`;
      return;
    }

    const dropped = (data.details || []).filter(function(r) { 
      return r.rateDrop >= threshold && r.dropScore > 0; 
    });

    // 依衰退指數排序
    dropped.sort(function(a, b) { return b.dropScore - a.dropScore; });

    let html = '';

    function buildSection(list) {
      if (list.length === 0) {
        return `<div class="text-muted small text-center py-2">無符合會友</div>`;
      }
      return list.map(function(r) {
        const gender = r.gender || '-';
        const gColor = gender === '男' ? '#0d6efd' : (gender === '女' ? '#dc3545' : '#888');
        const barA = Math.min(100, Math.round(r.historyRate));
        const barB = Math.min(100, Math.round(r.recentRate));
        const changePct = Math.round(r.rateDrop);
        const badgeColor = '#dc3545';
        const arrow = '↓';
        const cardBg = '#fffdf2';
        const groupBadge = r.inGroup ? `<span class="badge bg-success ms-1 px-1 shadow-sm" style="font-size:0.65em;">小組</span>` : '';
        const warningHtml = r.missingThreeWeeks ? `<span class="text-danger fw-bold">${r.warningDesc}</span>` : '';

        return `
        <div style="border:1px solid #dee2e6; border-radius:8px; padding:10px 12px; margin-bottom:10px; background:${cardBg};">
          <div class="d-flex justify-content-between align-items-center mb-1">
            <span class="fw-bold" style="font-size:0.95rem;">${r.name}
              ${groupBadge}
              <span style="color:${gColor}; font-size:0.8rem; margin-left:4px;">${gender}</span>
            </span>
            <span class="badge" style="background:${badgeColor}; font-size:0.8rem;">${arrow} ${changePct}% (衰退指數: ${r.dropScore})</span>
          </div>
          <div class="d-flex align-items-center mb-1" style="gap:8px; font-size:0.78rem; color:#666;">
            <span style="width:26px;">歷史</span>
            <div style="flex:1; background:#e9ecef; border-radius:4px; height:8px;">
              <div style="width:${barA}%; background:#0d6efd; height:8px; border-radius:4px;"></div>
            </div>
            <span style="width:40px; text-align:right; color:#0d6efd; font-weight:600;">${r.historyRate}%</span>
          </div>
          <div class="d-flex align-items-center" style="gap:8px; font-size:0.78rem; color:#666;">
            <span style="width:26px;">近期</span>
            <div style="flex:1; background:#e9ecef; border-radius:4px; height:8px;">
              <div style="width:${barB}%; background:${badgeColor}; height:8px; border-radius:4px;"></div>
            </div>
            <span style="width:40px; text-align:right; font-weight:600; color:${badgeColor};">${r.recentRate}%</span>
          </div>
          <div style="font-size:0.75rem; color:#888; margin-top:5px; display:flex; justify-content:space-between; align-items:center;">
            <span>目前已連續缺席 <b>${r.consecutiveMisses}</b> 場</span>
            ${warningHtml}
          </div>
        </div>`;
      }).join('');
    }

    html += `
    <div class="mb-2">
      <div class="fw-bold mb-1" style="color:#dc3545; font-size:0.88rem;">
        📉 頻度突然降低（衰退幅度 ≥ ${threshold}%）　<span class="text-muted fw-normal">${dropped.length} 人</span>
      </div>
      ${buildSection(dropped)}
    </div>`;

    container.innerHTML = html;
  }

  function exportTrendCSV() {
    if (!trendRawData) { (globalThis.ModernDialog ? globalThis.ModernDialog.alert("請先進行分析") : globalThis.alert?.("請先進行分析")); return; }
    const threshold = parseInt(document.getElementById('trendDropThreshold').value) || 20;
    const data = trendRawData;
    const grpSelect = document.getElementById('statsGroupSelect');
    const groupName = grpSelect ? grpSelect.value : '';
    const start = document.getElementById('statsStart').value;
    const end = document.getElementById('statsEnd').value;

    let csvRows = [];
    csvRows.push(['出席頻率變化分析 (衰退指數排序)']);
    csvRows.push(['群組', groupName, '查詢區間', start + ' ~ ' + end]);
    csvRows.push(['歷史區間', data.periodHistory, '場次', data.sessionsHistory]);
    csvRows.push(['近期區間', data.periodRecent, '場次', data.sessionsRecent]);
    csvRows.push(['衰退幅度門檻', threshold + '%']);
    csvRows.push([]);
    csvRows.push(['類別', '姓名', '性別', '小組', '歷史出席率', '近期出席率', '衰退幅度', '連續缺席場數', '衰退指數', '備註']);

    const dropped = (data.details || []).filter(function(r) { return r.rateDrop >= threshold && r.dropScore > 0; });
    dropped.sort(function(a, b) { return b.dropScore - a.dropScore; });

    dropped.forEach(function(r) {
      csvRows.push(['出席減少', r.name, r.gender, r.inGroup ? '是' : '否', r.historyRate + '%', r.recentRate + '%', r.rateDrop + '%', r.consecutiveMisses, r.dropScore, r.warningDesc || '']);
    });

    const csvString = "\uFEFF" + csvRows.map(function(row) { return row.join(','); }).join('\n');
    const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `頻率變化分析_${groupName}_${start}_${end}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
