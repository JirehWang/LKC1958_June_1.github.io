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

  return {
    getPageCodes: ({ masterCode }) => call('lkc_get_ministry_page_codes_v1', { p_master_code: masterCode }),
    verifyUnlockCode: ({ identifier, code }) => call('lkc_verify_ministry_unlock_code_v1', { p_identifier: identifier, p_code: code })
  };
}
