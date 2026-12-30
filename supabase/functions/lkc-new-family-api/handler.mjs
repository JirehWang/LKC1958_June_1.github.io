const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const LOGIN_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const LOGIN_MAX_FAILURES = 8;

const FIELD_MAP = {
  '姓名': 'name',
  '性別': 'gender',
  '聚會別': 'service_type',
  '職業': 'occupation',
  '年齡': 'age_group',
  '是否曾接觸教會': 'contacted_church_before',
  '來訪原因': 'visit_reason',
  '關懷同工': 'assigned_staff',
  '地址': 'address',
  '市話': 'tel',
  '手機': 'phone',
  '首次來訪日': 'first_visit_date',
  '結案日期': 'closed_date',
  '落戶狀態': 'settlement_status',
  '邀約人': 'inviter',
  '備註': 'notes',
  '會友狀態': 'member_status',
  '點名編號': 'member_code',
  '現行小組': 'current_group'
};

function base64UrlEncode(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(text) {
  const padded = text.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((text.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function timingSafeEqualStr(a, b) {
  const ab = encoder.encode(String(a || ''));
  const bb = encoder.encode(String(b || ''));
  const maxLen = Math.max(ab.length, bb.length);
  let diff = ab.length ^ bb.length;
  for (let i = 0; i < maxLen; i++) {
    diff |= (ab[i] || 0) ^ (bb[i] || 0);
  }
  return diff === 0;
}

async function importHmacKey(secret) {
  return await crypto.subtle.importKey(
    'raw',
    encoder.encode(String(secret)),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
}

export async function signSessionToken(secret, now = Date.now(), ttlMs = SESSION_TTL_MS) {
  const payload = { sub: 'new-family-staff', iat: now, exp: now + ttlMs };
  const payloadB64 = base64UrlEncode(encoder.encode(JSON.stringify(payload)));
  const key = await importHmacKey(secret);
  const sigBuf = await crypto.subtle.sign('HMAC', key, encoder.encode(payloadB64));
  const sigB64 = base64UrlEncode(new Uint8Array(sigBuf));
  return { token: `${payloadB64}.${sigB64}`, expiresAt: payload.exp };
}

export async function verifySessionToken(token, secret, now = Date.now()) {
  if (typeof token !== 'string' || !secret) return { ok: false };
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return { ok: false };
  try {
    const key = await importHmacKey(secret);
    const sigBuf = await crypto.subtle.sign('HMAC', key, encoder.encode(parts[0]));
    const expectedSig = base64UrlEncode(new Uint8Array(sigBuf));
    if (!timingSafeEqualStr(expectedSig, parts[1])) return { ok: false };
    const payload = JSON.parse(decoder.decode(base64UrlDecode(parts[0])));
    if (!payload || payload.sub !== 'new-family-staff') return { ok: false };
    if (!Number.isFinite(payload.exp) || payload.exp <= now) return { ok: false };
    return { ok: true, expiresAt: payload.exp };
  } catch {
    return { ok: false };
  }
}

export function getTaiwanDateParts(dateInput) {
  const d = dateInput ? new Date(dateInput) : new Date();
  const safeDate = Number.isNaN(d.getTime()) ? new Date() : d;
  const formatter = new Intl.DateTimeFormat('zh-TW', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
  const parts = formatter.formatToParts(safeDate);
  const year = parts.find(p => p.type === 'year').value;
  const month = parts.find(p => p.type === 'month').value;
  const day = parts.find(p => p.type === 'day').value;
  return { ymd: `${year}-${month}-${day}`, prefix: `${year}${month}${day}` };
}

export function mapDbToCase(r, idx = 0) {
  return {
    id: r.id,
    rowNumber: r.row_number || (idx + 2),
    '姓名': r.name || '',
    '聚會別': r.service_type || '',
    '性別': r.gender || '',
    '職業': r.occupation || '',
    '年齡': r.age_group || '',
    '是否曾接觸教會': r.contacted_church_before || '',
    '來訪原因': r.visit_reason || '',
    '表單號': r.form_number ? Number(r.form_number) || r.form_number : '',
    '關懷同工': r.assigned_staff || '',
    '地址': r.address || '',
    '市話': r.tel || '',
    '手機': r.phone || '',
    '首次來訪日': r.first_visit_date ? String(r.first_visit_date).slice(0, 10) : '',
    '結案日期': r.closed_date ? String(r.closed_date).slice(0, 10) : '',
    '落戶狀態': r.settlement_status || '',
    '邀約人': r.inviter || '',
    '備註': r.notes || '',
    '會友狀態': r.member_status || '',
    '點名編號': r.member_code || '',
    '現行小組': r.current_group || ''
  };
}

function buildUpdateData(vals) {
  const updateData = { updated_at: new Date().toISOString() };
  for (const [formKey, dbCol] of Object.entries(FIELD_MAP)) {
    if (vals && vals[formKey] !== undefined) {
      if (dbCol === 'first_visit_date' || dbCol === 'closed_date') {
        updateData[dbCol] = vals[formKey] ? String(vals[formKey]).slice(0, 10) : null;
      } else {
        updateData[dbCol] = String(vals[formKey] || '').trim();
      }
    }
  }
  if (vals && vals['表單號'] !== undefined && vals['表單號'] !== '') {
    updateData.form_number = String(vals['表單號']).trim();
  }
  return updateData;
}

function reply(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store'
    }
  });
}

export function createRateLimiter(nowFn = () => Date.now()) {
  const buckets = new Map();
  return {
    isBlocked(key) {
      const entry = buckets.get(key);
      if (!entry) return false;
      if (nowFn() - entry.windowStart > LOGIN_WINDOW_MS) {
        buckets.delete(key);
        return false;
      }
      return entry.count >= LOGIN_MAX_FAILURES;
    },
    recordFailure(key) {
      const now = nowFn();
      const entry = buckets.get(key);
      if (!entry || now - entry.windowStart > LOGIN_WINDOW_MS) {
        buckets.set(key, { count: 1, windowStart: now });
      } else {
        entry.count += 1;
      }
    },
    clear(key) {
      buckets.delete(key);
    }
  };
}

export function createNewFamilyApiHandler({
  staffCode,
  sessionSecret,
  db,
  backupToGas = null,
  deferTask = null,
  nowFn = () => Date.now(),
  limiter = createRateLimiter(nowFn)
}) {

  function safeBackup(action, payload) {
    if (typeof backupToGas !== 'function') {
      console.warn('[lkc-new-family-api] background backup disabled (GAS_SHARED_TOKEN missing):', action);
      return;
    }
    const task = Promise.resolve()
      .then(() => backupToGas(action, payload))
      .then(res => {
        if (res && (res.success === false || res.error)) {
          console.warn('[lkc-new-family-api] background backup rejected:', action, res.message || res.error);
        }
      })
      .catch(err => {
        // Backup failure must never leak details or break primary DB commits.
        console.warn('[lkc-new-family-api] background backup failed:', action, err && err.message ? err.message : '');
      });
    if (typeof deferTask === 'function') {
      try {
        deferTask(task);
      } catch {
        // Scheduling failure must not break primary DB commits.
      }
      return undefined;
    }
    return task;
  }

  return async request => {
    if (request.method !== 'POST') {
      return reply({ success: false, message: '不支援的請求' }, 405);
    }

    if (!staffCode || !sessionSecret) {
      return reply({ success: false, message: '系統尚未完成驗證設定' }, 503);
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return reply({ success: false, message: '請求格式錯誤' }, 400);
    }

    const action = typeof body?.action === 'string' ? body.action.trim() : '';
    const data = body?.data && typeof body.data === 'object' ? body.data : {};
    const clientIp = (request.headers.get('x-forwarded-for') || 'unknown').split(',')[0].trim();

    if (action === 'login') {
      if (limiter.isBlocked(clientIp)) {
        return reply({ success: false, message: '錯誤次數過多，請 10 分鐘後再試' }, 429);
      }
      const code = typeof body?.code === 'string' ? body.code.trim() : '';
      if (!code || code.length > 256) {
        limiter.recordFailure(clientIp);
        return reply({ success: false, message: '請輸入驗證碼' }, 400);
      }
      if (!timingSafeEqualStr(code, staffCode)) {
        limiter.recordFailure(clientIp);
        return reply({ success: false, message: '驗證碼錯誤' }, 403);
      }
      limiter.clear(clientIp);
      const issued = await signSessionToken(sessionSecret, nowFn());
      return reply({ success: true, token: issued.token, expiresAt: issued.expiresAt }, 200);
    }

    // All non-login actions require a valid HMAC-signed session token.
    const authHeader = request.headers.get('x-staff-session') || '';
    const sessionToken = authHeader || (typeof body?.sessionToken === 'string' ? body.sessionToken : '');
    const check = await verifySessionToken(sessionToken, sessionSecret, nowFn());
    if (!check.ok) {
      return reply({ success: false, message: '尚未登入或登入已逾時，請重新輸入驗證碼', code: 'SESSION_INVALID' }, 401);
    }

    try {
      if (action === 'verifySession') {
        return reply({ success: true, expiresAt: check.expiresAt }, 200);
      }

      if (action === 'getTrackingCases') {
        const rows = await db.getTrackingCases();
        return reply({ success: true, data: rows.map(mapDbToCase) }, 200);
      }

      if (action === 'getClosedCases') {
        const startDate = typeof data.startDate === 'string' ? data.startDate.slice(0, 10) : '';
        const endDate = typeof data.endDate === 'string' ? data.endDate.slice(0, 10) : '';
        const rows = await db.getClosedCases({ startDate, endDate });
        return reply({ success: true, data: rows.map(mapDbToCase) }, 200);
      }

      if (action === 'submitNewFamily') {
        const { ymd: firstVisitDate, prefix: datePrefix } = getTaiwanDateParts(data['首次來訪日']);
        const serviceType = String(data['聚會別'] || '').trim();
        const serviceCode = serviceType.includes('聯合')
          ? '0'
          : (serviceType === '華語' ? '2' : (serviceType === '台語' ? '1' : (serviceType.includes('學') || serviceType.includes('青') ? '3' : '1')));
        const basePrefix = `${datePrefix}${serviceCode}`;
        const result = await db.submitNewFamily(data, { basePrefix, firstVisitDate, serviceType });
        await safeBackup('submitNewFamily', { ...data, '表單號': result.formNumber, rowNumber: result.rowNumber });
        return reply({ success: true, message: '已新增到追蹤中', formNumber: result.formNumber }, 200);
      }

      if (action === 'updateTrackingCase' || action === 'updateClosedCase') {
        const vals = data.values && typeof data.values === 'object' ? data.values : data;
        const updateData = buildUpdateData(vals);
        const match = {
          id: data.id || null,
          formNumber: String(data['表單號'] || data.formNumber || data.form_number || vals.formNumber || vals['表單號'] || '').trim(),
          name: String(data.name || data['姓名'] || vals['姓名'] || '').trim(),
          rowNumber: Number(data.rowNumber || data.row_number || vals.rowNumber || 0)
        };
        if (!match.id && !match.formNumber && !match.name && !match.rowNumber) {
          return reply({ success: false, message: '缺少欲更新案件的識別資訊' }, 400);
        }
        const targetRowNumber = await db.updateCase(match, updateData);
        await safeBackup(action, { ...data, rowNumber: targetRowNumber, row_number: targetRowNumber });
        return reply({ success: true, message: action === 'updateClosedCase' ? '已結案資料已更新' : '追蹤中資料已更新' }, 200);
      }

      if (action === 'deleteTrackingCase') {
        const match = {
          id: data.id || null,
          formNumber: String(data.formNumber || data.form_number || data['表單號'] || '').trim(),
          name: String(data.name || data['姓名'] || '').trim(),
          rowNumber: Number(data.rowNumber || 0)
        };
        if (!match.id && !match.formNumber && !match.name && !match.rowNumber) {
          return reply({ success: false, message: '未提供欲刪除案件之識別資料' }, 400);
        }
        await db.deleteCase(match);
        await safeBackup('deleteTrackingCase', data);
        return reply({ success: true, message: '已刪除追蹤中資料' }, 200);
      }

      if (action === 'markTrackingMemberStatuses') {
        const items = Array.isArray(data.items) ? data.items : (Array.isArray(data) ? data : []);
        if (!items.length) {
          return reply({ success: false, message: '沒有可標記的追蹤資料' }, 400);
        }
        const updated = await db.markMemberStatuses(items);
        await safeBackup('markTrackingMemberStatuses', data);
        return reply({ success: true, message: `已標記 ${updated} 筆會友名單狀態` }, 200);
      }

      if (action === 'closeCases') {
        const { ymd: closedDate } = getTaiwanDateParts();
        const count = await db.closeCases(data, closedDate);
        await safeBackup('closeCases', data);
        return reply({ success: true, message: `已結案 ${count} 筆資料` }, 200);
      }

      if (action === 'syncExistingMemberCodes') {
        if (typeof backupToGas !== 'function') {
          return reply({ success: false, message: '同步服務尚未設定' }, 503);
        }
        const gasRes = await backupToGas('syncExistingMemberCodes', data);
        return reply(gasRes || { success: false, message: '同步失敗' }, 200);
      }

      return reply({ success: false, message: '不支援的操作' }, 400);
    } catch {
      return reply({ success: false, message: '無法完成操作，請稍後再試' }, 500);
    }
  };
}
