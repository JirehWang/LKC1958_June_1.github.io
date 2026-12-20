import test from 'node:test';
import assert from 'node:assert/strict';
import {createGroupWriteHandler} from '../supabase/functions/lkc-group-write/handler.mjs';

const request = body => new Request('https://example.invalid', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)});

test('roster write invokes the authorized atomic operation for the requested group', async () => {
  let args;
  const handle = createGroupWriteHandler({replace:async value => {args=value; return 1;}, verify:async () => false});
  const response = await handle(request({action:'replaceMembers', groupName:'A組', groupCode:'test-code', members:[{uid:'LK001',name:'甲'}], allowEmpty:false}));
  assert.equal(response.status, 200);
  assert.equal(args.groupName, 'A組');
  assert.equal(args.groupCode, 'test-code');
  assert.equal((await response.json()).count, 1);
});

test('a rejected credential never produces a successful roster result', async () => {
  const handle = createGroupWriteHandler({replace:async () => {const error = new Error('denied'); error.code = '42501'; throw error;}, verify:async () => false});
  const response = await handle(request({action:'replaceMembers', groupName:'A組', groupCode:'wrong', members:[], allowEmpty:true}));
  assert.equal(response.status, 403);
  assert.equal((await response.json()).success, false);
});

test('empty rosters require explicit confirmation', async () => {
  let called = false;
  const handle = createGroupWriteHandler({replace:async () => {called=true;}, verify:async () => false});
  const response = await handle(request({action:'replaceMembers', groupName:'A組', groupCode:'test-code', members:[]}));
  assert.equal(response.status, 400);
  assert.equal(called, false);
});

test('group verification is scoped to the requested group and does not expose the code', async () => {
  let checked;
  const handle = createGroupWriteHandler({verify:async value => {checked=value; return false;}, replace:async () => 0});
  const response = await handle(request({action:'verifyGroup', groupName:'B組', groupCode:'test-code'}));
  assert.equal(checked.groupName, 'B組');
  assert.equal(response.status, 403);
  assert.doesNotMatch(await response.text(), /test-code/);
});
