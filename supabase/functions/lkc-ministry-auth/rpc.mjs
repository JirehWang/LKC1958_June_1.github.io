export function createMinistryAuthOperations(admin) {
  async function call(name, args) {
    const { data, error } = await admin.rpc(name, args);
    if (error) {
      const failure = new Error('資料庫操作失敗');
      failure.code = error.code;
      throw failure;
    }
    return data;
  }

  async function findPageByIdentifier(identifier) {
    const id = String(identifier || '').trim();
    if (!id) return null;
    const cols = 'uuid,page_name,custom_members,prompt';
    let res = await admin.from('ministry_pages').select(cols).eq('page_name', id).maybeSingle();
    if (res.error) throw res.error;
    if (res.data) return res.data;

    res = await admin.from('ministry_pages').select(cols).eq('uuid', id).maybeSingle();
    if (res.error) throw res.error;
    if (res.data) return res.data;

    res = await admin.from('ministry_pages').select(cols).eq('page_id', id.toUpperCase()).maybeSingle();
    if (res.error) throw res.error;
    return res.data || null;
  }

  return {
    getPageCodes: ({ masterCode }) => call('lkc_get_ministry_page_codes_v1', { p_master_code: masterCode }),
    verifyUnlockCode: ({ identifier, code }) => call('lkc_verify_ministry_unlock_code_v1', { p_identifier: identifier, p_code: code }),
    getPageCustomMembers: ({ identifier }) => findPageByIdentifier(identifier),
    savePageCustomMembers: async ({ identifier, members }) => {
      const page = await findPageByIdentifier(identifier);
      if (!page) return null;
      const { data, error } = await admin
        .from('ministry_pages')
        .update({ custom_members: members, updated_at: new Date().toISOString() })
        .eq('uuid', page.uuid)
        .select('uuid,page_name,custom_members')
        .maybeSingle();
      if (error) throw error;
      return data || null;
    }
  };
}
