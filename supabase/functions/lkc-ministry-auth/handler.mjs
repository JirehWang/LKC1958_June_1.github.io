function reply(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
  });
}

// Server-side ministry code authorization handler.
// Credentials and raw database errors are never returned.
export function createMinistryAuthHandler({ getPageCodes, verifyUnlockCode }) {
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

      return reply({ success: false, message: '不支援的操作' }, 400);
    } catch (error) {
      if (error?.code === '42501') return reply({ success: false, message: '最高權限代碼錯誤' }, 403);
      return reply({ success: false, message: '無法完成操作，請稍後再試' }, 500);
    }
  };
}
