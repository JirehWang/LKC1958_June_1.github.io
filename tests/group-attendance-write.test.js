const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function setup(members = [], group_type = '一般小組') {
  const writes = [], backups = [];
  const window = {
    addEventListener() {},
    churchAPI_original(action, payload) { backups.push({action, payload}); },
    _supabase: {from(table) {
      if (table === 'groups') return {select: () => ({eq: () => ({maybeSingle: () => ({data:{group_type}})})})};
      if (table === 'church_members') return {select: () => ({in: () => ({data: members})})};
      assert.equal(table, 'group_attendance_records');
      return {upsert(record) {
        writes.push(record);
        return {select: () => ({maybeSingle: () => ({data:{id:1}})})};
      }};
    }}
  };
  vm.runInNewContext(fs.readFileSync(require.resolve('../apps/LKC_Group/group-supabase.js'), 'utf8'),
    {window, console, Date, setTimeout: fn => fn()});
  return {service:window.GroupSupabaseService, writes, backups};
}

const input = {groupName:' A ', date:'2026-12-31T16:00:00Z', present:[' lk001 '], absent:['甲']};

function applyGasBackup({action, payload}, happy = false) {
  let saved;
  const sheet = {
    appendRow(row) { saved = row; },
    getDataRange: () => ({getValues: () => action === 'submitAttendance' ? [['日期']] : [['日期'], [new Date(input.date)]]}),
    getRange: () => ({getValues: () => [['LK099','','']], setValues(rows) { saved = rows[0]; }})
  };
  const gas = vm.createContext({
    SpreadsheetApp: {flush() {}},
    LockService: {getScriptLock: () => ({waitLock() {}, releaseLock() {}})},
    getGroupSheet: () => sheet, getMemberLookups: () => ({n2u:{}}),
    Utilities: {formatDate: date => new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Taipei'}).format(date)},
    firebaseInvalidate() {}
  });
  vm.runInContext(fs.readFileSync(require.resolve('../scratch_gas_sunday/GroupAttendance.js'), 'utf8'), gas);
  gas._isHappyGroup = () => happy;
  gas._ensureGroupRecordSheetSchema = () => {};
  const dates = action === 'submitAttendance' ? [payload.date] : [payload.originalDate, payload.newDate];
  const result = gas[action](payload.groupName, ...dates, payload.present, payload.absent, payload.newFriends);
  assert.equal(result.success, true, result.message);
  return Array.from(saved).slice(0, 3);
}

test('the attendance form defaults to the Taipei day at midnight', async () => {
  const fields = {attendanceDate:{}, displayGroupName:{}};
  const window = {location:{search:'?name=A'}, GroupSupabaseService:setup().service};
  const context = vm.createContext({
    window, URLSearchParams, console,
    document:{getElementById: id => fields[id]},
    Date: class extends Date { constructor() { super(input.date); } }
  });
  vm.runInContext(fs.readFileSync(require.resolve('../apps/LKC_Group/group.js'), 'utf8'), context);
  context.showLoading = context.ensureAPIReady = context.checkGroupStatus = () => {};
  await window.onload();
  assert.equal(fields.attendanceDate.value,'2027-01-01');
});

test('Taipei midnight, explicit offsets and invalid timestamps', () => {
  const {attendanceDate} = setup().service;
  assert.equal(attendanceDate('2026-12-31T15:59:59Z'), '2026-12-31');
  assert.equal(attendanceDate('2026-12-31T16:00:00.000Z'), '2027-01-01');
  assert.equal(attendanceDate('2027-01-01T00:00:00+08:00'), '2027-01-01');
  assert.equal(attendanceDate('2027/1/1'), '2027-01-01');
  assert.equal(attendanceDate('2027-01-01T00:00:00'), '');
  assert.equal(attendanceDate('2026-02-30'), '');
});
for (const edit of [false,true]) {
  test((edit ? 'edit' : 'insert') + ' sends the same Taipei date and identities to both stores', async () => {
    const {service,writes,backups} = setup([{name:'甲',uid:'LK002'}]);
    const result = edit
      ? await service.updateAttendanceRecord({...input,originalDate:input.date,newDate:'2027-01-01'})
      : await service.submitAttendance(input);
    assert.equal(result.success,true);
    assert.equal(writes.length,1);
    assert.equal(backups.length,1);
    const {action,payload} = backups[0];
    assert.equal(action,edit ? 'updateAttendanceRecord' : 'submitAttendance');
    assert.equal(writes[0].date,'2027-01-01');
    assert.equal(payload.groupName,'A');
    assert.equal(edit ? payload.newDate : payload.date,writes[0].date);
    if (edit) assert.equal(payload.originalDate,writes[0].date);
    assert.deepEqual([...writes[0].present_uids],['LK001']);
    assert.deepEqual([...writes[0].absent_uids],['LK002']);
    assert.deepEqual(payload.present,writes[0].present_uids);
    assert.deepEqual(payload.absent,writes[0].absent_uids);
    assert.deepEqual(applyGasBackup(backups[0]), ['2027-01-01','LK001','LK002']);
  });
}

test('reject invalid dates, ambiguous or unknown names and conflicting identities before either write', async () => {
  for (const [date,members] of [['2026-02-30',[]],['2026-02-28',[]],
    [input.date,[{name:'甲',uid:'LK002'},{name:'甲',uid:'LK003'}]],
    [input.date,[{name:'甲',uid:'LK001'}]]]) {
    const {service,writes,backups} = setup(members);
    assert.equal((await service.submitAttendance({...input,date})).success,false);
    assert.equal(writes.length + backups.length,0);
  }
});

test('an unresolved historical name never silently disappears during editing', async () => {
  const {service,writes,backups} = setup();
  const result = await service.updateAttendanceRecord({...input,originalDate:input.date});
  assert.equal(result.success,false);
  assert.equal(writes.length + backups.length,0);
});

test('happy group retains unregistered BEST names and date-only input', async () => {
  const {service,writes,backups} = setup([], '幸福小組');
  await service.submitAttendance({...input,date:'2026-03-01'});
  assert.equal(writes[0].date,'2026-03-01');
  assert.equal(writes[0].absent_uids[0],'甲');
  assert.equal(backups[0].payload.absent[0],'甲');
  assert.deepEqual(applyGasBackup(backups[0], true), ['2026-03-01','LK001','甲']);
});
