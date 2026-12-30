'use strict';

/**
 * sync_official_members_to_supabase.js
 *
 * 將 Google Sheets 獨立「會員名單」(和會 6 大類) 同步至 Supabase public.official_members，
 * 並同步對齊 public.church_members.is_official_member / official_category。
 *
 * 讀取來源優先序：
 *   1. GAS `getOfficialMembers` (完整 9 欄)
 *   2. 若 GAS 尚未暴露 `getOfficialMembers`，退回 GAS `getAttendanceStats` (baseSheet='會員名單')
 *      取得權威線上名單與 UID，並以 `apps/LKC_SundayserviceAttendance/official_members_data.js` 補齊 6 大類屬性。
 *
 * 使用方式：
 *   - 產出 SQL (搭配 Supabase MCP / psql 套用):
 *       node scripts/sync_official_members_to_supabase.js --sql path/to/seed.sql
 *   - 直接同步至 Supabase (需提供 SUPABASE_SERVICE_ROLE_KEY):
 *       SUPABASE_SERVICE_ROLE_KEY=... node scripts/sync_official_members_to_supabase.js
 */

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createClient } = require('@supabase/supabase-js');
const { SUPABASE_URL } = require('../supabase/supabase-config.js');

const DEFAULT_GAS_URL = process.env.GAS_GATEWAY_URL ||
  'https://script.google.com/macros/s/AKfycbySKQ7JF7b1S_H7L2oPZJKOttGnEO_ZeAc8uTSd7xCCyRPa5SbL1e791BM0T0lJg33q/exec?target=LKC_SundayserviceAttendance';

const DEFAULT_SEED_PATH = path.join(
  __dirname,
  '..',
  'apps',
  'LKC_SundayserviceAttendance',
  'official_members_data.js'
);

const KNOWN_NAME_ALIASES = Object.freeze({
  '黃四眞': '黃四真'
});

function loadSeedOfficialMembers(seedPath = DEFAULT_SEED_PATH) {
  const code = fs.readFileSync(seedPath, 'utf8');
  const ctx = { window: {} };
  vm.runInNewContext(code, ctx);
  return Array.isArray(ctx.window.INITIAL_OFFICIAL_MEMBERS)
    ? ctx.window.INITIAL_OFFICIAL_MEMBERS
    : [];
}

function sqlLiteral(value) {
  return `'${String(value == null ? '' : value).replace(/'/g, "''")}'`;
}

function normalizeActiveFlag(value) {
  if (value === undefined || value === null || value === '') return true;
  if (value === false || value === 0) return false;
  const text = String(value).trim().toLowerCase();
  return !['false', '0', 'inactive', 'disabled', '停用', '否', 'n', 'no'].includes(text);
}

function buildOfficialMemberRows({ liveMembers, seedMembers = [], sourceMode = 'stats_plus_seed' }) {
  const seedByName = new Map();
  for (const m of seedMembers) {
    const key = String(m && m.name || '').trim();
    if (key) seedByName.set(key, m);
  }

  const liveNameSet = new Set(
    (liveMembers || [])
      .map(raw => String(raw && raw.name || '').trim())
      .filter(Boolean)
  );
  const rows = [];
  const seenNames = new Set();

  for (const raw of liveMembers || []) {
    const name = String(raw && raw.name || '').trim();
    if (!name || seenNames.has(name)) continue;
    const uid = String(raw && raw.uid || '').trim().toUpperCase();
    // 若已存在正確異體字列（如「黃四眞」已對應 LK00007），略過無編號重複異體字列（如「黃四真」）
    if (!uid && Object.entries(KNOWN_NAME_ALIASES).some(([canonical, alias]) => alias === name && liveNameSet.has(canonical))) {
      continue;
    }
    seenNames.add(name);

    const isFullGas = sourceMode === 'gas_official';
    const seed = seedByName.get(name) || seedByName.get(KNOWN_NAME_ALIASES[name]) || {};

    const categoryCode = String(
      (isFullGas ? (raw.categoryCode || raw.category_code) : seed.category_code) || 'CAT_1'
    ).trim();
    const categoryName = String(
      (isFullGas ? (raw.categoryName || raw.category_name) : seed.category_name) || '1. 應到會員'
    ).trim();
    const votingRights = isFullGas
      ? Boolean(raw.votingRights !== undefined ? raw.votingRights : raw.voting_rights)
      : Boolean(seed.voting_rights);
    const isResident = isFullGas
      ? Boolean(raw.isResident !== undefined ? raw.isResident : raw.is_resident)
      : Boolean(seed.is_resident);
    const isActive = isFullGas ? normalizeActiveFlag(raw.isActive) : true;
    const isChildOnly = categoryCode === 'CAT_5' || categoryCode === 'CAT_6';
    const status = String(
      (isFullGas && raw.status) ? raw.status : (uid ? 'MATCHED' : (isChildOnly ? 'CHILD_ONLY' : 'UNMATCHED'))
    ).trim();

    const notes = String((isFullGas ? raw.notes : '') || '').trim();

    const officialMemberCode = String(
      (isFullGas ? (raw.officialMemberCode || raw.official_member_code) : seed.official_member_code) || ''
    ).trim();

    rows.push({
      seq: isFullGas ? (rows.length + 1) : (Number(seed.seq) || (9000 + rows.length + 1)),
      official_member_code: officialMemberCode,
      name,
      category_code: categoryCode,
      category_name: categoryName,
      uid,
      status,
      voting_rights: votingRights,
      is_resident: isResident,
      notes,
      is_active: isActive
    });
  }

  if (sourceMode !== 'gas_official') {
    rows.sort((a, b) => (
      a.category_code.localeCompare(b.category_code) ||
      a.seq - b.seq ||
      a.name.localeCompare(b.name, 'zh-Hant')
    ));
    rows.forEach((r, idx) => { r.seq = idx + 1; });
  }
  rows.forEach(r => {
    if (!r.official_member_code) {
      r.official_member_code = `${r.category_code.replace('_', '')}-${String(r.seq).padStart(3, '0')}`;
    }
  });

  return rows;
}

