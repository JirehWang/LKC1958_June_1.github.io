const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function loadService(members, groups, groupError = null) {
  const sb = {from(table) {
    const response = table === 'church_members' ? {data:members, error:null}
      : table === 'group_members' ? {data:groups, error:groupError}
      : table === 'attendance_records' ? {data:null, error:null} : {data:[], error:null};
    return {select() {return this;}, order() {return this;}, eq() {return this;}, maybeSingle() {return Promise.resolve(response);}, range(start, end) {this.start = start; this.end = end; return this;}, then(resolve) {
      const data = this.start !== undefined && response.data ? response.data.slice(this.start, this.end + 1)
        : (response.data ? response.data.slice(0, 500) : response.data);
      return Promise.resolve({...response, data}).then(resolve);
    }};
  }};
  const window = {_SUPABASE_CONFIG:{url:'https://example.invalid',anonKey:'test'}, supabase:{createClient:()=>sb}};
  const context = vm.createContext({window, globalThis:null, console, Date, setTimeout(){}});
  context.globalThis = context;
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../apps/LKC_SundayserviceAttendance/attendance-supabase.js'), 'utf8'), context);
  return window.AttendanceSupabaseService;
}

test('member roster derives every group and role only from current group memberships', async () => {
  const service = loadService(
    [{uid:'LK001',name:'甲',group_name:'過期組',role:'舊角色'}, {uid:'LK002',name:'乙',group_name:'過期組',role:'舊角色'}],
    [{uid:'LK001',group_name:'A組',role:'組長'}, {uid:'LK001',group_name:'B組',role:'小羊'}]
  );
  const rows = await service.getAllMembers();
  assert.equal(rows[0][8], 'A組、B組');
  assert.equal(rows[0][9], '組長(A組)、小羊(B組)');
  assert.equal(rows[1][8], '');
});

test('member roster fails instead of using stale group fields when group source is unavailable', async () => {
  const service = loadService([{uid:'LK001',name:'甲',group_name:'舊組'}], null, {message:'group source unavailable'});
  await assert.rejects(service.getAllMembers(), /group source unavailable/);
});

test('member management uses the same live group source', async () => {
  const service = loadService([{uid:'LK001', name:'甲', group_name:'舊組'}], [{uid:'LK001', group_name:'新組', role:'組員'}]);
  const result = await service.getMemberManagementData();
  assert.equal(result.members[0][8], '新組');
  assert.equal(result.members[0][9], '組員');
});

test('member roster reads memberships beyond the first page', async () => {
  const groups = Array.from({length:501}, (_, i) => ({uid:`LK${i}`, group_name:`組${i}`, role:'小羊'}));
  const rows = await loadService([{uid:'LK500',name:'甲'}], groups).getAllMembers();
  assert.equal(rows[0][8], '組500');
});

test('an empty Supabase member table is authoritative and does not read GAS', async () => {
  const result = await loadService([], []).getMemberManagementData();
  assert.equal(result.members.length, 0);
});

test('member roster reads people beyond the first page', async () => {
  const members = Array.from({length:501}, (_, i) => ({uid:`LK${i}`, name:`成員${i}`}));
  const rows = await loadService(members, []).getAllMembers();
  assert.equal(rows.length, 501);
  assert.equal(rows[500][7], 'LK500');
});

test('member roster source failure is reported rather than silently replaced by GAS', async () => {
  let fetched = false;
  let failure;
  const window = {location:{search:''}, GAS_CONFIG:{apiUrl:'https://gas.invalid'},
    AttendanceSupabaseService:{getAllMembers: async () => {throw new Error('group source unavailable');}}};
  const context = vm.createContext({window, URLSearchParams, console, Set, setTimeout, clearTimeout,
    fetch: async () => {fetched = true; return {ok:true, text:async () => '{"data":[]}'};}});
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../apps/LKC_SundayserviceAttendance/api.js'), 'utf8'), context);
  await window.google.script.run.withFailureHandler(err => {failure = err;}).getAllMembers();
  assert.equal(fetched, false);
  assert.match(failure.message, /group source unavailable/);
});

test('Sunday attendance list shows group and role from the current membership source', async () => {
  const service = loadService([{uid:'LK001',name:'甲',group_name:'舊組',role:'舊角色'}], [{uid:'LK001',group_name:'新組',role:'組員'}]);
  const result = await service.getSmartAttendanceList({type:'華語',date:'2026-12-20'});
  assert.equal(result.activeList[0].group, '新組');
  assert.equal(result.activeList[0].role, '組員');
});

test('attendance statistics use current group memberships for group status', async () => {
  const service = loadService([{uid:'LK001',name:'甲',group_name:'舊組'}], []);
  const result = await service.getAttendanceStats({type:'華語', mode:'single', date:new Date().toISOString().slice(0, 10)});
  assert.equal(result.details[0].inGroup, false);
});
