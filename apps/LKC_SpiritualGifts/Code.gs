/**
 * LKC 恩賜評量問卷寫入與查詢 JSON API（GAS 純後端化）
 * - doPost(e): 支援 action = 'ping' | 'submit' | 'getTopGifts'
 * - handleSgGet_(e): 由 gift.js 的 doGet(e) 在帶 ?action=... 時轉發，支援 'ping' | 'getTopGifts'
 * - 既有 gift.js 的 getTopGifts(name)、getGiftDescriptions() 與 index.html 保留作為舊網址相容備援
 *
 * GAS Script ID: 1oqg5rOTLjAd0xRSO1bh38NQab_mAo5j8FsxPoFwU3SxkTA4lh45f3KP0
 * 綁定試算表 ID: 1UdkOPR943TlqVXwLjtjtAa3lM-7A6C7S83GXkOsCO6Y
 */
var SG_SPREADSHEET_ID = '1UdkOPR943TlqVXwLjtjtAa3lM-7A6C7S83GXkOsCO6Y';
var SG_RESPONSE_SHEET = '恩賜評量';
var SG_CALC_SHEET = '計算表';
var SG_QUESTION_COUNT = 115;
var SG_EXPECTED_COLS = 2 + SG_QUESTION_COUNT; // 時間戳記 + 我的名字是 + 115 題
var SG_VALID_SCORES = {
  '從未如此': 0,
  '偶爾如此': 1,
  '常常如此': 2,
  '確實如此': 4
};

