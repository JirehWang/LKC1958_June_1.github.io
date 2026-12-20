import test from 'node:test';
import assert from 'node:assert/strict';
import {createGroupWriteOperations} from '../supabase/functions/lkc-group-write/rpc.mjs';

test('group roster operation uses one authorized database transaction', async () => {
  const calls = [];
  const ops = createGroupWriteOperations({rpc:async (name, args) => {calls.push({name,args}); return {data:2,error:null};}});
  const count = await ops.replace({groupName:'A組',groupCode:'test-code',members:[{name:'甲'},{name:'乙'}],allowEmpty:false});
  assert.equal(count, 2);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, 'lkc_replace_group_members_authorized_v1');
  assert.equal(calls[0].args.p_group_name, 'A組');
  assert.equal(calls[0].args.p_code, 'test-code');
});

test('database permission failures are propagated without logging credentials', async () => {
  const ops = createGroupWriteOperations({rpc:async () => ({data:null,error:{code:'42501'}})});
  await assert.rejects(ops.replace({groupName:'A組',groupCode:'wrong',members:[],allowEmpty:true}), error => error.code === '42501');
});
