/**
 * Firebase-backed attendance staging.
 *
 * Browser clients write one deterministic child per scope + UID. GAS reads
 * the scope snapshot every few seconds, applies one idempotent mutation plan
 * to SYNC_TEMP, then conditionally removes only the snapshot it processed.
 */
const ATTENDANCE_TEMP_FLUSH_INTERVAL_MS = 30000;
const ATTENDANCE_TEMP_TTL_MS = 6 * 60 * 60 * 1000;
const ATTENDANCE_PENDING_LOCK_MS = 10 * 60 * 1000;
const ATTENDANCE_TEMP_ROOT = 'attendanceTemp';

function _normalizeAttendanceTempDate(dateStr) {
  const raw = String(dateStr || '').trim().replace(/-/g, '/');
  const match = raw.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
  if (match) return match[1] + '/' + Number(match[2]) + '/' + Number(match[3]);
  const now = new Date();
  return now.getFullYear() + '/' + (now.getMonth() + 1) + '/' + now.getDate();
}

function _attendanceTempDateDash(dateStr) {
  const slash = _normalizeAttendanceTempDate(dateStr).split('/');
  return slash[0] + '-' + String(slash[1]).padStart(2, '0') + '-' + String(slash[2]).padStart(2, '0');
}

function _attendanceTempScopeParts(scope) {
  const raw = String(scope || '').trim();
  const match = raw.match(/^(.*)\|date:(\d{4}-\d{2}-\d{2})$/);
  return match
    ? { scope: raw, type: match[1], date: _normalizeAttendanceTempDate(match[2]) }
    : { scope: raw, type: raw, date: _normalizeAttendanceTempDate() };
}

function _attendanceTempScopeForDate(type, dateStr) {
  const raw = String(type || '').trim();
  if (!raw || raw.indexOf('AGM:') === 0 || raw.indexOf('|date:') !== -1) return raw;
  return raw + '|date:' + _attendanceTempDateDash(dateStr);
}

function _attendanceTempScopeKey(scope) {
  const value = String(scope || '').trim();
  if (!value || value.length > 120) throw new Error('無效的點名暫存場次');
  return encodeURIComponent(value);
}

function _isValidAttendanceTempKey(value, scope) {
  const normalized = String(value || '').trim().toUpperCase();
  const isAgmScope = String(scope || '').trim().indexOf('AGM:') === 0;
  return isAgmScope
    ? /^(CAT\d+-\d+|LK\d+)$/i.test(normalized)
    : /^LK\d+$/i.test(normalized);
}

function _attendanceTempUidKey(uid, scope) {
  const value = String(uid || '').trim().toUpperCase();
  if (!_isValidAttendanceTempKey(value, scope)) throw new Error('無效的點名 UID');
  return encodeURIComponent(value);
}

function _attendanceTempUrl(scope) {
  return FIREBASE_DB_URL + '/' + ATTENDANCE_TEMP_ROOT + '/' + _attendanceTempScopeKey(scope) + '.json';
}

function _attendanceTempEntryUrl(scope, uid) {
  return _attendanceTempUrl(scope).replace(/\.json$/, '/' + _attendanceTempUidKey(uid, scope) + '.json');
}

function writeAttendanceTempTombstone(type, dateStr, uid, operatorId) {
  const normalizedUid = String(uid || '').trim().toUpperCase();
  const scope = _attendanceTempScopeForDate(type, dateStr);
  if (!_isValidAttendanceTempKey(normalizedUid, scope)) throw new Error('attendance temp tombstone UID is invalid');
  const token = _getFirebaseAccessToken();
  for (let attempt = 0; attempt < 3; attempt++) {
    const read = UrlFetchApp.fetch(_attendanceTempEntryUrl(scope, normalizedUid), {
      method: 'get',
      headers: { Authorization: 'Bearer ' + token, 'X-Firebase-ETag': 'true' },
      muteHttpExceptions: true
    });
    const readStatus = read.getResponseCode();
    if (readStatus !== 404 && (readStatus < 200 || readStatus >= 300)) {
      throw new Error('Firebase attendance tombstone GET HTTP ' + readStatus);
    }
    const headers = read.getHeaders ? read.getHeaders() : {};
    const etag = headers['ETag'] || headers['etag'] || null;
    const current = readStatus === 404 ? null : (JSON.parse(read.getContentText() || 'null') || null);
    const now = Date.now();
    if (current && Number(current.lockedUntil || 0) > now && current.checked === true
      && String(current.ownerId || current.operatorId || '') !== String(operatorId || '')) {
      throw new Error('attendance tombstone is locked by another operator');
    }
    const payload = {
      schemaVersion: 2,
      uid: normalizedUid,
      checked: false,
      state: 'none',
      source: 'manual',
      ownerId: '',
      lastActionBy: String(operatorId || ''),
      operatorId: String(operatorId || ''),
      requestId: 'revoke:' + scope + ':' + normalizedUid + ':' + now,
      revision: Number(current && current.revision || 0) + 1,
      updatedAt: now,
      lockedUntil: 0,
      expiresAt: now + ATTENDANCE_TEMP_TTL_MS
    };
    const options = {
      method: 'put',
      contentType: 'application/json',
      headers: { Authorization: 'Bearer ' + token },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    };
    if (etag) options.headers['If-Match'] = etag;
    const write = UrlFetchApp.fetch(_attendanceTempEntryUrl(scope, normalizedUid), options);
    const status = write.getResponseCode();
    if (status === 412) continue;
    if (status < 200 || status >= 300) throw new Error('Firebase attendance tombstone PUT HTTP ' + status);
    return payload;
  }
  throw new Error('Firebase attendance tombstone conflict after retries');
}

