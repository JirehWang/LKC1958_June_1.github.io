/**
 * LKC 恩賜評量問卷寫入端點（與既有的 gift.js / index.html 查詢頁並存）
 * - 既有 gift.js 保留 doGet()、getTopGifts(name)、getGiftDescriptions()
 * - 本檔新增 doPost(e)，將前端作答寫入「恩賜評量」分頁，自動觸發「對照表」與「計算表」公式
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
