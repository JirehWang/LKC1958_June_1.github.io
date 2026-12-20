function reply(body, status) {
  return new Response(JSON.stringify(body), {status, headers:{'Content-Type':'application/json', 'Cache-Control':'no-store'}});
}

// Dependencies are server-side operations. Credentials and raw errors are never returned.
export function createGroupWriteHandler({verify, findByCode, replace}) {
  return async request => {
    if (request.method !== 'POST') return reply({success:false, message:'不支援的請求'}, 405);
    let body;
    try { body = await request.json(); } catch (_) { return reply({success:false, message:'請求格式錯誤'}, 400); }
    const groupName = typeof body?.groupName === 'string' ? body.groupName.trim() : '';
    const groupCode = typeof body?.groupCode === 'string' ? body.groupCode.trim() : '';
    if (body?.action === 'findGroupByCode') {
      if (!groupCode || groupCode.length > 256) {
        return reply({success:false, message:'請提供小組代碼'}, 400);
      }
      try {
        const match = typeof findByCode === 'function' ? await findByCode({groupCode}) : null;
        if (!match || !match.group_name) {
          return reply({success:false, message:'查無此小組代碼'}, 404);
        }
        return reply({success:true, groupName:match.group_name, groupType:match.group_type || '一般小組'}, 200);
      } catch (_) {
        return reply({success:false, message:'無法完成操作，請稍後再試'}, 500);
      }
    }
    if (!groupName || groupName.length > 200 || !groupCode || groupCode.length > 256) {
      return reply({success:false, message:'請提供小組與代碼'}, 400);
    }
    const credentials = {groupName, groupCode};
    try {
      if (body.action === 'verifyGroup') {
        const valid = await verify(credentials);
        return valid ? reply({success:true}, 200) : reply({success:false, message:'小組驗證失敗'}, 403);
      }
      if (body.action !== 'replaceMembers' || !Array.isArray(body.members) || body.members.length > 1000) {
        return reply({success:false, message:'不支援的操作或名單格式錯誤'}, 400);
      }
      const allowEmpty = body.allowEmpty === true;
      if (body.members.length === 0 && !allowEmpty) return reply({success:false, message:'清空名單需要明確確認'}, 400);
      const count = await replace({...credentials, members:body.members, allowEmpty});
      return reply({success:true, count}, 200);
    } catch (error) {
      if (error?.code === '42501') return reply({success:false, message:'小組驗證失敗'}, 403);
      if (error?.code === '22023') return reply({success:false, message:'小組或名單資料無效'}, 400);
      return reply({success:false, message:'無法完成操作，請稍後再試'}, 500);
    }
  };
}