function _readAttendanceTempSnapshot(scope) {
  const token = _getFirebaseAccessToken();
  const response = UrlFetchApp.fetch(_attendanceTempUrl(scope), {
    method: 'get',
    headers: {
      Authorization: 'Bearer ' + token,
      'X-Firebase-ETag': 'true'
    },
    muteHttpExceptions: true
  });
  const status = response.getResponseCode();
  if (status === 404) return { entries: {}, etag: null };
  if (status < 200 || status >= 300) throw new Error('Firebase attendance temp GET HTTP ' + status);
  const text = response.getContentText();
  const headers = response.getHeaders ? response.getHeaders() : {};
  return {
    entries: text ? (JSON.parse(text) || {}) : {},
    etag: headers['ETag'] || headers['etag'] || null
  };
}

function _normalizeAttendanceTempEntry(raw, key, now, scope) {
  if (!raw || typeof raw !== 'object') return null;
  let uid = String(raw.uid || key || '').trim().toUpperCase();
  try { uid = decodeURIComponent(uid); } catch (e) {}
  if (!_isValidAttendanceTempKey(uid, scope)) return null;
  const updatedAt = Number(raw.updatedAt || 0);
  const expiresAt = Number(raw.expiresAt || 0);
  return {
    schemaVersion: Number(raw.schemaVersion || 1),
    key: String(key || _attendanceTempUidKey(uid, scope)),
    uid: uid,
    checked: raw.checked === true,
    state: raw.state === 'pending' || raw.checked === true ? 'pending' : 'none',
    source: raw.source === 'qr' ? 'qr' : 'manual',
    ownerId: String(raw.ownerId || raw.operatorId || '').trim(),
    lastActionBy: String(raw.lastActionBy || raw.operatorId || '').trim(),
    operatorId: String(raw.operatorId || '').trim(),
    requestId: String(raw.requestId || '').trim(),
    revision: Math.max(0, Math.floor(Number(raw.revision) || 0)),
    updatedAt: updatedAt || now,
    lockedUntil: Number(raw.lockedUntil || 0),
    expiresAt: expiresAt || (now + ATTENDANCE_TEMP_TTL_MS)
  };
}

/**
 * Pure mutation planner used by both the batch writer and local tests.
 * rows includes the SYNC_TEMP header row.
 */
function _buildAttendanceTempMutationPlan(rows, entries, type, now, dateStr) {
  const currentRows = Array.isArray(rows) ? rows : [];
  const existing = {};
  const deletes = [];
  const upserts = [];
  const appends = [];
  const expired = [];
  const ackKeys = [];
  const blockedKeys = [];
  const currentTime = Number(now || Date.now());
  const requestedDate = _normalizeAttendanceTempDate(dateStr);
  const legacyDate = _normalizeAttendanceTempDate();

  for (let i = 1; i < currentRows.length; i++) {
    const row = currentRows[i] || [];
    const rowType = String(row[2] || '').trim();
    const rowDate = row[9] ? _normalizeAttendanceTempDate(row[9]) : legacyDate;
    if (rowType !== String(type || '').trim() || rowDate !== requestedDate) continue;
    const uid = String(row[0] || '').trim().toUpperCase();
    if (!_isValidAttendanceTempKey(uid, type)) continue;
    if (!existing[uid]) existing[uid] = {
      rowNumber: i + 1,
      status: String(row[1] || '').trim().toLowerCase(),
      source: String(row[5] || 'manual').trim() || 'manual',
      revision: Math.max(0, Math.floor(Number(row[6]) || 0)),
      lockedUntil: Number(row[7] || 0),
      ownerId: String(row[8] || row[4] || '').trim()
    };
    else deletes.push(i + 1);
  }

  Object.keys(entries || {}).forEach(key => {
    const entry = _normalizeAttendanceTempEntry(entries[key], key, currentTime, type);
    if (!entry) return;
    if (entry.expiresAt <= currentTime) {
      expired.push(entry.uid);
      ackKeys.push(entry.key);
      return;
    }

    const old = existing[entry.uid];
    if (old && entry.revision > 0 && old.revision >= entry.revision) {
      ackKeys.push(entry.key);
      return;
    }
    if (entry.checked && old && String(type || '').indexOf('AGM:') === 0 && old.status === 'leave') {
      blockedKeys.push(entry.key);
      return;
    }
    if (!entry.checked && old && old.status === 'leave') {
      ackKeys.push(entry.key);
      return;
    }

    if (entry.checked) {
      const values = [
        'checked', type, new Date(entry.updatedAt), entry.operatorId,
        entry.source, entry.revision, entry.lockedUntil, entry.ownerId, requestedDate
      ];
      if (old) upserts.push({ rowNumber: old.rowNumber, values: values });
      else appends.push([entry.uid].concat(values));
    } else if (old) {
      deletes.push(old.rowNumber);
    }
    ackKeys.push(entry.key);
  });

  return {
    upserts: upserts,
    appends: appends,
    deletes: Array.from(new Set(deletes)).sort((a, b) => b - a),
    expired: expired,
    ackKeys: ackKeys,
    blockedKeys: blockedKeys
  };
}