function buildOfficialMembersSql(rows) {
  const values = rows.map(r => (
    `(${r.seq}, ${sqlLiteral(r.official_member_code || '')}, ${sqlLiteral(r.name)}, ${sqlLiteral(r.category_code)}, ${sqlLiteral(r.category_name)}, ` +
    `${sqlLiteral(r.uid)}, ${sqlLiteral(r.status)}, ${r.voting_rights}, ${r.is_resident}, ` +
    `${sqlLiteral(r.notes)}, ${r.is_active})`
  )).join(',\n');

  return [
    'BEGIN;',
    '',
    'INSERT INTO public.official_members (seq, official_member_code, name, category_code, category_name, uid, status, voting_rights, is_resident, notes, is_active)',
    'VALUES',
    values,
    'ON CONFLICT (name) DO UPDATE SET',
    '  seq = EXCLUDED.seq,',
    "  official_member_code = CASE WHEN coalesce(public.official_members.official_member_code, '') <> '' THEN public.official_members.official_member_code ELSE EXCLUDED.official_member_code END,",
    '  category_code = EXCLUDED.category_code,',
    '  category_name = EXCLUDED.category_name,',
    "  uid = CASE WHEN public.official_members.uid <> '' THEN public.official_members.uid ELSE EXCLUDED.uid END,",
    '  status = EXCLUDED.status,',
    '  voting_rights = EXCLUDED.voting_rights,',
    '  is_resident = EXCLUDED.is_resident,',
    "  notes = CASE WHEN public.official_members.notes <> '' THEN public.official_members.notes ELSE EXCLUDED.notes END,",
    '  is_active = EXCLUDED.is_active,',
    '  updated_at = now();',
    '',
    '-- 同步對齊 church_members.is_official_member 與 official_category（嚴格核對 UID 與姓名一致，避免撞號誤標）',
    'UPDATE public.church_members AS cm',
    'SET',
    '  is_official_member = true,',
    '  official_category = om.category_name,',
    '  official_updated_at = now()',
    'FROM (',
    '  SELECT DISTINCT ON (uid) uid, name, category_name',
    '  FROM public.official_members',
    "  WHERE uid <> '' AND is_active = true",
    '  ORDER BY uid, seq ASC',
    ') AS om',
    "WHERE cm.uid = om.uid AND regexp_replace(trim(cm.name), '\\s+', '', 'g') = regexp_replace(trim(om.name), '\\s+', '', 'g');",
    '',
    'UPDATE public.church_members AS cm',
    'SET',
    '  is_official_member = false,',
    "  official_category = '',",
    '  official_updated_at = now()',
    'WHERE cm.is_official_member = true',
    '  AND NOT EXISTS (',
    '    SELECT 1 FROM public.official_members AS om',
    "    WHERE om.uid = cm.uid AND om.uid <> '' AND om.is_active = true",
    '  );',
    '',
    'COMMIT;',
    ''
  ].join('\n');
}

