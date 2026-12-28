function reply(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
  });
}

function normalizeMemberEntry(entry) {
  let obj = entry;
  if (typeof entry === 'string') {
    const trimmed = entry.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith('{')) {
      try { obj = JSON.parse(trimmed); } catch (_) { obj = { name: trimmed }; }
    } else {
      obj = { name: trimmed };
    }
  }
  if (!obj || typeof obj !== 'object') return null;
  const name = typeof obj.name === 'string' ? obj.name.trim() : '';
  if (!name || name.length > 100) return null;
  const uid = typeof obj.uid === 'string' ? obj.uid.trim().slice(0, 64) : '';
  const role = typeof obj.role === 'string' && obj.role.trim() ? obj.role.trim().slice(0, 64) : '一般同工';
  return uid ? { uid, name, role } : { name, role };
}

export function parseCustomMembers(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.map(normalizeMemberEntry).filter(Boolean);
}

// Server-side ministry code authorization handler.
// Credentials and raw database errors are never returned.
export function createMinistryAuthHandler({
  getPageCodes,
  verifyUnlockCode,
  getPageCustomMembers,
  savePageCustomMembers
}) {
  return async request => {
    if (request.method !== 'POST') return reply({ success: false, message: '不支援的請求' }, 405);
    let body;
    try { body = await request.json(); } catch (_) { return reply({ success: false, message: '請求格式錯誤' }, 400); }

    const action = typeof body?.action === 'string' ? body.action.trim() : '';
    try {
      if (action === 'getPageCodes') {
        const masterCode = typeof body?.masterCode === 'string' ? body.masterCode.trim() : '';
        if (!masterCode || masterCode.length > 256) {
          return reply({ success: false, message: '請提供最高權限代碼' }, 400);
        }
        const rows = await getPageCodes({ masterCode });
        const pages = (Array.isArray(rows) ? rows : []).map(r => ({
          uuid: r.uuid,
          pageName: r.page_name,
          pageId: r.page_id
        }));
        return reply({ success: true, pages }, 200);
      }

      if (action === 'verifyUnlockCode') {
        const identifier = typeof body?.identifier === 'string' ? body.identifier.trim() : '';
        const code = typeof body?.code === 'string' ? body.code.trim() : '';
        if (!code || code.length > 256 || identifier.length > 200) {
          return reply({ success: false, message: '請提供有效代碼' }, 400);
        }
        const valid = await verifyUnlockCode({ identifier, code });
        return valid ? reply({ success: true }, 200) : reply({ success: false, message: '代碼錯誤' }, 403);
      }

      if (action === 'getCustomMembers') {
        const identifier = typeof body?.identifier === 'string' ? body.identifier.trim() : '';
        const code = typeof body?.code === 'string' ? body.code.trim() : '';
        if (!identifier || !code || code.length > 256 || identifier.length > 200) {
          return reply({ success: false, message: '請提供有效分頁與代碼' }, 400);
        }
        const valid = await verifyUnlockCode({ identifier, code });
        if (!valid) return reply({ success: false, message: '代碼錯誤' }, 403);
        const row = await getPageCustomMembers({ identifier });
        if (!row) return reply({ success: false, message: '找不到分頁' }, 404);
        return reply({
          success: true,
          pageName: row.page_name,
          customMembers: parseCustomMembers(row.custom_members),
          prompt: typeof row.prompt === 'string' ? row.prompt : ''
        }, 200);
      }

      if (action === 'saveCustomMembers') {
        const identifier = typeof body?.identifier === 'string' ? body.identifier.trim() : '';
        const code = typeof body?.code === 'string' ? body.code.trim() : '';
        const rawMembers = body?.members;
        if (!identifier || !code || code.length > 256 || identifier.length > 200) {
          return reply({ success: false, message: '請提供有效分頁與代碼' }, 400);
        }
        if (!Array.isArray(rawMembers) || rawMembers.length > 500) {
          return reply({ success: false, message: '名單格式錯誤' }, 400);
        }
        const valid = await verifyUnlockCode({ identifier, code });
        if (!valid) return reply({ success: false, message: '代碼錯誤' }, 403);
        const normalized = parseCustomMembers(rawMembers);
        const serialized = normalized.map(m => JSON.stringify(m));
        const saved = await savePageCustomMembers({ identifier, members: serialized });
        if (!saved) return reply({ success: false, message: '找不到分頁' }, 404);
        return reply({
          success: true,
          pageName: saved.page_name,
          customMembers: normalized
        }, 200);
      }

      return reply({ success: false, message: '不支援的操作' }, 400);
    } catch (error) {
      if (error?.code === '42501') return reply({ success: false, message: '最高權限代碼錯誤' }, 403);
      return reply({ success: false, message: '無法完成操作，請稍後再試' }, 500);
    }
  };
}
