export function createGroupWriteOperations(admin) {
  async function call(name, args) {
    const {data, error} = await admin.rpc(name, args);
    if (error) {
      const failure = new Error('資料庫操作失敗');
      failure.code = error.code;
      throw failure;
    }
    return data;
  }
  return {
    verify: ({groupName, groupCode}) => call('lkc_verify_group_credential_v1', {p_group_name:groupName, p_code:groupCode}),
    findByCode: async ({groupCode}) => {
      const rows = await call('lkc_find_group_by_code_v1', {p_code:groupCode});
      return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
    },
    replace: ({groupName, groupCode, members, allowEmpty}) => call('lkc_replace_group_members_authorized_v1', {
      p_group_name:groupName, p_code:groupCode, p_members:members, p_allow_empty:allowEmpty
    })
  };
}
