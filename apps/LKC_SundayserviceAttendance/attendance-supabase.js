// ⚡ apps/LKC_SundayserviceAttendance/attendance-supabase.js
// 主日出席點名與會友管理 Supabase 熱響應服務模組 (含雙寫備份與冷熱分流)

(function(globalScope) {
  const HOT_YEAR_THRESHOLD = 2025;
  const OFFICIAL_CAT_NAMES = {
    CAT_1: '1. 應到會員',
    CAT_2: '2. 準會員',
    CAT_3: '3. 在外教派聚會',
    CAT_4: '4. 外出會員(籍在人不在)',
    CAT_5: '5. 未陪餐會員',
    CAT_6: '6. 未陪餐籍在人不在'
  };

  let _supabaseClient = null;

  function getWin() {
    if (typeof globalThis !== 'undefined' && globalThis.window) return globalThis.window;
    if (typeof window !== 'undefined') return window;
    if (typeof globalScope !== 'undefined') return globalScope;
    return {};
  }

  function getGasFn() {
    const win = getWin();
    return win.churchAPI_original || win.churchAPI;
  }

  async function callGas(action, ...args) {
    let result;
    const gasFn = getGasFn();
    if (typeof gasFn === 'function') {
      result = await gasFn(action, ...args);
    } else {
      const win = getWin();
      const apiUrl = (win.GAS_CONFIG && win.GAS_CONFIG.apiUrl) || win.GAS_URL;
      if (apiUrl) {
        const payload = args.length === 1 ? args[0] : args;
        const res = await fetch(apiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ action: action, payload: payload })
        });
        result = await res.json();
      } else {
        throw new Error(`GAS API 未設定，無法執行 ${action}`);
      }
    }
    if (result && typeof result === 'object' && result.data !== undefined) {
      return result.data;
    }
    return result;
  }

  function getSupabase() {
    const win = getWin();
    const config = win._SUPABASE_CONFIG || {};
    if (!config.url || !config.anonKey) {
      _supabaseClient = null;
      return null;
    }
    const create = (win.supabase && win.supabase.createClient) || (typeof createClient !== 'undefined' ? createClient : null);
    if (!create) {
      _supabaseClient = null;
      return null;
    }
    if (!_supabaseClient || win._RESET_SUPABASE_FOR_TEST) {
      const options = typeof win.__LKC_OBSERVABILITY_SUPABASE_OPTIONS__ === 'function'
        ? win.__LKC_OBSERVABILITY_SUPABASE_OPTIONS__({ system: 'LKC_SundayserviceAttendance' })
        : undefined;
      _supabaseClient = create(config.url, config.anonKey, options);
    }
    return _supabaseClient;
  }

  function formatDate(dStr) {
    if (!dStr) {
      const now = new Date();
      return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    }
    const parts = dStr.replace(/\//g, '-').split('-');
    if (parts.length === 3) {
      return `${parts[0]}-${String(parts[1]).padStart(2, '0')}-${String(parts[2]).padStart(2, '0')}`;
    }
    return dStr;
  }

  async function readAllRows(sb, table, columns, orderColumn) {
    const rows = [];
    const pageSize = 500;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await sb.from(table)
        .select(columns).order(orderColumn, { ascending: true })
        .range(offset, offset + pageSize - 1);
      if (error) throw new Error(error.message || '無法讀取名單');
      const page = data || [];
      rows.push(...page);
      if (page.length < pageSize) break;
    }
    return rows;
  }

  // 會友基本資料不再決定小組；小組與角色以 group_members 當前名單為準。
  async function attachCurrentGroups(sb, members) {
    const memberships = await readAllRows(sb, 'group_members', 'id,uid,group_name,role', 'id');
    const groupsByUid = new Map();
    for (const row of memberships) {
      const uid = String(row.uid || '').trim().toUpperCase();
      const group = String(row.group_name || '').trim();
      if (!uid || !group) continue;
      if (!groupsByUid.has(uid)) groupsByUid.set(uid, new Map());
      const groups = groupsByUid.get(uid);
      if (groups.has(group)) throw new Error('小組名單存在重複成員，無法確定身分');
      groups.set(group, String(row.role || '小羊').trim());
    }
    return members.map(member => {
      const groups = groupsByUid.get(String(member.uid || '').trim().toUpperCase()) || new Map();
      const names = [...groups.keys()].sort((a, b) => a.localeCompare(b, 'zh-Hant'));
      return { ...member, group_name: names.join('、'), role: names.length === 1
        ? groups.get(names[0])
        : names.map(name => `${groups.get(name)}(${name})`).join('、') };
    });
  }

  function syncToGasBackup(action, payload) {
    setTimeout(async () => {
      try {
        const apiUrl = (window.GAS_CONFIG && window.GAS_CONFIG.apiUrl) || window.GAS_URL;
        if (apiUrl) {
          const resp = await fetch(apiUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ action: action, data: payload, payload: payload })
          });
          if (!resp.ok) {
            console.warn(`[Attendance Backup] HTTP ${resp.status} (${action})`);
            return;
          }
          const json = typeof resp.json === 'function' ? await resp.json().catch(() => null) : null;
          const inner = json && json.data !== undefined ? json.data : json;
          if (json && json.error) {
            console.warn(`[Attendance Backup] GAS error (${action}):`, json.error);
          } else if (inner && typeof inner === 'object' && inner.success === false) {
            console.warn(`[Attendance Backup] GAS rejected (${action}):`, inner.message || inner.error);
          } else if (inner === 'STALE_REVISION') {
            console.warn(`[Attendance Backup] GAS STALE_REVISION (${action})`);
          }
          return;
        }

        const gasFn = window.churchAPI_original || window.churchAPI;
        if (typeof gasFn === 'function') {
          const res = await gasFn(action, payload);
          if (res && (res.success === false || res.error)) {
            console.warn(`[Attendance Backup] GAS rejected (${action}):`, res.message || res.error);
          }
        }
      } catch (e) {
        console.warn(`[Attendance Backup] GAS sync (${action}):`, e && e.message ? e.message : e);
      }
    }, 50);
  }

  function _computeAttendanceTrend(sessionMap, members, req) {
    const allDates = Object.keys(sessionMap).sort();
    if (allDates.length === 0) {
      return {
        periodHistory: "無",
        periodRecent: "無",
        sessionsHistory: 0,
        sessionsRecent: 0,
        details: []
      };
    }

    function parseDateKey(dKey) {
      const parts = String(dKey || '').replace(/\//g, '-').split('-');
      if (parts.length === 3) {
        return new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
      }
      const clean = String(dKey || '').replace(/\D/g, '');
      if (clean.length === 8) {
        return new Date(parseInt(clean.substring(0, 4), 10), parseInt(clean.substring(4, 6), 10) - 1, parseInt(clean.substring(6, 8), 10));
      }
      const d = new Date(dKey);
      return isNaN(d.getTime()) ? new Date(0) : d;
    }

    const recentWeeks = (req && req.recentWeeks) ? parseInt(req.recentWeeks, 10) : 8;
    const finalRecentWeeks = isNaN(recentWeeks) ? 8 : Math.max(3, recentWeeks);
    const RECENT_WINDOW_DAYS = finalRecentWeeks * 7;
    const MAX_HISTORY_DAYS = 365;

    const latestDateKey = allDates[allDates.length - 1];
    const latestDate = parseDateKey(latestDateKey);
    const cutoffDate = new Date(latestDate);
    cutoffDate.setDate(cutoffDate.getDate() - RECENT_WINDOW_DAYS);
    const maxHistoryDate = new Date(cutoffDate);
    maxHistoryDate.setDate(maxHistoryDate.getDate() - MAX_HISTORY_DAYS);

    const recentDates = [];
    const generalHistoryDates = [];
    allDates.forEach(d => {
      const dDate = parseDateKey(d);
      if (dDate > cutoffDate) recentDates.push(d);
      else if (dDate >= maxHistoryDate) generalHistoryDates.push(d);
    });

    const recentCount = recentDates.length;
    const details = [];

    Object.keys(members).forEach(uid => {
      let firstAppearanceDateStr = null;
      for (let i = 0; i < allDates.length; i++) {
        if (sessionMap[allDates[i]].uids.has(uid)) {
          firstAppearanceDateStr = allDates[i];
          break;
        }
      }
      if (!firstAppearanceDateStr) return;

      const firstAppDate = parseDateKey(firstAppearanceDateStr);
      const individualStartDate = firstAppDate > maxHistoryDate ? firstAppDate : maxHistoryDate;
      const historyDays = Math.ceil((cutoffDate.getTime() - individualStartDate.getTime()) / (1000 * 3600 * 24));
      // 歷史至少要有 8 週 (56 天) 才有參考價值，若未滿則不列入分析
      if (historyDays < 56) return;

      let historyAttended = 0, individualHistoryCount = 0;
      generalHistoryDates.forEach(d => {
        const dDate = parseDateKey(d);
        if (dDate >= individualStartDate) {
          individualHistoryCount++;
          if (sessionMap[d].uids.has(uid)) historyAttended++;
        }
      });
      let recentAttended = 0;
      recentDates.forEach(d => {
        if (sessionMap[d].uids.has(uid)) recentAttended++;
      });

      let consecutiveMisses = 0, lastAttendedDateKey = null;
      for (let i = allDates.length - 1; i >= 0; i--) {
        if (!sessionMap[allDates[i]].uids.has(uid)) consecutiveMisses++;
        else { lastAttendedDateKey = allDates[i]; break; }
      }

      let missingThreeWeeks = false;
      if (lastAttendedDateKey) {
        const lastDate = parseDateKey(lastAttendedDateKey);
        const diffDays = Math.floor((latestDate.getTime() - lastDate.getTime()) / (1000 * 3600 * 24));
        if (diffDays >= 21) missingThreeWeeks = true;
      } else if (consecutiveMisses > 0) {
        missingThreeWeeks = true;
      }

      const historyRate = individualHistoryCount > 0 ? Math.round((historyAttended / individualHistoryCount) * 100) : 0;
      const recentRate  = recentCount > 0 ? Math.round((recentAttended / recentCount) * 100) : 0;
      const rateDrop    = historyRate - recentRate;
      const dropScore   = rateDrop > 0 ? rateDrop : 0;

      details.push({
        name: members[uid].name,
        uid: uid,
        gender: members[uid].gender,
        inGroup: members[uid].inGroup,
        historyRate, recentRate, rateDrop, consecutiveMisses, dropScore, missingThreeWeeks,
        warningDesc: missingThreeWeeks ? "⚠️ 已連續三週未出席" : ""
      });
    });

    details.sort((a, b) => b.dropScore - a.dropScore);

    function fmt(dKey) {
      const d = parseDateKey(dKey);
      const y = d.getFullYear();
      const m = ('0' + (d.getMonth() + 1)).slice(-2);
      const day = ('0' + d.getDate()).slice(-2);
      return `${y}/${m}/${day}`;
    }

    return {
      periodHistory: generalHistoryDates.length > 0 ? (fmt(generalHistoryDates[0]) + " ~ " + fmt(generalHistoryDates[generalHistoryDates.length - 1])) : "無",
      periodRecent: recentDates.length > 0 ? (fmt(recentDates[0]) + " ~ " + fmt(recentDates[recentDates.length - 1])) : "無",
      sessionsHistory: generalHistoryDates.length,
      sessionsRecent: recentDates.length,
      details: details
    };
  }

  const AttendanceSupabaseService = {
    // ── 1. 場次分類 (getGroupConfig) ──────────────────────────
    async getGroupConfig() {
      return {
        "禮拜": ["台語", "華語", "聯合"],
        "主日學": ["主日學A班", "主日學B班"],
        "禱告會": ["禱告會"]
      };
    },

    // ── 2. 智慧點名名單 (getSmartAttendanceList & getQuickSyncData) ─
    async getSmartAttendanceList(payload) {
      const sb = getSupabase();
      if (!sb) throw new Error('Supabase 無法使用，無法讀取目前小組名單');

      let type = '華語';
      let dateVal = '';

      if (typeof payload === 'string') {
        type = payload;
      } else if (Array.isArray(payload)) {
        type = payload[0] || '華語';
        dateVal = payload[2] || '';
      } else if (payload && typeof payload === 'object') {
        type = payload.type || '華語';
        dateVal = payload.date || '';
      }

      const todayYMD = formatDate(dateVal);

      // 併發讀取：會友名冊、該場次專屬近 90 天出席計數、今日送出紀錄
      let countQuery;
      if (type === '聯合') {
        countQuery = sb.from('view_attendance_90days_by_service').select('uid, count_90d');
      } else {
        countQuery = sb.from('view_attendance_90days_by_service').select('uid, count_90d').eq('service_type', type);
      }

      const [members, countsRes, todayRes] = await Promise.all([
        this.getCurrentMemberProjection(),
        countQuery,
        sb.from('attendance_records').select('*').eq('service_type', type).eq('date', todayYMD).maybeSingle()
      ]);

      // 建立該場次專屬的 90 天計數字典
      const countMap = {};
      (countsRes.data || []).forEach(r => { 
        const c = parseInt(r.count_90d, 10) || 0;
        countMap[r.uid] = (countMap[r.uid] || 0) + c;
      });

      // 今日已送出 UID 集合
      const submittedUids = new Set(
        (todayRes.data && Array.isArray(todayRes.data.present_uids)) ? todayRes.data.present_uids : []
      );

      const activeList = [];
      const excludedNames = [];

      members.forEach(m => {
        if (m.is_excluded) {
          excludedNames.push(m.name);
          return;
        }

        const isSub = submittedUids.has(m.uid);
        const cnt = countMap[m.uid] || 0;
        const createTs = m.created_at ? new Date(m.created_at).getTime() : 0;

        activeList.push({
          id: m.uid,
          uid: m.uid,
          name: m.name,
          gender: m.gender || '',
          createDate: createTs,
          count: cnt,
          isChecked: isSub,
          isSubmitted: isSub,
          operatorId: '',
          group: m.group_name || '',
          role: m.role || '小羊',
          pendingSource: 'manual',
          pendingOwnerId: '',
          pendingRevision: 0,
          pendingUpdatedAt: 0,
          pendingLockedUntil: 0,
          pendingExpiresAt: 0
        });
      });

      // 依該場次 90 天出席次數 (降冪) 排序，次數相同按姓名繁體中文排序
      activeList.sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count;
        return a.name.localeCompare(b.name, 'zh-Hant');
      });

      const nfMale = todayRes.data ? (todayRes.data.new_friends_male || 0) : 0;
      const nfFemale = todayRes.data ? (todayRes.data.new_friends_female || 0) : 0;

      return {
        activeList: activeList,
        excludedNames: excludedNames,
        nfMale: nfMale,
        nfFemale: nfFemale,
        formalRevision: Date.now()
      };
    },

    async getQuickSyncData(payload) {
      return await this.getSmartAttendanceList(payload);
    },

    async updateDeviceMode(userId, mode) {
      return { status: 'success' };
    },

    // ── 3. 正式送出點名紀錄 (saveAttendance - 雙寫備份與聯集合併) ───────
    async saveAttendance(payload) {
      const sb = getSupabase();
      if (!sb) return await window.churchAPI('saveAttendance', payload);

      let dateStr, presentList, type, nfMale, nfFemale;

      if (Array.isArray(payload)) {
        dateStr = formatDate(payload[0]);
        presentList = Array.isArray(payload[1]) ? payload[1] : [];
        type = payload[2] || '華語';
        nfMale = parseInt(payload[3] || '0', 10) || 0;
        nfFemale = parseInt(payload[4] || '0', 10) || 0;
      } else if (payload && typeof payload === 'object') {
        dateStr = formatDate(payload.date || payload.dateText);
        presentList = Array.isArray(payload.presentList) ? payload.presentList : [];
        type = payload.type || payload.serviceType || '華語';
        nfMale = parseInt(payload.nfMale || '0', 10) || 0;
        nfFemale = parseInt(payload.nfFemale || '0', 10) || 0;
      }

      // 支援傳入 UID 或 姓名，若為姓名則自動對映至 UID
      const { data: allMembers } = await sb.from('church_members').select('uid, name');
      const nameToUid = new Map();
      const uidSet = new Set();
      (allMembers || []).forEach(m => {
        if (m.name) nameToUid.set(m.name.trim(), m.uid);
        if (m.uid) uidSet.add(m.uid);
      });

      const incomingUids = Array.from(new Set(presentList.map(item => {
        const str = String(item || '').trim();
        if (uidSet.has(str)) return str;
        if (nameToUid.has(str)) return nameToUid.get(str);
        return str;
      }).filter(Boolean)));

      // 讀取當天已有的出席 UID 並進行聯集合併
      const { data: existingRec } = await sb
        .from('attendance_records')
        .select('id, present_uids')
        .eq('service_type', type)
        .eq('date', dateStr)
        .maybeSingle();

      const existingUids = (existingRec && Array.isArray(existingRec.present_uids)) ? existingRec.present_uids : [];
      const finalUids = Array.from(new Set([...existingUids, ...incomingUids]));
      const isEmptyRecord = (finalUids.length === 0 && nfMale === 0 && nfFemale === 0);

      // 1. 立即寫入 Supabase (極速 <50ms)；全空紀錄比照 GAS 刪除或略過，避免產生 SUPABASE_ONLY 空列
      if (isEmptyRecord) {
        if (existingRec && existingRec.id) {
          const { error: delError } = await sb
            .from('attendance_records')
            .delete()
            .eq('id', existingRec.id);
          if (delError) throw delError;
        }
        syncToGasBackup('saveAttendance', payload);
        return '✅ 已清除當天空白紀錄';
      }

      const { error } = await sb
        .from('attendance_records')
        .upsert({
          service_type: type,
          date: dateStr,
          present_uids: finalUids,
          raw_list_str: finalUids.join(', '),
          new_friends_male: nfMale,
          new_friends_female: nfFemale,
          updated_at: new Date().toISOString()
        }, { onConflict: 'service_type,date' });

      if (error) throw error;

      // 2. 背景非同步同步至 Google Sheets 歷史存檔
      syncToGasBackup('saveAttendance', payload);

      return `✅ 同步成功 (出席: ${finalUids.length} 人, 新朋友: 男 ${nfMale} 人, 女 ${nfFemale} 人)`;
    },

    // ── 撤銷單筆出席 (revokeAttendance) ────────────────────────
    async revokeAttendance(nameOrUid, type, userId, dateStr, formalRevision) {
      const sb = getSupabase();
      if (!sb) return await window.churchAPI('revokeAttendance', nameOrUid, type, userId, dateStr, formalRevision);

      let targetUid = '';
      let targetType = '華語';
      let targetDate = formatDate('');

      if (Array.isArray(nameOrUid)) {
        targetUid = String(nameOrUid[0] || '').trim();
        targetType = nameOrUid[1] || '華語';
        targetDate = formatDate(nameOrUid[3] || '');
      } else {
        targetUid = String(nameOrUid || '').trim();
        targetType = type || '華語';
        targetDate = formatDate(dateStr || '');
      }

      // 如果傳入的是姓名，先轉為 UID
      if (!/^LK\d+$/i.test(targetUid)) {
        const { data: mem } = await sb.from('church_members').select('uid').eq('name', targetUid).maybeSingle();
        if (mem) targetUid = mem.uid;
      }

      const { data: existingRec } = await sb
        .from('attendance_records')
        .select('*')
        .eq('service_type', targetType)
        .eq('date', targetDate)
        .maybeSingle();

      if (!existingRec) return 'OK';

      const existingUids = Array.isArray(existingRec.present_uids) ? existingRec.present_uids : [];
      const updatedUids = existingUids.filter(u => u !== targetUid);
      const nfMale = Number(existingRec.new_friends_male || 0);
      const nfFemale = Number(existingRec.new_friends_female || 0);

      let error;
      if (updatedUids.length === 0 && nfMale === 0 && nfFemale === 0) {
        ({ error } = await sb
          .from('attendance_records')
          .delete()
          .eq('id', existingRec.id));
      } else {
        ({ error } = await sb
          .from('attendance_records')
          .update({
            present_uids: updatedUids,
            raw_list_str: updatedUids.join(', '),
            updated_at: new Date().toISOString()
          })
          .eq('id', existingRec.id));
      }

      if (error) throw error;

      setTimeout(async () => {
        try {
          if (typeof window.churchAPI === 'function') {
            const res = await window.churchAPI('revokeAttendance', nameOrUid, type, userId, dateStr, formalRevision);
            if (res && (res.success === false || res.error || res === 'STALE_REVISION')) {
              console.warn('[Revoke Backup] GAS rejected:', res.message || res.error || res);
            }
          }
        } catch (e) {
          console.warn('[Revoke Backup] GAS sync:', e && e.message ? e.message : e);
        }
      }, 10);

      return 'OK';
    },

    // ── 5. 點名統計報表 (getAttendanceStats - 極速讀取 Supabase) ────────
    async getAttendanceStats(req) {
      const sb = getSupabase();
      if (!sb) return await callGas('getAttendanceStats', req);

      const type = (req && req.type) || '華語';
      const mode = (req && req.mode) || 'single';
      const baseSheet = (req && req.baseSheet) || '會友名單';
      const isOfficialBase = baseSheet === '會員名單';

      // 依冷熱分流架構：Supabase 僅留存一年內資料，超過一年之查詢從線上資料庫 (GAS) 讀取
      const ONE_YEAR_MS = 365 * 24 * 60 * 60 * 1000;
      const oneYearAgoDate = new Date(Date.now() - ONE_YEAR_MS);
      const oneYearAgoStr = formatDate(`${oneYearAgoDate.getFullYear()}-${oneYearAgoDate.getMonth() + 1}-${oneYearAgoDate.getDate()}`);

      if (mode === 'single') {
        const dateStr = formatDate(req.date || '');
        if (dateStr && dateStr < oneYearAgoStr) {
          return await callGas('getAttendanceStats', req);
        }
      } else {
        const startStr = formatDate(req.start || '2025/01/01');
        if (startStr && startStr < oneYearAgoStr) {
          return await callGas('getAttendanceStats', req);
        }
      }

      const [churchMembers, officialRows, recsRes] = await Promise.all([
        this.getCurrentMemberProjection(),
        isOfficialBase ? readAllRows(sb, 'official_members', '*', 'seq') : Promise.resolve(null),
        (async () => {
          let query = sb.from('attendance_records').select('*');
          if (type.includes('合計')) {
            const groups = req.targetGroups || ['台語', '華語', '聯合'];
            query = query.in('service_type', groups);
          } else {
            query = query.eq('service_type', type);
          }
          if (mode === 'single') {
            const dateStr = formatDate(req.date || '');
            query = query.eq('date', dateStr);
          } else {
            const startStr = formatDate(req.start || '2025/01/01');
            const endStr = formatDate(req.end || '2027/12/31');
            query = query.gte('date', startStr).lte('date', endStr);
          }
          return await query;
        })()
      ]);

      const records = recsRes.data || [];
      const churchMemberMap = new Map();
      (churchMembers || []).forEach(m => {
        const uid = String(m.uid || '').trim().toUpperCase();
        if (uid) churchMemberMap.set(uid, m);
      });

      const members = isOfficialBase
        ? (officialRows || [])
            .filter(m => m && m.name && m.is_active !== false)
            .map(m => {
              const uid = String(m.uid || '').trim().toUpperCase();
              const linked = uid ? churchMemberMap.get(uid) : null;
              const categoryCode = String(m.category_code || '').trim();
              const categoryName = String(m.category_name || OFFICIAL_CAT_NAMES[categoryCode] || categoryCode).trim();
              return {
                uid,
                name: String(m.name || '').trim(),
                gender: (linked && linked.gender) || '',
                group_name: (linked && linked.group_name) || '',
                is_excluded: false,
                categoryCode,
                categoryName
              };
            })
        : (churchMembers || []);

      const memberMap = new Map();
      members.forEach(m => {
        const uid = String(m.uid || '').trim().toUpperCase();
        if (uid) memberMap.set(uid, m);
      });

      const eligibleUids = new Set(
        members
          .filter(m => !m.is_excluded && m.uid)
          .map(m => String(m.uid || '').trim().toUpperCase())
          .filter(Boolean)
      );

      if (mode === 'single') {
        const presentUidSet = new Set();
        let nfMale = 0, nfFemale = 0;

        records.forEach(r => {
          const uids = r.present_uids || [];
          uids.forEach(uid => {
            const normUid = String(uid || '').trim().toUpperCase();
            if (normUid) presentUidSet.add(normUid);
          });
          nfMale += Number(r.new_friends_male || 0);
          nfFemale += Number(r.new_friends_female || 0);
        });

        const scopedPresentUids = [...presentUidSet].filter(uid => eligibleUids.has(uid));
        let presentMale = 0, presentFemale = 0;
        scopedPresentUids.forEach(uid => {
          const m = memberMap.get(uid) || churchMemberMap.get(uid);
          if (m) {
            if (m.gender === '男') presentMale++;
            else if (m.gender === '女') presentFemale++;
          }
        });

        const details = members
          .filter(m => {
            const normUid = String(m.uid || '').trim().toUpperCase();
            return !m.is_excluded || (normUid && presentUidSet.has(normUid));
          })
          .map(m => {
            const normUid = String(m.uid || '').trim().toUpperCase();
            const attended = Boolean(normUid && presentUidSet.has(normUid));
            const row = {
              name: m.name,
              gender: m.gender || '',
              uid: m.uid || '',
              count: attended ? 1 : 0,
              attended,
              rate: 0,
              inGroup: Boolean(m.group_name && m.group_name !== '未分組')
            };
            if (isOfficialBase) {
              row.categoryCode = m.categoryCode || '';
              row.categoryName = m.categoryName || '';
            }
            return row;
          })
          .sort((a, b) => (b.attended ? 1 : 0) - (a.attended ? 1 : 0));

        return {
          presentCount: scopedPresentUids.length,
          newFriends: nfMale + nfFemale,
          nfMale,
          nfFemale,
          presentMale,
          presentFemale,
          details
        };
      } else {
        // Range mode: validDays must be number of distinct service dates (Sundays), not records.length
        const serviceDates = new Set(records.map(r => r.date));
        const validDays = serviceDates.size;
        const memberDatesMap = new Map();
        let nfMale = 0, nfFemale = 0;

        records.forEach(r => {
          const uids = r.present_uids || [];
          uids.forEach(uid => {
            const normUid = String(uid || '').trim().toUpperCase();
            if (!normUid) return;
            if (!memberDatesMap.has(normUid)) memberDatesMap.set(normUid, new Set());
            memberDatesMap.get(normUid).add(r.date);
          });
          nfMale += Number(r.new_friends_male || 0);
          nfFemale += Number(r.new_friends_female || 0);
        });

        // 依 (date, uid) 去重計算總出席人次與男女人數，並依基準名單 eligibleUids 過濾
        let sumMemberCounts = 0;
        let totalPresentMale = 0, totalPresentFemale = 0;
        memberDatesMap.forEach((datesSet, uid) => {
          if (!eligibleUids.has(uid)) return;
          const daysAttended = datesSet.size;
          sumMemberCounts += daysAttended;
          const m = memberMap.get(uid) || churchMemberMap.get(uid);
          if (m) {
            if (m.gender === '男') totalPresentMale += daysAttended;
            else if (m.gender === '女') totalPresentFemale += daysAttended;
          }
        });

        const totalAttendedPersons = sumMemberCounts + nfMale + nfFemale;
        const avgCount = validDays > 0 ? Math.round(totalAttendedPersons / validDays) : 0;
        const avgPresentCount = validDays > 0 ? Math.round(sumMemberCounts / validDays) : 0;
        const avgMale = validDays > 0 ? Math.round(totalPresentMale / validDays) : 0;
        const avgFemale = validDays > 0 ? Math.round(totalPresentFemale / validDays) : 0;
        const avgNfMale = validDays > 0 ? Math.round(nfMale / validDays) : 0;
        const avgNfFemale = validDays > 0 ? Math.round(nfFemale / validDays) : 0;

        const details = members
          .map(m => {
            const normUid = String(m.uid || '').trim().toUpperCase();
            const count = (normUid && memberDatesMap.has(normUid)) ? memberDatesMap.get(normUid).size : 0;
            const rate = validDays > 0 ? Math.min(100, Math.round((count / validDays) * 100)) : 0;
            const row = {
              name: m.name,
              gender: m.gender || '',
              uid: m.uid || '',
              count,
              rate,
              inGroup: Boolean(m.group_name && m.group_name !== '未分組'),
              is_excluded: m.is_excluded
            };
            if (isOfficialBase) {
              row.categoryCode = m.categoryCode || '';
              row.categoryName = m.categoryName || '';
            }
            return row;
          })
          .filter(m => !m.is_excluded || m.count > 0)
          .sort((a, b) => b.rate - a.rate);

        return {
          presentCount: avgPresentCount,
          newFriends: avgNfMale + avgNfFemale,
          nfMale: avgNfMale,
          nfFemale: avgNfFemale,
          presentMale: avgMale,
          presentFemale: avgFemale,
          avgCount,
          validDays,
          details
        };
      }
    },

    // ── 6. 出席頻率變化分析 (getAttendanceTrend - 支援冷熱路徑資料彙集) ──
    async getAttendanceTrend(req) {
      const sb = getSupabase();
      if (!sb) return await callGas('getAttendanceTrend', req);

      const type = (req && req.type) || '華語';
      let targetTypes = [];
      if (type.includes('合計')) {
        targetTypes = (req && Array.isArray(req.targetGroups) && req.targetGroups.length > 0)
          ? req.targetGroups
          : ['台語', '華語', '聯合'];
      } else {
        targetTypes = [type];
      }

      const startStr = formatDate((req && req.start) || '2025/01/01');
      const endStr = formatDate((req && req.end) || '2027/12/31');
      const baseSheet = (req && req.baseSheet) || '會友名單';

      // 依冷熱分流架構：以一年為分界（Supabase 留存近一年資料，超過一年為冷資料）
      const ONE_YEAR_MS = 365 * 24 * 60 * 60 * 1000;
      const oneYearAgoDate = new Date(Date.now() - ONE_YEAR_MS);
      const oneYearAgoStr = formatDate(`${oneYearAgoDate.getFullYear()}-${oneYearAgoDate.getMonth() + 1}-${oneYearAgoDate.getDate()}`);

      // 1. 取得名單（依基準過濾，並標記小組狀態）
      const membersMap = {};
      if (baseSheet === '會員名單') {
        const [{ data: dbMembers, error: memErr }, officialRows] = await Promise.all([
          sb.from('church_members').select('uid, name, gender, group_name'),
          readAllRows(sb, 'official_members', 'id, seq, name, uid, is_active', 'seq')
        ]);
        if (memErr) throw memErr;
        const linkedByUid = new Map();
        (dbMembers || []).forEach(m => {
          const uid = String(m.uid || '').trim().toUpperCase();
          if (uid) linkedByUid.set(uid, m);
        });
        (officialRows || []).forEach(m => {
          if (!m || m.is_active === false) return;
          const uid = String(m.uid || '').trim().toUpperCase();
          if (!uid) return;
          const linked = linkedByUid.get(uid);
          membersMap[uid] = {
            name: m.name,
            gender: (linked && linked.gender) || '-',
            inGroup: Boolean(linked && linked.group_name && linked.group_name !== '未分組')
          };
        });
      } else {
        const { data: dbMembers, error: memErr } = await sb
          .from('church_members')
          .select('uid, name, gender, group_name, is_excluded, is_official_member');
        if (memErr) throw memErr;

        (dbMembers || []).forEach(m => {
          if (m.is_excluded) return;
          const uid = String(m.uid || '').trim().toUpperCase();
          if (!uid) return;
          membersMap[uid] = {
            name: m.name,
            gender: m.gender || '-',
            inGroup: Boolean(m.group_name && m.group_name !== '未分組')
          };
        });
      }

      // 2. 收集場次點名紀錄（冷熱路徑資料彙集）
      const sessionMap = {}; // dateStr -> { uids: Set<string>, nfCount: number }

      function addRecordToSessionMap(r) {
        if (!r || !r.date) return;
        const dStr = formatDate(r.date);
        if (!sessionMap[dStr]) sessionMap[dStr] = { uids: new Set(), nfCount: 0 };
        const uids = Array.isArray(r.present_uids) ? r.present_uids : [];
        uids.forEach(u => {
          const cleanU = String(u || '').trim().toUpperCase();
          if (cleanU) sessionMap[dStr].uids.add(cleanU);
        });
        const nfMale = Number(r.new_friends_male || 0);
        const nfFemale = Number(r.new_friends_female || 0);
        sessionMap[dStr].nfCount = Math.max(sessionMap[dStr].nfCount, nfMale + nfFemale);
      }

      if (startStr >= oneYearAgoStr) {
        // 情況 A：純熱路徑 (<50ms)
        const { data: hotRecs, error: hotErr } = await sb
          .from('attendance_records')
          .select('service_type, date, present_uids, new_friends_male, new_friends_female')
          .in('service_type', targetTypes)
          .gte('date', startStr)
          .lte('date', endStr);

        if (hotErr) throw hotErr;
        (hotRecs || []).forEach(addRecordToSessionMap);
      } else {
        // 情況 B：冷熱資料彙集路徑（跨年份）
        // B1. 熱路徑拉取 (oneYearAgoStr ~ endStr)
        const { data: hotRecs, error: hotErr } = await sb
          .from('attendance_records')
          .select('service_type, date, present_uids, new_friends_male, new_friends_female')
          .in('service_type', targetTypes)
          .gte('date', oneYearAgoStr)
          .lte('date', endStr);

        if (hotErr) console.warn('[AttendanceTrend] 讀取熱端資料異常:', hotErr.message);

        // B2. 冷路徑從線上資料庫 (GAS) 拉取歷史紀錄 (startStr ~ oneYearAgoStr)
        let coldRecs = [];
        try {
          const gasRes = await callGas('getAttendanceRecords', {
            types: targetTypes,
            start: startStr,
            end: oneYearAgoStr
          });
          if (Array.isArray(gasRes)) {
            coldRecs = gasRes;
          }
        } catch (coldErr) {
          console.warn('[AttendanceTrend] 讀取冷端資料異常，嘗試全量退回 GAS:', coldErr.message);
          return await callGas('getAttendanceTrend', req);
        }

        // B3. 彙集冷熱資料（冷端先入，熱端覆蓋或合併）
        (coldRecs || []).forEach(addRecordToSessionMap);
        (hotRecs || []).forEach(addRecordToSessionMap);
      }

      const allDates = Object.keys(sessionMap).sort();
      if (allDates.length === 0) {
        // 若彙集後完全無場次，回退 GAS
        try {
          return await callGas('getAttendanceTrend', req);
        } catch (e) {
          return {
            periodHistory: "無",
            periodRecent: "無",
            sessionsHistory: 0,
            sessionsRecent: 0,
            details: []
          };
        }
      }

      return _computeAttendanceTrend(sessionMap, membersMap, req);
    },

    // ── 4. 會友名冊維護 (getAllMembers & getMemberManagementData) ─
    async getCurrentMemberProjection() {
      const sb = getSupabase();
      if (!sb) throw new Error('Supabase 無法使用，無法讀取目前會友名單');
      const data = await readAllRows(sb, 'church_members', '*', 'uid');
      return attachCurrentGroups(sb, data);
    },

    async getAllMembers() {
      const currentMembers = await this.getCurrentMemberProjection();
      return currentMembers.map(m => [
        m.name,
        m.gender || '',
        m.created_at ? new Date(m.created_at).toISOString().slice(0, 10).replace(/-/g, '/') : '',
        (m.metadata && m.metadata.note) || '',
        Boolean(m.is_excluded),
        m.updated_at ? new Date(m.updated_at).toISOString().slice(0, 10).replace(/-/g, '/') : '',
        '',
        m.uid,
        m.group_name || '',
        m.role || '小羊'
      ]);
    },

    async getMemberManagementData() {
      const sb = getSupabase();
      const usageByUid = {};

      if (sb) {
        const currentMembers = await this.getCurrentMemberProjection();
        if (Array.isArray(currentMembers)) {
          const rows = currentMembers.map(m => {
            const uid = String(m.uid || '').trim().toUpperCase();
            const isEffective = Boolean(m.group_name) || Boolean(m.is_official_member);
            usageByUid[uid] = { effective: isEffective };

            return [
              m.name,
              m.gender || '',
              m.created_at ? new Date(m.created_at).toISOString().slice(0, 10).replace(/-/g, '/') : '',
              (m.metadata && m.metadata.note) || '',
              Boolean(m.is_excluded),
              m.updated_at ? new Date(m.updated_at).toISOString().slice(0, 10).replace(/-/g, '/') : '',
              '',
              m.uid,
              m.group_name || '',
              m.role || '小羊'
            ];
          });

          // 背景向 GAS 補齊歷史使用狀態（防刪除保護），不阻塞名單首次顯示
          callGas('getMemberManagementData').then(gasData => {
            const win = getWin();
            const gasUsage = gasData && gasData.usageByUid;
            if (!gasUsage || typeof win.dispatchEvent !== 'function' || typeof CustomEvent !== 'function') return;
            const merged = { ...usageByUid };
            Object.keys(gasUsage).forEach(k => {
              const uid = String(k || '').trim().toUpperCase();
              if (gasUsage[k] && gasUsage[k].effective) {
                merged[uid] = { effective: true };
              }
            });
            win.dispatchEvent(new CustomEvent('lkc:member-usage-ready', { detail: { usageByUid: merged } }));
          }).catch(err => {
            console.warn('[MemberManagement] 背景讀取 GAS 使用狀態失敗:', err.message);
          });

          return {
            members: rows,
            usageByUid: usageByUid
          };
        }
      }

      throw new Error('Supabase 無法使用，無法讀取目前會友名單');
    },

    async addMember(payload) {
      const sb = getSupabase();
      if (!sb) return await window.churchAPI('addMember', payload);

      if (Array.isArray(payload)) payload = payload[0] || {};
      payload = payload || {};

      const name = String(payload.name || '').trim();
      if (!name) throw new Error('會友姓名為必填');

      // 檢查是否已存在（避免同名雙筆時 maybeSingle 靜默失敗）
      const { data: existingRows, error: existingErr } = await sb
        .from('church_members')
        .select('uid, name')
        .eq('name', name)
        .limit(2);
      if (existingErr) throw existingErr;
      const existing = Array.isArray(existingRows) && existingRows.length > 0 ? existingRows[0] : null;

      if (existing) {
        return `⚠️ 會友姓名「${name}」已存在（編號：${existing.uid}）`;
      }

      // 取得最大 UID
      const { data: allMems } = await sb.from('church_members').select('uid');
      let maxNum = 0;
      (allMems || []).forEach(m => {
        const match = String(m.uid || '').match(/^LK(\d+)$/i);
        if (match) {
          const n = parseInt(match[1], 10);
          if (n > maxNum) maxNum = n;
        }
      });
      const newUid = 'LK' + String(maxNum + 1).padStart(5, '0');

      const nowIso = new Date().toISOString();
      const groupName = String(payload.group || payload.group_name || '').trim();
      const role = groupName ? String(payload.role || '小羊').trim() : '';
      const row = {
        uid: newUid,
        name: name,
        gender: payload.gender || '男',
        group_name: groupName,
        role: role,
        is_excluded: Boolean(payload.isExcluded),
        metadata: { note: payload.note || '' },
        created_at: nowIso,
        updated_at: nowIso,
        ...(groupName ? { group_updated_at: nowIso } : {})
      };

      const { error } = await sb.from('church_members').insert(row);
      if (error) throw error;

      // 同步備份時必須帶上已核發的 UID，避免 GAS 端自行重新取號造成撞號
      syncToGasBackup('addMember', { ...payload, uid: newUid, group: groupName, role });

      return `✅ 成功新增會友：${name}（編號：${newUid}）`;
    },

    async updateMember(oldName, newData) {
      const sb = getSupabase();
      if (!sb) return await window.churchAPI('updateMember', oldName, newData);

      // 支援 api.js 傳入陣列 [oldName, newData] 或單一物件或多參數呼叫
      if (Array.isArray(oldName)) {
        newData = oldName[1] || {};
        oldName = oldName[0];
      } else if (oldName && typeof oldName === 'object' && !newData) {
        newData = oldName;
        oldName = newData.oldName || newData.name;
      }
      newData = newData || {};

      const targetName = String(oldName || newData.oldName || newData.name || '').trim();
      const targetUid = String(newData.uid || newData.id || '').trim();

      const nowIso = new Date().toISOString();
      const updates = {
        name: String(newData.name || targetName).trim(),
        gender: newData.gender || '',
        is_excluded: Boolean(newData.isExcluded),
        metadata: { note: newData.note || '' },
        updated_at: nowIso
      };

      if (newData.group !== undefined || newData.group_name !== undefined) {
        updates.group_name = newData.group !== undefined ? newData.group : newData.group_name;
        updates.group_updated_at = nowIso;
      }
      if (newData.role !== undefined) {
        updates.role = newData.role;
        updates.group_updated_at = nowIso;
      }

      let query = sb.from('church_members').update(updates);
      if (targetUid && /^LK\d+$/i.test(targetUid)) {
        query = query.eq('uid', targetUid);
      } else {
        query = query.eq('name', targetName);
      }

      const { error } = await query;
      if (error) throw error;

      syncToGasBackup('updateMember', [targetName, newData]);

      return '✅ 成功更新會友：' + updates.name;
    },

    async deleteMember(name) {
      const sb = getSupabase();
      if (!sb) return await callGas('deleteMember', name);

      if (Array.isArray(name)) name = name[0];
      else if (name && typeof name === 'object') name = name.name;
      name = String(name || '').trim();
      if (!name) throw new Error('請指定要刪除的會友姓名');

      const { data: mem } = await sb
        .from('church_members')
        .select('uid, name, group_name, is_official_member')
        .eq('name', name)
        .maybeSingle();
      if (!mem) throw new Error('找不到會友：' + name);

      if (mem.group_name || mem.is_official_member) {
        throw new Error('此會友具備小組或正式會籍關聯，無法直接刪除；請改設為「不統計」。');
      }

      // 檢查線上資料庫 (GAS) 全量歷史出席與小組關聯
      try {
        const gasData = await callGas('getMemberManagementData');
        const usage = (gasData && gasData.usageByUid && gasData.usageByUid[mem.uid]) || {};
        if (usage.effective) {
          throw new Error('此會友在線上資料庫中曾有點名紀錄或小組關聯，無法直接刪除；請改設為「不統計」。');
        }
      } catch (e) {
        if (e.message && e.message.includes('無法直接刪除')) throw e;
      }

      // 檢查 Supabase 近一年出席紀錄
      const { data: att } = await sb
        .from('attendance_records')
        .select('id')
        .contains('present_uids', [mem.uid])
        .limit(1);

      if (att && att.length > 0) {
        throw new Error('此會友曾有歷史出席紀錄，無法直接刪除；請改設為「不統計」。');
      }

      const { error } = await sb.from('church_members').delete().eq('uid', mem.uid);
      if (error) throw error;

      syncToGasBackup('deleteMember', name);

      return '✅ 成功刪除會友：' + name;
    },

    // ── 5. 和會正式會員名冊 (getOfficialMembers / saveOfficialMember / syncOfficialMemberUIDs) ─
    async getOfficialMembers() {
      const sb = getSupabase();
      if (!sb) return await window.churchAPI('getOfficialMembers');

      const rows = await readAllRows(sb, 'official_members', '*', 'seq');

      return (rows || []).map((m, idx) => ({
        rowIndex: m.seq || idx + 1,
        id: m.id,
        officialMemberCode: m.official_member_code || '',
        name: m.name,
        categoryCode: m.category_code || 'CAT_1',
        categoryName: m.category_name || '1. 應到會員',
        uid: m.uid || '',
        status: m.status || (m.uid ? 'MATCHED' : 'UNMATCHED'),
        votingRights: Boolean(m.voting_rights),
        isResident: Boolean(m.is_resident),
        notes: m.notes || '',
        isActive: m.is_active !== false
      }));
    },

    async saveOfficialMember(payload) {
      const sb = getSupabase();
      if (!sb) return await callGas('saveOfficialMember', payload);

      if (Array.isArray(payload)) payload = payload[0] || {};
      payload = payload || {};

      const name = String(payload.name || '').trim();
      if (!name) throw new Error('請提供會員姓名');

      const categoryCode = String(payload.categoryCode || payload.category_code || 'CAT_1').trim();
      const categoryName = String(
        OFFICIAL_CAT_NAMES[categoryCode] || payload.categoryName || payload.category_name || categoryCode
      ).trim();
      const votingRights = Boolean(payload.votingRights !== undefined ? payload.votingRights : payload.voting_rights);
      const isResident = Boolean(payload.isResident !== undefined ? payload.isResident : payload.is_resident);
      const rawActive = payload.isActive !== undefined ? payload.isActive : payload.is_active;
      const isActive = rawActive === undefined || rawActive === null
        ? true
        : (rawActive !== false && !['false', '0', 'inactive', 'disabled', '停用', '否', 'n', 'no'].includes(String(rawActive).trim().toLowerCase()));
      const notes = String(payload.notes || '').trim();
      const explicitId = String(payload.id || '').trim();
      const explicitUid = String(payload.uid || '').trim().toUpperCase();
      const isChildOnly = categoryCode === 'CAT_5' || categoryCode === 'CAT_6';

      // 查找既有紀錄（優先依 id，否則依姓名）
      let existing = null;
      if (explicitId) {
        const { data, error } = await sb.from('official_members').select('*').eq('id', explicitId).maybeSingle();
        if (error) throw error;
        existing = data;
      }
      if (!existing) {
        const { data, error } = await sb.from('official_members').select('*').eq('name', name).maybeSingle();
        if (error) throw error;
        existing = data;
      }

      // 防覆寫鎖定保護：既有 UID 非空白時維持原 UID
      let resolvedUid = existing && existing.uid ? String(existing.uid).trim().toUpperCase() : '';
      if (!resolvedUid && explicitUid && /^LK\d+$/i.test(explicitUid)) {
        resolvedUid = explicitUid;
      }
      if (!resolvedUid && !isChildOnly) {
        const { data: cmMatch, error: cmErr } = await sb
          .from('church_members')
          .select('uid')
          .eq('name', name)
          .maybeSingle();
        if (cmErr) throw cmErr;
        if (cmMatch && cmMatch.uid) {
          resolvedUid = String(cmMatch.uid).trim().toUpperCase();
        }
      }

      const status = resolvedUid ? 'MATCHED' : (isChildOnly ? 'CHILD_ONLY' : 'UNMATCHED');
      const nowIso = new Date().toISOString();
      let savedRow = null;

      if (existing && existing.id) {
        const updates = {
          name,
          category_code: categoryCode,
          category_name: categoryName,
          uid: resolvedUid,
          status,
          voting_rights: votingRights,
          is_resident: isResident,
          notes,
          is_active: isActive,
          updated_at: nowIso
        };
        const { data, error } = await sb
          .from('official_members')
          .update(updates)
          .eq('id', existing.id)
          .select()
          .single();
        if (error) throw error;
        savedRow = data;
      } else {
        const { data: seqRows, error: seqErr } = await sb
          .from('official_members')
          .select('seq');
        if (seqErr) throw seqErr;
        let maxSeq = 0;
        (seqRows || []).forEach(r => {
          const n = Number(r && r.seq || 0);
          if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
        });
        const nextSeq = maxSeq + 1;
        const explicitCode = String(payload.officialMemberCode || payload.official_member_code || '').trim();
        const officialMemberCode = explicitCode || `${categoryCode.replace('_', '')}-${String(nextSeq).padStart(3, '0')}`;
        const insertRow = {
          seq: nextSeq,
          official_member_code: officialMemberCode,
          name,
          category_code: categoryCode,
          category_name: categoryName,
          uid: resolvedUid,
          status,
          voting_rights: votingRights,
          is_resident: isResident,
          notes,
          is_active: isActive,
          created_at: nowIso,
          updated_at: nowIso
        };
        const { data, error } = await sb
          .from('official_members')
          .insert(insertRow)
          .select()
          .single();
        if (error) throw error;
        savedRow = data;
      }

      // 同步更新 church_members 旗標（若該 UID 存在於主檔中）
      if (resolvedUid) {
        const { error: cmUpdErr } = await sb
          .from('church_members')
          .update({
            is_official_member: isActive,
            official_category: isActive ? categoryName : '',
            official_updated_at: nowIso
          })
          .eq('uid', resolvedUid);
        if (cmUpdErr) {
          console.warn('[OfficialMembers] 同步 church_members 旗標失敗:', cmUpdErr.message);
        }
      }

      syncToGasBackup('saveOfficialMember', {
        ...payload,
        name,
        categoryCode,
        categoryName,
        uid: resolvedUid,
        officialMemberCode: (savedRow && savedRow.official_member_code) || '',
        votingRights,
        isResident,
        isActive,
        notes
      });

      const actionLabel = existing ? (isActive ? '會員資料與類別更新成功' : '已停用該正式會員') : '新正式會員新增成功';
      return {
        success: true,
        message: `✅ ${actionLabel}：${name}（${categoryName}）`,
        rowIndex: savedRow ? savedRow.seq : 0,
        data: savedRow ? {
          rowIndex: savedRow.seq,
          id: savedRow.id,
          officialMemberCode: savedRow.official_member_code || '',
          name: savedRow.name,
          categoryCode: savedRow.category_code,
          categoryName: savedRow.category_name,
          uid: savedRow.uid || '',
          status: savedRow.status || '',
          votingRights: Boolean(savedRow.voting_rights),
          isResident: Boolean(savedRow.is_resident),
          notes: savedRow.notes || '',
          isActive: savedRow.is_active !== false
        } : null
      };
    },

    async syncOfficialMemberUIDs() {
      const sb = getSupabase();
      if (!sb) return await callGas('syncOfficialMemberUIDs');

      const [officialRows, churchRows] = await Promise.all([
        readAllRows(sb, 'official_members', '*', 'seq'),
        readAllRows(sb, 'church_members', 'uid, name', 'uid')
      ]);

      const nameToUid = new Map();
      (churchRows || []).forEach(m => {
        const n = String(m && m.name || '').trim();
        const u = String(m && m.uid || '').trim().toUpperCase();
        if (n && u && !nameToUid.has(n)) nameToUid.set(n, u);
      });

      let updatedCount = 0;
      let lockedCount = 0;
      let unmatchedCount = 0;
      const nowIso = new Date().toISOString();

      for (const om of officialRows || []) {
        const name = String(om && om.name || '').trim();
        if (!name) continue;
        const catCode = String(om.category_code || '').trim();
        const curUid = String(om.uid || '').trim().toUpperCase();
        const isChildOnly = catCode === 'CAT_5' || catCode === 'CAT_6';

        if (isChildOnly) {
          if (!curUid && om.status !== 'CHILD_ONLY') {
            const { error } = await sb
              .from('official_members')
              .update({ status: 'CHILD_ONLY', updated_at: nowIso })
              .eq('id', om.id);
            if (error) throw error;
          }
          continue;
        }

        if (curUid) {
          lockedCount++;
          continue;
        }

        const matchedUid = nameToUid.get(name);
        if (matchedUid) {
          const { error } = await sb
            .from('official_members')
            .update({ uid: matchedUid, status: 'MATCHED', updated_at: nowIso })
            .eq('id', om.id);
          if (error) throw error;

          await sb
            .from('church_members')
            .update({
              is_official_member: om.is_active !== false,
              official_category: om.is_active !== false ? (om.category_name || '') : '',
              official_updated_at: nowIso
            })
            .eq('uid', matchedUid);

          updatedCount++;
        } else {
          if (om.status !== 'UNMATCHED') {
            const { error } = await sb
              .from('official_members')
              .update({ status: 'UNMATCHED', updated_at: nowIso })
              .eq('id', om.id);
            if (error) throw error;
          }
          unmatchedCount++;
        }
      }

      syncToGasBackup('syncOfficialMemberUIDs', {});

      return {
        success: true,
        updatedCount,
        lockedCount,
        unmatchedCount
      };
    }
  };

  if (typeof window !== 'undefined') {
    window.AttendanceSupabaseService = AttendanceSupabaseService;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { AttendanceSupabaseService };
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