async function fetchLiveOfficialMembers(gasUrl = DEFAULT_GAS_URL) {
  const directRes = await fetch(gasUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action: 'getOfficialMembers' })
  });
  const directJson = await directRes.json();
  if (directJson && !directJson.error) {
    const list = Array.isArray(directJson) ? directJson : (directJson.data || []);
    if (Array.isArray(list) && list.length > 0) {
      return { sourceMode: 'gas_official', liveMembers: list };
    }
  }

  console.warn('⚠️ GAS 尚未開放 getOfficialMembers，改用 getAttendanceStats (baseSheet=會員名單) + official_members_data.js 合併');
  const today = new Date().toISOString().slice(0, 10);
  const statsRes = await fetch(gasUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action: 'getAttendanceStats',
      payload: {
        type: '禮拜合計',
        mode: 'single',
        date: today,
        baseSheet: '會員名單',
        targetGroups: ['台語', '華語', '聯合']
      }
    })
  });
  if (!statsRes.ok) throw new Error(`GAS HTTP 錯誤: ${statsRes.status}`);
  const statsJson = await statsRes.json();
  if (statsJson && statsJson.error) throw new Error(statsJson.error);
  const details = ((statsJson && statsJson.data) || statsJson || {}).details || [];
  return { sourceMode: 'stats_plus_seed', liveMembers: details };
}

async function runCli() {
  const args = process.argv.slice(2);
  const sqlFlagIndex = args.indexOf('--sql');
  const sqlOutPath = sqlFlagIndex !== -1 ? args[sqlFlagIndex + 1] : null;

  const { sourceMode, liveMembers } = await fetchLiveOfficialMembers();
  const seedMembers = sourceMode === 'gas_official' ? [] : loadSeedOfficialMembers();
  const rows = buildOfficialMemberRows({ liveMembers, seedMembers, sourceMode });

  console.log(`✅ 來源模式: ${sourceMode}`);
  console.log(`✅ 共整理 ${rows.length} 筆正式會員 (MATCHED=${rows.filter(r => r.status === 'MATCHED').length}, CHILD_ONLY=${rows.filter(r => r.status === 'CHILD_ONLY').length}, UNMATCHED=${rows.filter(r => r.status === 'UNMATCHED').length})`);

  if (sqlOutPath) {
    const absPath = path.resolve(sqlOutPath);
    fs.mkdirSync(path.dirname(absPath), { recursive: true });
    fs.writeFileSync(absPath, buildOfficialMembersSql(rows), 'utf8');
    console.log(`📝 已輸出 SQL 至: ${absPath}`);
    return;
  }

  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceRoleKey) {
    throw new Error('請設定 SUPABASE_SERVICE_ROLE_KEY，或使用 --sql <path> 產出 SQL。');
  }

  const sb = createClient(SUPABASE_URL, serviceRoleKey);
  const { error: upsertErr } = await sb
    .from('official_members')
    .upsert(rows, { onConflict: 'name' });
  if (upsertErr) throw upsertErr;

  const activeByUid = new Map();
  for (const r of rows) {
    if (r.uid && r.is_active && !activeByUid.has(r.uid)) {
      activeByUid.set(r.uid, r.category_name);
    }
  }

  const { data: churchMembers, error: cmErr } = await sb
    .from('church_members')
    .select('uid, is_official_member, official_category');
  if (cmErr) throw cmErr;

  let synced = 0;
  for (const cm of churchMembers || []) {
    const targetCat = activeByUid.get(cm.uid) || '';
    const targetFlag = Boolean(targetCat);
    if (Boolean(cm.is_official_member) !== targetFlag || String(cm.official_category || '') !== targetCat) {
      const { error: updErr } = await sb
        .from('church_members')
        .update({ is_official_member: targetFlag, official_category: targetCat, official_updated_at: new Date().toISOString() })
        .eq('uid', cm.uid);
      if (updErr) throw updErr;
      synced++;
    }
  }
  console.log(`🎉 已同步 public.official_members (${rows.length} 筆) 並更新 church_members (${synced} 筆)`);
}

if (require.main === module) {
  runCli().catch(err => {
    console.error('Fatal official members sync error:', err);
    process.exit(1);
  });
}

module.exports = {
  buildOfficialMemberRows,
  buildOfficialMembersSql,
  loadSeedOfficialMembers
};
