'use strict';

const {createClient} = require('@supabase/supabase-js');
const {createGasReader, readAuditConfig, gasGroupDate, normalizeGroupAttendance} =
  require('./reconcile-gas-supabase.js');

const queue = 'group_attendance_backup_queue';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function readMirror(job, gas, groupCode) {
  const response = await gas.main('getStats', {
    groupName: job.group_name, groupCode, startDate: 'RAW_MODE'
  });
  if (response?.success !== true || !Array.isArray(response.data) ||
      (response.groupName && response.groupName !== job.group_name)) throw Error('Invalid GAS snapshot');
  let match = null;
  for (const row of response.data) {
    if (!Array.isArray(row) || row.length < 4) throw Error('Incomplete GAS row');
    if (row.every(value => value == null || value === '')) continue;
    const date = gasGroupDate(row[0]);
    if (!date) throw Error('Invalid GAS date');
    if (date !== job.date) continue;
    if (match) throw Error('Duplicate GAS day');
    match = normalizeGroupAttendance({
      group_name: job.group_name, date, present_uids: row[1], absent_uids: row[2], new_friends: row[3]
    });
  }
  return match;
}

async function deliver(job, {store, gas, groupCode, sleep = wait}) {
  const groupName = job.group_name;
  const date = job.date;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const current = await store.source(job);
      if (!(await store.active(job))) return 'superseded';
      if (job.deleted !== (current === null)) throw Error('Source state changed');
      const expected = current && normalizeGroupAttendance(current);
      const actual = await readMirror(job, gas, groupCode);
      if (JSON.stringify(actual) !== JSON.stringify(expected)) {
        // Do not blindly replay a POST after a timeout. Each pass reads both sides again.
        if (!(await store.active(job))) return 'superseded';
        if (job.deleted) {
          await gas.main('deleteAttendanceRecord', {groupName, originalDate: date});
        } else {
          const payload = {
            groupName, present: current.present_uids || [], absent: current.absent_uids || [],
            newFriends: (current.new_friends || []).join(', ')
          };
          if (actual) {
            await gas.main('updateAttendanceRecord', {...payload, originalDate: date, newDate: date});
          } else {
            await gas.main('submitAttendance', {...payload, date});
          }
        }
        const saved = await readMirror(job, gas, groupCode);
        if (JSON.stringify(saved) !== JSON.stringify(expected)) throw Error('Readback mismatch');
      }
      await store.ack(job);
      return 'verified';
    } catch {
      if (attempt < 2) await sleep(1000 * 2 ** attempt);
    }
  }
  await store.defer(job);
  return 'deferred';
}

function backupStore(sb) {
  async function checked(query) {
    const {data, error} = await query;
    if (error) throw error;
    return data;
  }
  const keyed = (query, job) => query.eq('group_name', job.group_name).eq('date', job.date);
  const version = (query, job) => keyed(query, job).eq('revision', job.revision);
  return {
    due: () => checked(sb.from(queue).select('*').lte('due_at', new Date().toISOString())
      .order('due_at').limit(30)),
    source: job => checked(keyed(sb.from('group_attendance_records')
      .select('group_name,date,present_uids,absent_uids,new_friends'), job).maybeSingle()),
    active: async job => Boolean(await checked(version(sb.from(queue).select('revision'), job).maybeSingle())),
    ack: job => checked(version(sb.from(queue).delete(), job)),
    defer: job => checked(version(sb.from(queue).update({
      attempts: job.attempts + 1,
      due_at: new Date(Date.now() + Math.min(360, 5 * 2 ** job.attempts) * 60000).toISOString()
    }), job))
  };
}

async function run() {
  const config = readAuditConfig();
  if (!config.supabase.usingServiceRole || !config.groupAdminCode) throw Error('Missing configuration');
  const store = backupStore(createClient(config.supabase.url, config.supabase.key));
  const gas = createGasReader(config, {retryAttempts: 1, timeoutMs: 30000});
  const counts = {verified: 0, superseded: 0, deferred: 0};
  for (const job of await store.due()) {
    const status = await deliver(job, {store, gas, groupCode: config.groupAdminCode});
    counts[status]++;
  }
  console.log(JSON.stringify(counts));
  if (counts.deferred) process.exitCode = 1;
}

if (require.main === module) run().catch(() => {
  console.error('Group backup unavailable. Unconfirmed jobs remain queued.');
  process.exitCode = 1;
});
module.exports = {deliver, backupStore};
