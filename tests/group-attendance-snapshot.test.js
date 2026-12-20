const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function loadGroup() {
  const elements = {};
  for (const id of ['editOriginalDate', 'editAttendanceDate', 'editNewFriends', 'editAttendanceMemberList', 'edit-attendance-modal']) {
    elements[id] = { value: '', innerHTML: '', style: {} };
  }
  const context = vm.createContext({
    window: { location: { search: '?name=Test&code=123' } },
    document: { getElementById: (id) => elements[id] },
    URLSearchParams, console, Set, Date
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../apps/LKC_Group/group.js'), 'utf8'), context);
  return { context, elements };
}

function loadGroupService(sb, projection) {
  const window = {_supabase: sb, addEventListener() {}, AttendanceSupabaseService:projection};
  const context = vm.createContext({window, console, Date, setTimeout() {}});
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../apps/LKC_Group/group-supabase.js'), 'utf8'), context);
  return window.GroupSupabaseService;
}

test('historical editing uses the saved roster, preserving departed members and excluding later arrivals', () => {
  const { context, elements } = loadGroup();
  vm.runInContext(`
    currentMembers = [{uid:'LK002', name:'Still here', role:'小羊'}, {uid:'LK003', name:'New arrival', role:'小羊'}];
    nameDirectory = {LK001:'Departed', LK002:'Still here', LK003:'New arrival'};
    recentRecordsData = [Object.assign(['2026/12/01', 'LK001', 'LK002', ''], {fullDateStr:'2026-12-01'})];
    openEditAttendanceModal(0);
  `, context);
  const html = elements.editAttendanceMemberList.innerHTML;
  assert.match(html, /LK001/);
  assert.match(html, /LK002/);
  assert.doesNotMatch(html, /LK003/);
  assert.match(html, /value="LK001"[^>]*disabled/);
});

test('the group member listing uses the shared current-membership projection', async () => {
  let calls = 0;
  const sb = {from() {throw new Error('legacy member fields must not be read directly');}};
  const projection = {async getCurrentMemberProjection() {
    calls++;
    return [{uid:'LK001', name:'甲', gender:'', group_name:'新組', role:'小羊'}];
  }};
  const result = await loadGroupService(sb, projection).getAllGroupMembers();
  assert.equal(calls, 1);
  assert.equal(result.data[0].group, '新組');
});

test('member suggestions use current group assignments rather than legacy fields', async () => {
  const sb = {from() {throw new Error('legacy group fields were read');}};
  const projection = {async getCurrentMemberProjection() {
    return [{uid:'LK001', name:'甲', phone:'', group_name:'新組', role:'小羊'}];
  }};
  const result = await loadGroupService(sb, projection).getMemberSuggestions();
  assert.equal(result.members[0].groupName, '新組');
});

test('group statistics use current memberships, not legacy church-member group fields', async () => {
  const query = {select() {return this;}, order() {return this;}, eq() {return this;}, then(resolve) {return Promise.resolve({data:[], error:null}).then(resolve);}};
  const sb = {from(table) {
    if (table === 'group_attendance_records') return query;
    throw new Error(`Unexpected legacy read: ${table}`);
  }};
  const projection = {
    async getCurrentMemberProjection() { return [{uid:'LK001', name:'甲', group_name:'新組', role:'小羊'}]; },
    async getAttendanceStats() {return {validDays:0, details:[]};}
  };
  const result = await loadGroupService(sb, projection).getStats({groupName:'新組', startDate:'2026-12-01', endDate:'2026-12-01'});
  assert.equal(result.data.length, 1);
  assert.equal(result.data[0].uid, 'LK001');
});

test('historical editing preserves the exact stored identifier for a departed person', () => {
  const {context, elements} = loadGroup();
  vm.runInContext(`currentMembers = []; recentRecordsData = [Object.assign(['2026/12/01', 'Alice', '', ''], {fullDateStr:'2026-12-01'})]; openEditAttendanceModal(0);`, context);
  assert.match(elements.editAttendanceMemberList.innerHTML, /value="Alice"/);
});

test('raw Supabase history includes the recorded absent roster', async () => {
  const query = (data) => ({
    select() { return this; }, order() { return this; }, eq() { return this; },
    then(resolve) { return Promise.resolve({data, error:null}).then(resolve); }
  });
  const window = {
    _supabase: {from(table) {
      if (table === 'group_attendance_records') return query([{date:'2026-12-01', present_uids:['LK001'], absent_uids:['LK002'], new_friends:[]}]);
      if (table === 'church_members') return query([]);
      throw new Error(`Unexpected table: ${table}`);
    }},
    addEventListener() {}
  };
  const context = vm.createContext({window, console, Date, setTimeout});
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../apps/LKC_Group/group-supabase.js'), 'utf8'), context);
  const result = await window.GroupSupabaseService.getStats({groupName:'Test', startDate:'RAW_MODE'});
  assert.equal(result.data[0][1], 'LK001');
  assert.equal(result.data[0][2], 'LK002');
});

test('saving a historical correction retains the recorded status of departed members', async () => {
  const { context, elements } = loadGroup();
  elements.editOriginalDate.value = '2026-12-01';
  elements.editAttendanceDate.value = '2026-12-01';
  context.document.querySelectorAll = (selector) => selector.endsWith(':checked')
    ? [{value:'LK001', disabled:true}]
    : [{value:'LK002', disabled:false}];
  context.showLoading = () => {};
  context.hideLoading = () => {};
  context.userNotification = {success() {}, error(message) { throw new Error(message); }};
  context.normalizeNames = (value) => value;
  context.captured = null;
  vm.runInContext(`callAPI = async (action, data) => { captured = {action, data}; return {success:true}; };`, context);
  await vm.runInContext('submitAttendanceEdit()', context);
  assert.deepEqual(Array.from(context.captured.data.present), ['LK001']);
  assert.deepEqual(Array.from(context.captured.data.absent), ['LK002']);
});

test('a second submission for the same group and date does not replace the first roster', async () => {
  let stored = {id:'original', group_name:'Test', date:'2026-12-01', present_uids:['LK001'], absent_uids:['LK002']};
  const sb = {from(table) {
    assert.equal(table, 'group_attendance_records');
    return {upsert(record, options) {
      const duplicate = stored && stored.group_name === record.group_name && stored.date === record.date;
      if (!duplicate || !options.ignoreDuplicates) stored = {...record, id:'original'};
      const result = {data: duplicate && options.ignoreDuplicates ? null : {id: stored.id}, error:null};
      return {select() {return this;}, maybeSingle() {return Promise.resolve(result);}, then(resolve) {return Promise.resolve(result).then(resolve);}};
    }};
  }};
  const service = loadGroupService(sb);
  const result = await service.submitAttendance({groupName:'Test', date:'2026-12-01', present:['LK003'], absent:[]});
  assert.equal(result.success, false);
  assert.match(result.message, /修改紀錄/);
  assert.deepEqual(stored.present_uids, ['LK001']);
  assert.deepEqual(stored.absent_uids, ['LK002']);
});

test('first submission records both present and absent members', async () => {
  let stored = null;
  const sb = {from() {return {upsert(record, options) {
    assert.equal(options.ignoreDuplicates, true);
    stored = record;
    return {select() {return this;}, maybeSingle() {return Promise.resolve({data:{id:'new'}, error:null});}};
  }};}};
  const result = await loadGroupService(sb).submitAttendance({groupName:'Test', date:'2026-12-01', present:['LK001'], absent:['LK002']});
  assert.equal(result.success, true);
  assert.deepEqual(Array.from(stored.present_uids), ['LK001']);
  assert.deepEqual(Array.from(stored.absent_uids), ['LK002']);
});

test('an explicit correction of the same date can update the saved attendance', async () => {
  let stored;
  const sb = {from() {return {upsert(record, options) {
    assert.notEqual(options.ignoreDuplicates, true);
    stored = record;
    return Promise.resolve({error:null});
  }};}};
  const result = await loadGroupService(sb).updateAttendanceRecord({groupName:'Test', originalDate:'2026-12-01', newDate:'2026-12-01', present:['LK002'], absent:['LK001']});
  assert.equal(result.success, true);
  assert.deepEqual(Array.from(stored.present_uids), ['LK002']);
  assert.deepEqual(Array.from(stored.absent_uids), ['LK001']);
});

test('a failed Supabase attendance write does not silently fall back to GAS', async () => {
  const { context } = loadGroup();
  let fallbackCalled = false;
  context.window.GroupSupabaseService = {submitAttendance: async () => { throw new Error('write failed'); }};
  context.window.churchAPI = async () => { fallbackCalled = true; return {success:true}; };
  await assert.rejects(vm.runInContext("callAPI('submitAttendance', {groupName:'Test'})", context), /write failed/);
  assert.equal(fallbackCalled, false);
});

test('changing a saved attendance date cannot delete the old record before replacement is safe', async () => {
  let wrote = false;
  const sb = {from() {wrote = true; throw new Error('unsafe write');}};
  const result = await loadGroupService(sb).updateAttendanceRecord({groupName:'Test', originalDate:'2026-12-01', newDate:'2026-12-02', present:['LK001'], absent:[]});
  assert.equal(result.success, false);
  assert.equal(wrote, false);
});

test('an empty current group roster does not resurrect members from other sources', async () => {
  let fallbackCalled = false;
  const sb = {from(table) {
    if (table === 'groups') return {select() {return this;}, eq() {return this;}, maybeSingle() {return Promise.resolve({data:{name:'Test'}, error:null});}};
    if (table === 'group_members') return {select() {return this;}, eq() {return this;}, order() {return Promise.resolve({data:[], error:null});}};
    fallbackCalled = true;
    throw new Error('unexpected fallback');
  }};
  const result = await loadGroupService(sb).checkGroupStatus({groupName:'Test'});
  assert.equal(result.members.length, 0);
  assert.equal(fallbackCalled, false);
});

test('saving a group roster sends one authorized transaction instead of deleting first', async () => {
  let sent;
  const sb = {from() {throw new Error('direct table write is unsafe');}, functions:{async invoke(name, options) {
    sent = {name, ...options.body};
    return {data:{success:true, count:1}, error:null};
  }}};
  const result = await loadGroupService(sb).updateMemberList({groupName:'A組', groupCode:'test-code', members:[{uid:'LK001',name:'甲'}]});
  assert.equal(result.success, true);
  assert.equal(sent.name, 'lkc-group-write');
  assert.equal(sent.action, 'replaceMembers');
  assert.equal(sent.groupName, 'A組');
  assert.equal(sent.groupCode, 'test-code');
  assert.equal(sent.allowEmpty, false);
});

test('an unsuccessful roster transaction cannot be reported as successful', async () => {
  const sb = {functions:{async invoke() {return {data:null, error:{message:'unavailable'}};}}};
  await assert.rejects(loadGroupService(sb).updateMemberList({groupName:'A組',groupCode:'test-code',members:[{name:'甲'}]}), /unavailable/);
});

test('initGroup routes initial roster writes through the authorized transaction instead of deleting directly', async () => {
  let sent;
  const sb = {
    from(table) {
      if (table === 'groups') {
        return {select() {return this;}, eq() {return this;}, maybeSingle() {return Promise.resolve({data:{name:'A組'}, error:null});}};
      }
      throw new Error('direct group_members write is unsafe');
    },
    functions: {
      async invoke(name, options) {
        sent = {name, ...options.body};
        return {data:{success:true, count:1}, error:null};
      }
    }
  };
  const result = await loadGroupService(sb).initGroup({groupName:'A組', groupCode:'test-code', members:[{uid:'LK001',name:'甲'}]});
  assert.equal(result.success, true);
  assert.equal(sent.name, 'lkc-group-write');
  assert.equal(sent.action, 'replaceMembers');
  assert.equal(sent.groupName, 'A組');
  assert.equal(sent.groupCode, 'test-code');
  assert.equal(sent.allowEmpty, false);
});

test('verifyGroup calls lkc-group-write instead of reading groups table codes', async () => {
  let sent;
  const sb = {
    from() {
      throw new Error('must not query groups table for verification');
    },
    functions: {
      async invoke(name, options) {
        sent = {name, ...options.body};
        return {data:{success:true}, error:null};
      }
    }
  };
  const result = await loadGroupService(sb).verifyGroup({groupName:'A組', groupCode:'ab12'});
  assert.equal(result.success, true);
  assert.equal(sent.name, 'lkc-group-write');
  assert.equal(sent.action, 'verifyGroup');
  assert.equal(sent.groupName, 'A組');
  assert.equal(sent.groupCode, 'AB12');
  assert.ok(result.encryptedCode);
});

test('findGroupByCode calls lkc-group-write instead of reading groups table codes', async () => {
  let sent;
  const sb = {
    from() {
      throw new Error('must not query groups table for code lookup');
    },
    functions: {
      async invoke(name, options) {
        sent = {name, ...options.body};
        return {data:{success:true, groupName:'A組', groupType:'一般小組'}, error:null};
      }
    }
  };
  const result = await loadGroupService(sb).findGroupByCode({groupCode:'ab12'});
  assert.equal(result.success, true);
  assert.equal(result.groupName, 'A組');
  assert.equal(result.groupType, '一般小組');
  assert.equal(sent.name, 'lkc-group-write');
  assert.equal(sent.action, 'findGroupByCode');
  assert.equal(sent.groupCode, 'AB12');
  assert.ok(result.encryptedCode);
});

test('getAdminGroupsList queries only public columns for non-admin and verifies via lkc-group-write', async () => {
  let selectedCols = null;
  let invoked = null;
  const sb = {
    from(table) {
      assert.equal(table, 'groups');
      return {
        select(cols) { selectedCols = cols; return this; },
        order() { return this; },
        eq(col, val) {
          assert.equal(col, 'name');
          assert.equal(val, 'A組');
          return Promise.resolve({data:[{uuid:'u1', name:'A組', status:'顯示', group_type:'一般小組'}], error:null});
        }
      };
    },
    functions: {
      async invoke(name, options) {
        invoked = {name, ...options.body};
        return {data:{success:true, groupName:'A組', groupType:'一般小組'}, error:null};
      }
    }
  };
  const result = await loadGroupService(sb).getAdminGroupsList({authCode:'ab12'});
  assert.equal(result.success, true);
  assert.equal(result.isAdmin, false);
  assert.equal(invoked.name, 'lkc-group-write');
  assert.equal(invoked.action, 'findGroupByCode');
  assert.ok(!selectedCols.includes('code'), `must not select code columns: ${selectedCols}`);
  assert.equal(result.groups.length, 1);
  assert.equal(result.groups[0].code, undefined);
});
