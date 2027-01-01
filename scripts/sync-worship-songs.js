'use strict';

const { SUPABASE_URL, SUPABASE_ANON_KEY } = require('../supabase/supabase-config.js');
const gateway = 'https://script.google.com/macros/s/AKfycbySKQ7JF7b1S_H7L2oPZJKOttGnEO_ZeAc8uTSd7xCCyRPa5SbL1e791BM0T0lJg33q/exec?target=LKC_worship';

async function gas(action, data) {
  const response = await fetch(gateway, {
    method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action, data }), signal: AbortSignal.timeout(90000)
  });
  if (!response.ok) throw Error('GAS HTTP ' + response.status);
  const result = await response.json();
  if (result.status !== 'success') throw Error('GAS ' + action + ' failed');
  return result.data;
}

function cutoff(now = new Date()) {
  const local = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Taipei' }).format(now);
  const [year, month, day] = local.split('-').map(Number);
  const last = new Date(Date.UTC(year - 1, month, 0)).getUTCDate();
  return new Date(Date.UTC(year - 1, month - 1, Math.min(day, last))).toISOString().slice(0, 10);
}

async function schedules(start) {
  const rows = [];
  for (;;) {
    const query = new URLSearchParams({
      select: 'date,meeting_name,meeting_category,positions_assignment,songs,song_links',
      date: 'gte.' + start, order: 'date.asc', limit: '500', offset: String(rows.length)
    });
    const response = await fetch(SUPABASE_URL + '/rest/v1/worship_schedules?' + query, {
      headers: { apikey: SUPABASE_ANON_KEY }, signal: AbortSignal.timeout(30000)
    });
    if (!response.ok) throw Error('Supabase HTTP ' + response.status);
    const page = await response.json();
    rows.push(...page);
    if (page.length < 500) return rows;
  }
}

function plan(rows, entries, start = cutoff()) {
  const writes = [], conflicts = [];
  for (const row of rows) {
    const day = row.date;
    if (day < start) continue;
    const meeting = (row.meeting_name || '').trim();
    const sameDay = entries.filter(e => e.day === day);
    const matches = sameDay.filter(e => e.name === meeting);
    if (matches.length > 1 || (!matches.length && sameDay.length)) {
      conflicts.push(day);
      continue;
    }
    const entry = matches[0];
    const changes = {};
    for (const [field, value] of [['songs', row.songs], ['links', row.song_links]]) {
      if (value == null || value === (entry?.[field] || '')) continue;
      if (typeof value !== 'string' || /^\s*=/.test(value) || value.length > 50000)
        throw Error('Invalid ' + field + ' on ' + day);
      changes[field] = value;
    }
    if (Object.keys(changes).length) {
      const roles = row.positions_assignment || {};
      writes.push({ day, meeting, category: row.meeting_category, leader: roles['主領'] || roles.Leader || '',
        entry, changes });
    }
  }
  return { writes, conflicts };
}

async function main() {
  const start = cutoff();
  const rows = await schedules(start);
  if (!rows.length) throw Error('Empty schedule');
  const read = () => gas('getSongs', { sheetRows: true, startDate: rows[0].date, endDate: rows.at(-1).date });
  const entries = await read();
  if (!Array.isArray(entries) || entries.some(e => !e.day || typeof e.links !== 'string')) throw Error('Unexpected sheet response');
  const { writes, conflicts } = plan(rows, entries, start);
  const apply = process.argv.includes('--apply');
  console.log({ apply, schedules: rows.length, sheetRows: entries.length, updates: writes.length, conflicts });
  if (apply && writes.length) {
    const result = await gas('saveSongs', { syncChanges: writes });
    if (result?.written !== writes.length) throw Error('Incomplete sheet write');
    const check = plan(rows, await read(), start);
    if (check.writes.length || check.conflicts.length) throw Error('Sheet verification failed');
    console.log('Verified song titles and links');
  }
  if (conflicts.length) throw Error('Ambiguous meeting names skipped');
}

module.exports = { plan, cutoff };
if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