function handleSgGet_(e) {
  try {
    var action = String((e && e.parameter && e.parameter.action) || '').trim().toLowerCase();
    if (action === 'ping') {
      return sgJsonResponse_({
        ok: true,
        action: 'ping',
        sheetName: SG_RESPONSE_SHEET,
        questionCount: SG_QUESTION_COUNT,
        timestamp: new Date().toISOString()
      });
    }
    if (action === 'gettopgifts' || action === 'results' || action === 'query') {
      var name = String((e && e.parameter && e.parameter.name) || '').trim();
      return sgJsonResponse_(querySgGiftsByName_(name));
    }
    if (action === 'getgiftdirectory' || action === 'directory') {
      var includeAll = String((e && e.parameter && e.parameter.mode) || '').trim().toLowerCase() === 'all';
      return sgJsonResponse_(buildSgGiftDirectory_(includeAll));
    }
    return sgJsonResponse_({
      ok: false,
      error: '不支援的 action：' + action
    });
  } catch (err) {
    return sgJsonResponse_({
      ok: false,
      error: err && err.message ? err.message : String(err)
    });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  var locked = false;

  try {
    var payload = parseSgPayload_(e);
    var action = String(payload.action || 'submit').trim().toLowerCase();

    if (action === 'ping') {
      return sgJsonResponse_({
        ok: true,
        action: 'ping',
        sheetName: SG_RESPONSE_SHEET,
        questionCount: SG_QUESTION_COUNT,
        timestamp: new Date().toISOString()
      });
    }

    if (action === 'gettopgifts' || action === 'results' || action === 'query') {
      var qName = String(payload.name || '').trim();
      return sgJsonResponse_(querySgGiftsByName_(qName));
    }

    if (action === 'getgiftdirectory' || action === 'directory') {
      var postAll = String(payload.mode || '').trim().toLowerCase() === 'all';
      return sgJsonResponse_(buildSgGiftDirectory_(postAll));
    }

    if (action !== 'submit') {
      return sgJsonResponse_({
        ok: false,
        error: '不支援的 action：' + action
      });
    }

    var name = String(payload.name || '').trim();
    if (!name) {
      return sgJsonResponse_({ ok: false, error: '請填寫「我的名字是」。' });
    }
    if (name.length > 60) {
      return sgJsonResponse_({ ok: false, error: '名字長度不可超過 60 個字元。' });
    }

    var answers = payload.answers;
    if (!Array.isArray(answers) || answers.length !== SG_QUESTION_COUNT) {
      return sgJsonResponse_({
        ok: false,
        error: '作答題數不符，預期 ' + SG_QUESTION_COUNT + ' 題。'
      });
    }

    var normalizedAnswers = [];
    for (var i = 0; i < answers.length; i++) {
      var val = String(answers[i] == null ? '' : answers[i]).trim();
      if (!Object.prototype.hasOwnProperty.call(SG_VALID_SCORES, val)) {
        return sgJsonResponse_({
          ok: false,
          error: '第 ' + (i + 1) + ' 題選項無效：' + val
        });
      }
      normalizedAnswers.push(val);
    }

    locked = lock.tryLock(15000);
    if (!locked) {
      return sgJsonResponse_({
        ok: false,
        error: '系統忙碌中，請稍後再試一次。'
      });
    }

    var ss = getSgSpreadsheet_();
    var sheet = ss.getSheetByName(SG_RESPONSE_SHEET);
    if (!sheet) {
      return sgJsonResponse_({
        ok: false,
        error: '找不到工作表「' + SG_RESPONSE_SHEET + '」。'
      });
    }

    var now = new Date();
    var targetRow = findNextSgRow_(sheet);
    var rowValues = [now, name].concat(normalizedAnswers);

    sheet.getRange(targetRow, 1, 1, SG_EXPECTED_COLS).setValues([rowValues]);

    // 若「計算表」該列尚未預填 SUM 公式，自動從上一列向下補齊公式
    ensureCalcRowFormula_(ss, targetRow);

    SpreadsheetApp.flush();

    return sgJsonResponse_({
      ok: true,
      row: targetRow,
      name: name,
      timestamp: now.toISOString(),
      questionCount: SG_QUESTION_COUNT
    });
  } catch (err) {
    return sgJsonResponse_({
      ok: false,
      error: err && err.message ? err.message : String(err)
    });
  } finally {
    if (locked) {
      lock.releaseLock();
    }
  }
}

function querySgGiftsByName_(name) {
  var targetName = String(name || '').trim();
  if (!targetName) {
    return { ok: false, error: '請輸入要查詢的名字。' };
  }
  if (targetName.length > 60) {
    return { ok: false, error: '名字長度不可超過 60 個字元。' };
  }

  var ss = getSgSpreadsheet_();
  var sheet = ss.getSheetByName(SG_CALC_SHEET);
  if (!sheet) {
    return { ok: false, error: '找不到工作表「' + SG_CALC_SHEET + '」。' };
  }

  var data = sheet.getDataRange().getValues();
  if (!data || data.length < 2) {
    return { ok: false, error: '「計算表」尚無任何紀錄。' };
  }

  var header = data[0];
  var nameIndex = header.indexOf('名字');
  var timeIndex = header.indexOf('時間');
  if (nameIndex === -1 || timeIndex === -1) {
    return { ok: false, error: '未找到「名字」或「時間」欄位。' };
  }

  var targetCjk = extractSgCjkKey_(targetName);
  var targetLower = targetName.toLowerCase();

  var matchedRows = [];
  for (var r = 1; r < data.length; r++) {
    var rowName = String(data[r][nameIndex] == null ? '' : data[r][nameIndex]).trim();
    if (!rowName) continue;
    var isMatch = false;
    if (targetCjk) {
      // 模糊比對：只要中文字完全吻合即視為同一人（數字、英文字母、空白與符號皆不計入）
      isMatch = extractSgCjkKey_(rowName) === targetCjk;
    } else {
      // 純英文／數字名字（如 M0m0、Carolyn）保留不分大小寫精確比對
      isMatch = rowName.toLowerCase() === targetLower;
    }
    if (isMatch) {
      matchedRows.push({ rawName: rowName, row: data[r] });
    }
  }

  if (matchedRows.length === 0) {
    return { ok: false, error: '找不到名為「' + targetName + '」的紀錄。' };
  }

  matchedRows.sort(function (a, b) {
    return toTimeMs_(b.row[timeIndex]) - toTimeMs_(a.row[timeIndex]);
  });

  var records = matchedRows.map(function (entry) {
    var row = entry.row;
    var allScores = [];
    for (var i = 0; i < row.length; i++) {
      if (i !== nameIndex && i !== timeIndex && header[i] !== '' && typeof row[i] === 'number') {
        allScores.push({ title: String(header[i]).trim(), score: row[i] });
      }
    }
    var sorted = allScores.slice().sort(function (a, b) { return b.score - a.score; });
    var topScoreSet = [];
    for (var s = 0; s < sorted.length; s++) {
      if (topScoreSet.indexOf(sorted[s].score) === -1) {
        topScoreSet.push(sorted[s].score);
        if (topScoreSet.length === 3) break;
      }
    }
    var topResults = topScoreSet.map(function (sc, idx) {
      var titles = sorted.filter(function (item) { return item.score === sc; }).map(function (item) { return item.title; });
      return { rank: idx + 1, titles: titles, score: sc };
    });

    var tsVal = row[timeIndex];
    var tsIso = tsVal instanceof Date && !isNaN(tsVal.getTime())
      ? tsVal.toISOString()
      : String(tsVal || '');

    return {
      rawName: entry.rawName,
      timestamp: tsIso,
      topResults: topResults,
      allScores: allScores
    };
  });

  return {
    ok: true,
    name: targetName,
    latestTime: records[0].timestamp,
    recordCount: records.length,
    topResults: records[0].topResults,
    allScores: records[0].allScores,
    records: records
  };
}

function buildSgGiftDirectory_(includeAllRecords) {
  var ss = getSgSpreadsheet_();
  var sheet = ss.getSheetByName(SG_CALC_SHEET);
  if (!sheet) {
    return { ok: false, error: '找不到工作表「' + SG_CALC_SHEET + '」。' };
  }

  var data = sheet.getDataRange().getValues();
  if (!data || data.length < 2) {
    return { ok: false, error: '「計算表」尚無任何紀錄。' };
  }

  var header = data[0];
  var nameIndex = header.indexOf('名字');
  var timeIndex = header.indexOf('時間');
  if (nameIndex === -1 || timeIndex === -1) {
    return { ok: false, error: '未找到「名字」或「時間」欄位。' };
  }

  var giftCols = [];
  for (var c = 0; c < header.length; c++) {
    if (c === nameIndex || c === timeIndex) continue;
    var colName = String(header[c] == null ? '' : header[c]).trim();
    if (colName) {
      giftCols.push({ index: c, name: colName });
    }
  }

  // 先解析所有有效紀錄
  var allRecords = [];
  for (var r = 1; r < data.length; r++) {
    var rawName = String(data[r][nameIndex] == null ? '' : data[r][nameIndex]).trim();
    if (!rawName) continue;

    var cjkKey = extractSgCjkKey_(rawName);
    var personKey = cjkKey ? ('cjk:' + cjkKey) : ('raw:' + rawName.toLowerCase());
    var displayName = cjkKey || rawName;
    var tsVal = data[r][timeIndex];
    var tsMs = toTimeMs_(tsVal);
    var tsIso = tsVal instanceof Date && !isNaN(tsVal.getTime())
      ? tsVal.toISOString()
      : String(tsVal || '');

    var scores = [];
    for (var g = 0; g < giftCols.length; g++) {
      var val = data[r][giftCols[g].index];
      if (typeof val === 'number' && !isNaN(val)) {
        scores.push({ name: giftCols[g].name, score: val });
      }
    }
    if (scores.length === 0) continue;

    scores.sort(function (a, b) { return b.score - a.score; });

    // 歸類方式：只看分數前 3 高（可並列；排除 0 分）
    var topScoreValues = [];
    for (var s = 0; s < scores.length; s++) {
      if (scores[s].score <= 0) continue;
      if (topScoreValues.indexOf(scores[s].score) === -1) {
        topScoreValues.push(scores[s].score);
        if (topScoreValues.length === 3) break;
      }
    }

    var topGifts = [];
    for (var k = 0; k < scores.length; k++) {
      var rankIdx = topScoreValues.indexOf(scores[k].score);
      if (rankIdx !== -1) {
        topGifts.push({
          name: scores[k].name,
          rank: rankIdx + 1,
          score: scores[k].score
        });
      }
    }

    allRecords.push({
      personKey: personKey,
      name: displayName,
      rawName: rawName,
      timestamp: tsIso,
      tsMs: tsMs,
      topGifts: topGifts
    });
  }

  // 依時間新→舊排序
  allRecords.sort(function (a, b) { return b.tsMs - a.tsMs; });

  // 以純中文歸戶統計每人評量次數，並決定取用「每人最新一筆」或「全部紀錄」
  var countByPerson = {};
  var latestByPerson = {};
  for (var i = 0; i < allRecords.length; i++) {
    var rec = allRecords[i];
    countByPerson[rec.personKey] = (countByPerson[rec.personKey] || 0) + 1;
    if (!Object.prototype.hasOwnProperty.call(latestByPerson, rec.personKey)) {
      latestByPerson[rec.personKey] = rec;
    }
  }

  var activeRecords = includeAllRecords
    ? allRecords
    : Object.keys(latestByPerson).map(function (k) { return latestByPerson[k]; });

  // 初始化 23 項恩賜清單（保持試算表欄位順序）
  var giftMap = {};
  var giftList = [];
  for (var gi = 0; gi < giftCols.length; gi++) {
    var entry = { index: gi + 1, name: giftCols[gi].name, count: 0, members: [] };
    giftMap[giftCols[gi].name] = entry;
    giftList.push(entry);
  }

  for (var ri = 0; ri < activeRecords.length; ri++) {
    var personRec = activeRecords[ri];
    var totalCount = countByPerson[personRec.personKey] || 1;
    for (var ti = 0; ti < personRec.topGifts.length; ti++) {
      var tg = personRec.topGifts[ti];
      if (!giftMap[tg.name]) continue;
      giftMap[tg.name].members.push({
        name: personRec.name,
        rawName: personRec.rawName,
        rank: tg.rank,
        score: tg.score,
        timestamp: personRec.timestamp,
        tsMs: personRec.tsMs,
        recordCount: totalCount
      });
    }
  }

  for (var gl = 0; gl < giftList.length; gl++) {
    giftList[gl].members.sort(function (a, b) {
      if (a.rank !== b.rank) return a.rank - b.rank;
      if (b.score !== a.score) return b.score - a.score;
      return b.tsMs - a.tsMs;
    });
    // 移除內部排序欄位
    giftList[gl].members = giftList[gl].members.map(function (m) {
      return {
        name: m.name,
        rawName: m.rawName,
        rank: m.rank,
        score: m.score,
        timestamp: m.timestamp,
        recordCount: m.recordCount
      };
    });
    giftList[gl].count = giftList[gl].members.length;
  }

  return {
    ok: true,
    mode: includeAllRecords ? 'all' : 'latest',
    generatedAt: new Date().toISOString(),
    totalPeople: Object.keys(latestByPerson).length,
    totalRecords: allRecords.length,
    gifts: giftList
  };
}

function extractSgCjkKey_(str) {
  var matches = String(str || '').match(/[\u4e00-\u9fff\u3400-\u4dbf]+/g);
  return matches ? matches.join('') : '';
}

function toTimeMs_(val) {
  if (val instanceof Date && !isNaN(val.getTime())) {
    return val.getTime();
  }
  var parsed = new Date(val).getTime();
  return isNaN(parsed) ? 0 : parsed;
}

function getSgSpreadsheet_() {
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (active && active.getId() === SG_SPREADSHEET_ID) {
    return active;
  }
  return SpreadsheetApp.openById(SG_SPREADSHEET_ID);
}

function parseSgPayload_(e) {
  if (e && e.postData && typeof e.postData.contents === 'string' && e.postData.contents.trim()) {
    return JSON.parse(e.postData.contents);
  }
  if (e && e.parameter && typeof e.parameter.payload === 'string' && e.parameter.payload.trim()) {
    return JSON.parse(e.parameter.payload);
  }
  throw new Error('缺少 POST JSON 資料。');
}

function findNextSgRow_(sheet) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    return 2;
  }
  var values = sheet.getRange(1, 1, lastRow, 2).getValues();
  for (var r = values.length - 1; r >= 0; r--) {
    var colA = values[r][0];
    var colB = values[r][1];
    var hasA = colA !== '' && colA !== null && colA !== undefined;
    var hasB = colB !== '' && colB !== null && colB !== undefined;
    if (hasA || hasB) {
      return r + 2; // r is 0-indexed, next row is (r + 1) + 1
    }
  }
  return 2;
}

function ensureCalcRowFormula_(ss, targetRow) {
  if (targetRow < 3) return;
  var calcSheet = ss.getSheetByName(SG_CALC_SHEET);
  if (!calcSheet) return;
  var firstFormulaCell = calcSheet.getRange(targetRow, 3).getFormula();
  if (!firstFormulaCell) {
    var lastCol = calcSheet.getLastColumn();
    if (lastCol >= 3) {
      var prevRange = calcSheet.getRange(targetRow - 1, 3, 1, lastCol - 2);
      var targetRange = calcSheet.getRange(targetRow, 3, 1, lastCol - 2);
      prevRange.copyTo(targetRange, SpreadsheetApp.CopyPasteType.PASTE_FORMULA, false);
    }
  }
}

function sgJsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
