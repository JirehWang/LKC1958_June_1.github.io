'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {deliver, backupStore} = require('../scripts/group-attendance-backup.js');

const job = {group_name:'Test', date:'2027-01-02', revision:'v1', deleted:false, attempts:0};
const source = {...job, present_uids:['LK001'], absent_uids:['LK002'], new_friends:['A']};
const saved = ['2027-01-01T16:00:00Z','LK001','LK002','A'];
function harness(rows = []) {
  const events = [];
  const store = {
    source: async () => source, active: async () => true,
    ack: () => events.push('ack'), defer: () => events.push('defer')
  };
  const gas = {async main(action, data) {
    if (action === 'getStats') return {success:true, data:rows};
    events.push(action);
    if (action === 'deleteAttendanceRecord') rows.splice(0);
    else {
      assert.equal(data.newDate || data.date, job.date);
      assert.deepEqual(data.present,source.present_uids);
      rows[0] = saved;
    }
    return {success:true};
  }};
  return {store,gas,events,sleep: async ms => events.push(ms)};
}

test('lost response after insert is confirmed without a second write', async () => {
  const h = harness();
  const main = h.gas.main;
  h.gas.main = async (action,data) => {
    const result = await main(action,data);
    if (action === 'submitAttendance') throw Error('timeout');
    return result;
  };
  assert.equal(await deliver(job,h),'verified');
  assert.deepEqual(h.events,['submitAttendance',1000,'ack']);
});

test('restart repairs a missed edit and a repeated run is read-only', async () => {
  const h = harness([[job.date,'LK002','LK001','']]);
  await deliver(job,h);
  await deliver(job,h);
  assert.deepEqual(h.events,['updateAttendanceRecord','ack','ack']);
});

test('unavailable, malformed or duplicate rows never imply permission to append', async () => {
  for (const response of [null,{success:false,data:[]},{success:true,data:[[]]},
    {success:true,data:[saved,saved]}]) {
    const h = harness();
    h.gas.main = async action => { if (action !== 'getStats') h.events.push(action); return response; };
    assert.equal(await deliver(job,h),'deferred');
    assert.deepEqual(h.events,[1000,2000,'defer']);
  }
});

test('an edit during read cancels the obsolete backup without acknowledging its replacement', async () => {
  const h = harness();
  let n = 0;
  h.store.active = () => ++n === 1;
  assert.equal(await deliver(job,h),'superseded');
  assert.deepEqual(h.events,[]);
});

test('only an explicit delete with confirmed source absence may remove a row', async () => {
  const h = harness([saved]);
  h.store.source = () => null;
  assert.equal(await deliver(job,h),'deferred');
  assert.equal(await deliver({...job,deleted:true},h),'verified');
  assert.equal(await deliver({...job,deleted:true},h),'verified');
  assert.deepEqual(h.events,[1000,2000,'defer','deleteAttendanceRecord','ack','ack']);
});

test('successful HTTP status with mismatched readback never clears the job', async () => {
  const h = harness();
  h.gas.main = async action => action === 'getStats' ? {success:true,data:[]} : {success:true};
  assert.equal(await deliver(job,h),'deferred');
  assert.deepEqual(h.events,[1000,2000,'defer']);
});

test('ack and deferral compare the revision to protect newer work', async () => {
  const filters = [];
  const query = {delete(){return this;}, update(patch){assert.equal(patch.attempts,1); return this;},
    eq(key,value){filters.push([key,value]); return this;}};
  const store = backupStore({from: () => query});
  await store.ack(job);
  await store.defer(job);
  const key = [['group_name',job.group_name],['date',job.date],['revision','v1']];
  assert.deepEqual(filters,[...key,...key]);
});

test('GAS serializes duplicate inserts and never overwrites a later edit', () => {
  const rows = [['date']];
  let locked = false;
  const sheet = {
    getRange: i => ({getValues: () => [rows[i-1].slice(1,4)]}),
    getDataRange: () => ({getValues() { assert.ok(locked); return rows; }}),
    appendRow(row) { assert.ok(locked); rows.push(row); }
  };
  const gas = vm.createContext({
    LockService:{getScriptLock:()=>({waitLock(){locked=true;},releaseLock(){locked=false;}})},
    SpreadsheetApp:{flush(){assert.ok(locked);}},
    Utilities:{formatDate: d => new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei'}).format(d)},
    getGroupSheet:()=>sheet, getMemberLookups:()=>({n2u:{}}), firebaseInvalidate(){}
  });
  vm.runInContext(fs.readFileSync(require.resolve('../scratch_gas_sunday/GroupAttendance.js'),'utf8'),gas);
  gas._ensureGroupRecordSheetSchema = () => {};
  gas._isHappyGroup = () => false;
  const send = () => gas.submitAttendance('A','2027-01-02',['LK001'],[], '');
  assert.equal(send().success,true);
  rows[1][0] = new Date('2027-01-01T16:00:00Z');
  assert.equal(send().success,true);
  assert.equal(rows.length,2);
  rows[1][1] = 'LK002';
  assert.equal(send().success,false);
  assert.equal(rows[1][1],'LK002');
  assert.equal(rows.length,2);
  assert.equal(locked,false);
});