function _ackAttendanceTempSnapshot(scope, etag, keys) {
  const uniqueKeys = Array.from(new Set(keys || [])).filter(Boolean);
  if (!etag || !uniqueKeys.length) return { removed: 0, conflict: false };
  const updates = {};
  uniqueKeys.forEach(key => { updates[_attendanceTempUidKey(key.replace(/^.*\//, ''), scope)] = null; });
  const token = _getFirebaseAccessToken();
  const response = UrlFetchApp.fetch(_attendanceTempUrl(scope), {
    method: 'patch',
    contentType: 'application/json',
    headers: {
      Authorization: 'Bearer ' + token,
      'If-Match': etag
    },
    payload: JSON.stringify(updates),
    muteHttpExceptions: true
  });
  const status = response.getResponseCode();
  if (status === 412) return { removed: 0, conflict: true };
  if (status < 200 || status >= 300) throw new Error('Firebase attendance temp ACK HTTP ' + status);
  return { removed: uniqueKeys.length, conflict: false };
}

function _applyAttendanceTempPlan(sheet, plan) {
  (plan.upserts || []).forEach(item => sheet.getRange(item.rowNumber, 2, 1, 9).setValues([item.values]));
  if (plan.appends && plan.appends.length) {
    const startRow = Math.max(2, sheet.getLastRow() + 1);
    sheet.getRange(startRow, 1, plan.appends.length, 10).setValues(plan.appends);
  }
  (plan.deletes || []).forEach(rowNumber => {
    if (rowNumber > 1 && rowNumber <= sheet.getLastRow()) sheet.deleteRow(rowNumber);
  });
}

function _ensureAttendanceTempHeader(sheet) {
  const headers = ['UID', '狀態', '類別', '時間', '操作者', '來源', 'revision', 'lockedUntil', 'ownerId', 'date'];
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    return;
  }
  if (sheet.getLastColumn() < headers.length) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  }
}

function flushAttendanceTemp(type, userId) {
  const scope = String(type || '').trim();
  const scopeParts = _attendanceTempScopeParts(scope);
  if (!scope) throw new Error('點名暫存場次不可為空');
  const now = Date.now();
  const ss = getSS();
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  let snapshot;
  let plan;
  try {
    const sheet = ss.getSheetByName('SYNC_TEMP') || ss.insertSheet('SYNC_TEMP');
    _ensureAttendanceTempHeader(sheet);
    snapshot = _readAttendanceTempSnapshot(scope);
    if (sheet.getLastRow() === 0) sheet.appendRow(['UID', '狀態', '類別', '時間', '操作者']);
    const rows = sheet.getDataRange().getValues();
    plan = _buildAttendanceTempMutationPlan(rows, snapshot.entries, scopeParts.type, now, scopeParts.date);
    _applyAttendanceTempPlan(sheet, plan);
  } finally {
    lock.releaseLock();
  }

  const ack = _ackAttendanceTempSnapshot(scope, snapshot.etag, plan.ackKeys);
  return {
    ok: true,
    scope: scope,
    readCount: Object.keys(snapshot.entries || {}).length,
    persistedCount: (plan.upserts || []).length + (plan.appends || []).length,
    deletedCount: (plan.deletes || []).length,
    expiredCount: (plan.expired || []).length,
    blockedCount: (plan.blockedKeys || []).length,
    removedFromFirebase: ack.removed,
    firebaseConflict: ack.conflict,
    intervalMs: ATTENDANCE_TEMP_FLUSH_INTERVAL_MS
  };
}

/** Read Firebase temp for list APIs; Sheet remains the durable fallback. */
function getFirebaseAttendanceTempData(type, dateStr) {
  const scope = _attendanceTempScopeForDate(type, dateStr);
  const snapshot = _readAttendanceTempSnapshot(scope);
  const result = {};
  const now = Date.now();
  Object.keys(snapshot.entries || {}).forEach(key => {
    const entry = _normalizeAttendanceTempEntry(snapshot.entries[key], key, now, scope);
    if (!entry || entry.expiresAt <= now) return;
    result[entry.uid] = {
      checked: entry.checked,
      operatorId: entry.operatorId,
      source: entry.source,
      ownerId: entry.ownerId,
      revision: entry.revision,
      updatedAt: entry.updatedAt,
      lockedUntil: entry.lockedUntil,
      expiresAt: entry.expiresAt
    };
  });
  return result;
}
