// ⚡ apps/LKC_Group/group-supabase.js
// 小組點名與名冊系統 Supabase 本地熱響應服務模組 (<50ms)
// 包含小組登入驗證、組員名冊讀取、每週點名送出、名冊拖曳排序、週報與統計中心

(function() {
  const ADMIN_CODE = 'LK31';
  const OBFUSCATION_KEY = 'LKC-Secure-2026';
  const ENC_PREFIX = 'enc_';

  function decryptId(str) {
    if (typeof window.decryptGroupCode === 'function') {
      return window.decryptGroupCode(str);
    }
    const safeStr = String(str || '');
    if (!safeStr || safeStr.indexOf(ENC_PREFIX) !== 0) return safeStr;
    try {
      var hex = safeStr.substring(ENC_PREFIX.length);
      var plainText = '';
      for (var i = 0; i < hex.length; i += 2) {
        var charCode = parseInt(hex.substring(i, i + 2), 16);
        var decCharCode = charCode ^ OBFUSCATION_KEY.charCodeAt((i / 2) % OBFUSCATION_KEY.length);
        plainText += String.fromCharCode(decCharCode);
      }
      return plainText;
    } catch (e) {
      return safeStr;
    }
  }

  function encryptId(str) {
    if (typeof window.encryptGroupCode === 'function') {
      return window.encryptGroupCode(str);
    }
    const safeStr = String(str || '');
    if (!safeStr || safeStr.indexOf(ENC_PREFIX) === 0) return safeStr;
    var hex = '';
    for (var i = 0; i < safeStr.length; i++) {
      var charCode = safeStr.charCodeAt(i) ^ OBFUSCATION_KEY.charCodeAt(i % OBFUSCATION_KEY.length);
      var hexByte = charCode.toString(16).padStart(2, '0');
      hex += hexByte;
    }
    return ENC_PREFIX + hex;
  }

  let _cachedNameDirectory = null;
  let _cachedMembersList = null;
  let _cachedNameDirectoryTime = 0;

  // 主日統計的分類設定與統計服務是小組頁的唯一主日資料來源。
  const DEFAULT_ATTENDANCE_GROUPS = {
    '禮拜': ['台語', '華語', '聯合'],
    '主日學': ['主日學A班', '主日學B班']
  };

  function normalizeAttendanceUid(value) {
    return String(value || '').trim().toUpperCase();
  }

  function getNextAttendanceDate(dateValue) {
    if (!dateValue) return dateValue;
    const match = String(dateValue).match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (!match) return dateValue;
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    if (Number.isNaN(date.getTime())) return dateValue;
    date.setDate(date.getDate() + 1);
    return [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0')
    ].join('/');
  }

  async function getCanonicalAttendanceConfig() {
    const AttendanceSupabaseService = window.AttendanceSupabaseService;
    if (AttendanceSupabaseService && typeof AttendanceSupabaseService.getGroupConfig === 'function') {
      try {
        const config = await AttendanceSupabaseService.getGroupConfig();
        if (config && typeof config === 'object') return config;
      } catch (e) {
        console.warn('[GroupSupabase] 讀取主日統計分類設定失敗，使用預設設定:', e);
      }
    }
    return DEFAULT_ATTENDANCE_GROUPS;
  }

  async function callCanonicalAttendanceStats(category, mode, startDate, endDate, config) {
    const targetGroups = Array.isArray(config && config[category]) && config[category].length
      ? config[category]
      : DEFAULT_ATTENDANCE_GROUPS[category];
    const request = {
      type: category + '合計',
      mode: mode,
      baseSheet: '會友名單',
      targetGroups: targetGroups
    };

    if (mode === 'single') {
      request.date = startDate;
    } else {
      // 主日統計頁以「隔日」作為區間結束值；沿用同一個契約，避免邊界日算法分歧。
      request.start = startDate || '1900/01/01';
      request.end = getNextAttendanceDate(endDate) || '2999/12/31';
    }

    const AttendanceSupabaseService = window.AttendanceSupabaseService;
    if (AttendanceSupabaseService && typeof AttendanceSupabaseService.getAttendanceStats === 'function') {
      try {
        const result = await AttendanceSupabaseService.getAttendanceStats(request);
        if (result && typeof result === 'object') return result;
      } catch (e) {
        console.warn('[GroupSupabase] 主日統計服務失敗，改走 GAS 主日統計:', e);
      }
    }

    const gasFn = window.churchAPI_original || window.churchAPI;
    if (typeof gasFn === 'function') {
      const result = await gasFn('getAttendanceStats', request);
      return result && result.data !== undefined ? result.data : result;
    }
    throw new Error('主日點名統計服務尚未載入');
  }

  function indexCanonicalAttendanceDetails(stats) {
    const details = Array.isArray(stats && stats.details) ? stats.details : [];
    const map = new Map();
    details.forEach(detail => {
      const uid = normalizeAttendanceUid(detail && detail.uid);
      if (uid) map.set(uid, detail);
    });
    return map;
  }

  function getCanonicalAttendanceCount(detailMap, uid) {
    const detail = detailMap.get(normalizeAttendanceUid(uid));
    if (!detail) return 0;
    if (detail.count !== undefined) return Number(detail.count) || 0;
    return detail.attended ? 1 : 0;
  }


  function getSupabase() {
    if (window._supabase) return window._supabase;
    const config = window._SUPABASE_CONFIG || window.SUPABASE_CONFIG;
    const create = (window.supabase && window.supabase.createClient) || (typeof supabase !== 'undefined' && supabase.createClient);
    if (config && create) {
      const options = typeof window.__LKC_OBSERVABILITY_SUPABASE_OPTIONS__ === 'function'
        ? window.__LKC_OBSERVABILITY_SUPABASE_OPTIONS__({ system: 'LKC_Group' })
        : undefined;
      window._supabase = create(config.url, config.anonKey, options);
      return window._supabase;
    }
    return null;
  }

  function syncToGasBackup(action, payload) {
    setTimeout(async () => {
      try {
        const gasFn = window.churchAPI_original || window.churchAPI;
        if (typeof gasFn === 'function') {
          const res = await gasFn(action, payload);
          if (res && (res.success === false || res.error)) {
            console.warn(`[Group Backup] GAS rejected (${action}):`, res.message || res.error);
          }
          return;
        }

        const apiUrl = window.GAS_URL;
        if (apiUrl) {
          const resp = await fetch(apiUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ action: action, data: payload, payload: payload })
          });
          if (!resp.ok) {
            console.warn(`[Group Backup] HTTP ${resp.status} (${action})`);
            return;
          }
          const json = typeof resp.json === 'function' ? await resp.json().catch(() => null) : null;
          if (json && (json.success === false || json.error)) {
            console.warn(`[Group Backup] GAS rejected (${action}):`, json.message || json.error);
          }
        }
      } catch (e) {
        console.warn(`[Group Backup] GAS sync (${action}):`, e && e.message ? e.message : e);
      }
    }, 50);
  }

  // Preserve calendar dates. Convert only instants with an explicit time zone.
  function attendanceDate(value) {
    const raw = String(value || '').trim();
    const day = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(.*)$/.exec(raw);
    if (!day) return '';
    const date = [day[1], day[2].padStart(2, '0'), day[3].padStart(2, '0')].join('-');
    const midnight = new Date(date + 'T00:00:00Z');
    if (!Number.isFinite(midnight.getTime()) || midnight.toISOString().slice(0, 10) !== date) return '';
    if (!day[4]) return date;
    if (!/^T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/i.test(day[4])) return '';
    const instant = new Date(date + day[4]);
    if (!Number.isFinite(instant.getTime())) return '';
    return new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit'
    }).format(instant);
  }

  async function attendanceRoster(sb, groupName, present, absent) {
    const uid = /^LK\d+$/i;
    const clean = item => String(item ?? '').trim();
    const names = [...new Set([...present, ...absent].map(clean).filter(v => !uid.test(v)))];
    const identities = new Map();
    if (names.length) {
      if (names.some(name => !name || /[(,，、]/.test(name))) {
        return {message: '成員識別資料不完整，請先核對名單。'};
      }
      const {data, error} = await sb.from('church_members').select('uid,name').in('name', names);
      if (error) throw error;
      for (const member of data || []) {
        const key = clean(member.name);
        const id = clean(member.uid).toUpperCase();
        if (!uid.test(id) || (identities.has(key) && identities.get(key) !== id)) {
          return {message: '名單有同名或編號不明的成員，請先確認會友編號。'};
        }
        identities.set(key, id);
      }
      if (names.some(name => !identities.has(name))) {
        const group = await sb.from('groups').select('group_type').eq('name', groupName).maybeSingle();
        if (group.error) throw group.error;
        if (group.data?.group_type !== '幸福小組') {
          return {message: '有成員查無會友編號，請先核對名單再送出。'};
        }
      }
    }
    const resolve = value => {
      const key = clean(value);
      return uid.test(key) ? key.toUpperCase() : identities.get(key) || key;
    };
    const attendees = [...new Set(present.map(resolve))];
    const missing = [...new Set(absent.map(resolve))];
    if (missing.some(key => attendees.includes(key))) return {message: '同一成員同時列為出席與缺席，請核對名單。'};
    return {attendees, absent: missing};
  }

  const GroupSupabaseService = {
    attendanceDate,
    // ── 1. 取得小組清單 (getGroups) ──────────────────────────────
    async getGroups(payload) {
      const sb = getSupabase();
      if (!sb) return null;

      const PUBLIC_GROUP_COLUMNS = 'uuid,name,status,group_type,associated_group,district_uuid,cluster_uuid,date';
      const { data, error } = await sb
        .from('groups')
        .select(PUBLIC_GROUP_COLUMNS)
        .order('name');

      if (error) throw error;

      const groups = (data || []).map(g => ({
        uuid: g.uuid,
        name: g.name,
        status: g.status || '顯示',
        type: g.group_type || '一般小組',
        groupType: g.group_type || '一般小組',
        associatedGroup: g.associated_group || '',
        districtUuid: g.district_uuid || '',
        clusterUuid: g.cluster_uuid || '',
        date: g.date || ''
      }));

      return { success: true, groups };
    },

    // ── 1.5. 建立新小組 (createGroup) ───────────────────────────
    async createGroup(payload) {
      const sb = getSupabase();
      if (!sb) {
        const gasFn = window.churchAPI_original || window.churchAPI;
        if (typeof gasFn === 'function') return await gasFn('createGroup', payload);
        return null;
      }

      const groupName = String(payload.groupName || '').trim();
      const groupCode = String(payload.groupCode || '').trim();
      const groupType = payload.groupType || '一般小組';
      const associatedGroup = payload.associatedGroup || '';

      if (!groupName || !groupCode) {
        return { success: false, message: '請填寫小組名稱與代碼' };
      }

      // 檢查是否重名
      const { data: exist } = await sb.from('groups').select('uuid,name').eq('name', groupName).maybeSingle();
      if (exist) {
        return { success: false, message: '此小組名稱已存在！' };
      }

      const uuid = (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : ('grp_' + Date.now());
      const newGroup = {
        uuid: uuid,
        name: groupName,
        code: groupCode,
        encrypted_code: encryptId(groupCode),
        group_type: groupType,
        associated_group: associatedGroup,
        status: '顯示',
        date: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      const { error } = await sb.from('groups').insert([newGroup]);
      if (error) {
        const gasFn = window.churchAPI_original || window.churchAPI;
        if (typeof gasFn === 'function') return await gasFn('createGroup', payload);
        throw error;
      }

      // 若為幸福小組且選擇繼承同工名單，自 church_members 撈出該組成員寫入 group_members
      if (groupType === '幸福小組' && associatedGroup) {
        try {
          const { data: assocMems } = await sb.from('church_members').select('*');
          if (assocMems && assocMems.length > 0) {
            const inherited = assocMems
              .filter(m => String(m.group_name || '').includes(associatedGroup))
              .map((m, idx) => ({
                group_name: groupName,
                uid: m.uid || '',
                name: m.name,
                role: '同工',
                nickname: (m.metadata && m.metadata.nickname) || '',
                sort_order: idx + 1,
                updated_at: new Date().toISOString()
              }));
            if (inherited.length > 0) {
              await sb.from('group_members').insert(inherited);
            }
          }
        } catch (e) {
          console.warn('[GroupSupabase] Inherit workers failed:', e);
        }
      }

      syncToGasBackup('createGroup', payload);

      return { success: true, message: '小組創建成功！', groupUuid: uuid };
    },

    // ── 2. 代碼反查小組 (findGroupByCode) ────────────────────────
    async findGroupByCode(payload) {
      const sb = getSupabase();
      if (!sb) return null;

      const rawCode = String(payload.groupCode || payload.code || '').trim();
      const code = decryptId(rawCode).trim().toUpperCase();
      if (!code) return { success: false, message: '請提供小組代碼' };

      if (code === ADMIN_CODE) {
        return { success: true, groupName: "ADMIN", isAdmin: true, encryptedCode: encryptId(ADMIN_CODE) };
      }

      if (!sb.functions || typeof sb.functions.invoke !== 'function') {
        return { success: false, message: '小組驗證服務不可用' };
      }

      const { data, error } = await sb.functions.invoke('lkc-group-write', {
        body: { action: 'findGroupByCode', groupCode: code }
      });

      if (error || !data || !data.success || !data.groupName) {
        return { success: false, message: (data && data.message) || '查無此小組代碼' };
      }

      return {
        success: true,
        groupName: data.groupName,
        encryptedCode: encryptId(code),
        groupType: data.groupType || '一般小組'
      };
    },

    // ── 3. 驗證小組代碼 (verifyGroup) ───────────────────────────
    async verifyGroup(payload) {
      const sb = getSupabase();
      if (!sb) return null;

      const groupName = String(payload.groupName || '').trim();
      const rawCode = String(payload.groupCode || payload.code || '').trim();
      const code = decryptId(rawCode).trim().toUpperCase();

      if (code === ADMIN_CODE) {
        return { success: true, message: '管理員授權', isAdmin: true, encryptedCode: encryptId(ADMIN_CODE) };
      }

      if (!groupName || !code) {
        return { success: false, message: '請提供小組名稱與代碼' };
      }
      if (!sb.functions || typeof sb.functions.invoke !== 'function') {
        return { success: false, message: '小組驗證服務不可用' };
      }

      const { data, error } = await sb.functions.invoke('lkc-group-write', {
        body: { action: 'verifyGroup', groupName, groupCode: code }
      });
      if (error || !data || !data.success) {
        return { success: false, message: (data && data.message) || '小組驗證失敗' };
      }

      return { success: true, message: '驗證成功', encryptedCode: encryptId(code) };
    },

    // ── 4. 後台管理清單 (getAdminGroupsList) ─────────────────────
    async getAdminGroupsList(payload) {
      const sb = getSupabase();
      if (!sb) return null;

      const rawCode = String(payload.authCode || payload.groupCode || '').trim();
      const code = decryptId(rawCode).trim().toUpperCase();
      const isAdmin = (code === ADMIN_CODE);

      let authorizedGroupName = '';
      if (!isAdmin) {
        const authRes = await this.findGroupByCode({ groupCode: code });
        if (!authRes || !authRes.success || !authRes.groupName) {
          return { success: false, message: '權限不足或輸入代碼錯誤' };
        }
        authorizedGroupName = authRes.groupName;
      }

      const publicCols = 'uuid,name,status,group_type,associated_group,district_uuid,cluster_uuid,date';
      let query = sb.from('groups').select(publicCols).order('name');
      if (!isAdmin) {
        query = query.eq('name', authorizedGroupName);
      }
      const { data, error } = await query;
      if (error) throw error;

      const groups = (data || []).map(g => ({
        uuid: g.uuid,
        name: g.name,
        status: g.status || '顯示',
        type: g.group_type || '一般小組',
        associatedGroup: g.associated_group || '',
        districtUuid: g.district_uuid || '',
        clusterUuid: g.cluster_uuid || '',
        date: g.date || ''
      }));

      if (!isAdmin && groups.length === 0) {
        return { success: false, message: '權限不足或輸入代碼錯誤' };
      }

      return {
        success: true,
        groups: groups,
        isAdmin: isAdmin,
        districts: [],
        clusters: []
      };
    },

    // ── 5. 更新小組資訊 (updateGroupInfo) ────────────────────────
    async updateGroupInfo(payload) {
      const sb = getSupabase();
      if (!sb) return null;

      const oldName = String(payload.oldName || payload.groupName || '').trim();
      const newName = String(payload.newName || '').trim();
      const newCode = String(payload.newCode || '').trim();
      const uuid = payload.uuid;
      const status = payload.status !== undefined ? payload.status : payload.newStatus;
      const type = payload.type !== undefined ? payload.type : payload.groupType;
      const associatedGroup = payload.associatedGroup !== undefined ? payload.associatedGroup : payload.newAssociatedGroup;
      const isRename = Boolean(newName && oldName && newName !== oldName);
      const hasHierarchyUpdate = payload.hierarchyChanged === true;

      // 若有改名或改專屬代碼，交由權威 GAS 處理試算表更名與代碼更新
      if (isRename || newCode) {
        return null;
      }

      const updates = { updated_at: new Date().toISOString() };
      if (status !== undefined && status !== '') updates.status = status;
      if (type !== undefined && type !== '') updates.group_type = type;
      if (associatedGroup !== undefined) updates.associated_group = associatedGroup;

      if (Object.keys(updates).length <= 1) {
        return null;
      }

      let query = sb.from('groups').update(updates);
      if (uuid) {
        query = query.eq('uuid', uuid);
      } else if (oldName) {
        query = query.eq('name', oldName);
      } else {
        return { success: false, message: '缺少小組識別資訊，無法更新' };
      }

      const { error } = await query;
      if (error) {
        return { success: false, message: error.message || '更新小組狀態失敗' };
      }

      if (hasHierarchyUpdate) {
        // 有變更牧區／小組群時，同步等待 GAS 寫入以確保隨後重抓目錄為最新
        const gasFn = window.churchAPI_original || window.churchAPI;
        if (typeof gasFn === 'function') {
          await gasFn('updateGroupInfo', payload).catch(e => {
            console.warn('[GroupSupabase] updateGroupInfo hierarchy sync warning:', e.message);
          });
        }
      } else {
        syncToGasBackup('updateGroupInfo', payload);
      }

      return { success: true, message: '小組資訊已成功更新' };
    },

    // ── 6. 檢查小組狀態與名單 (checkGroupStatus) ──────────────────
    async checkGroupStatus(payload) {
      const sb = getSupabase();
      if (!sb) return null;

      const groupName = String(payload.groupName || '').trim();

      const [groupRes, membersRes] = await Promise.all([
        sb.from('groups').select('uuid,name,status,group_type,associated_group,district_uuid,cluster_uuid,date').eq('name', groupName).maybeSingle(),
        sb.from('group_members').select('*').eq('group_name', groupName).order('sort_order', { ascending: true })
      ]);

      if (groupRes.error) throw groupRes.error;
      if (membersRes.error) throw membersRes.error;
      const group = groupRes.data || {};
      const members = (membersRes.data || []).map(m => ({
        name: m.name,
        uid: m.uid || '',
        role: m.role || '小羊',
        nickname: m.nickname || '',
        sortOrder: m.sort_order || 0
      }));

      const isHappy = (group.group_type === '幸福小組');
      const isInitialized = members.length > 0 || Boolean(group.name);

      return {
        success: true,
        isInitialized: isInitialized,
        status: group.status || '顯示',
        type: group.group_type || (isHappy ? '幸福小組' : '一般小組'),
        associatedGroup: group.associated_group || '',
        members: members
      };
    },

    // ── 7. 取得統計報表 (getStats / getAllGroupsStats / getAllGroupMembers) ─
    async getStats(payload = {}) {
      const sb = getSupabase();
      if (!sb) {
        const gasFn = window.churchAPI_original || window.churchAPI;
        if (typeof gasFn === 'function') return await gasFn('getStats', payload);
        return null;
      }

      const groupName = String(payload.groupName || '').trim();
      const isRawMode = (payload.startDate === 'RAW_MODE');
      const isAll = (!groupName || groupName === 'ALL' || groupName === '小組清單');

      let query = sb.from('group_attendance_records').select('*').order('date', { ascending: false });
      if (!isAll) {
        query = query.eq('group_name', groupName);
      }

      const { data: records } = await query;

      // 建立會友 UID -> 姓名反查表（5分鐘快取加速）
      const now = Date.now();
      if (!isRawMode) {
        const source = window.AttendanceSupabaseService;
        if (!source || typeof source.getCurrentMemberProjection !== 'function') throw new Error('目前小組名單服務不可用');
        const churchMems = await source.getCurrentMemberProjection();
        const dir = {};
        churchMems.forEach(m => { if (m.uid) dir[m.uid.toUpperCase()] = m.name; });
        _cachedNameDirectory = dir;
        _cachedMembersList = churchMems;
        _cachedNameDirectoryTime = now;
      } else if (!_cachedNameDirectory || !_cachedMembersList || (now - _cachedNameDirectoryTime > 300000)) {
        const { data: churchMems, error: memberError } = await sb.from('church_members').select('uid, name');
        if (memberError) throw memberError;
        const dir = {};
        (churchMems || []).forEach(m => {
          if (m.uid) dir[m.uid.toUpperCase()] = m.name;
        });
        _cachedNameDirectory = dir;
        _cachedMembersList = churchMems || [];
        _cachedNameDirectoryTime = now;
      }
      const nameDirectory = _cachedNameDirectory;
      const mems = _cachedMembersList;

      if (isRawMode) {
        return {
          success: true,
          groupName: groupName,
          isSingleDay: false,
          data: (records || []).map(r => {
            const uids = r.present_uids || r.present_members || [];
            return [
              attendanceDate(r.date).replace(/-/g, '/'),
              Array.isArray(uids) ? uids.join(', ') : String(uids || ''),
              Array.isArray(r.absent_uids) ? r.absent_uids.join(', ') : String(r.absent_uids || ''),
              Array.isArray(r.new_friends) ? r.new_friends.join(', ') : String(r.new_friends || '')
            ];
          }),
          nameDirectory: nameDirectory
        };
      }

      // 組員出席率分析模式
      const sDate = payload.startDate ? new Date(payload.startDate) : null;
      const eDate = payload.endDate ? new Date(payload.endDate) : null;
      const isSingleDay = (payload.startDate === payload.endDate && payload.startDate !== '' && payload.startDate !== undefined);

      const groupMembers = (mems || []).filter(m => {
        if (isAll) return Boolean(m.group_name);
        return String(m.group_name || '').split(/[、,，]/).map(s => s.trim()).includes(groupName);
      });

      const filteredRecords = (records || []).filter(r => {
        if (!r.date) return false;
        const t = new Date(r.date).getTime();
        if (sDate && t < sDate.getTime()) return false;
        if (eDate && t > eDate.getTime()) return false;
        return true;
      });

      const totalCellSessions = filteredRecords.length;
      const canonicalMode = isSingleDay ? 'single' : 'range';
      const canonicalConfig = await getCanonicalAttendanceConfig();
      const [worshipStats, schoolStats] = await Promise.all([
        callCanonicalAttendanceStats('禮拜', canonicalMode, payload.startDate, payload.endDate, canonicalConfig),
        callCanonicalAttendanceStats('主日學', canonicalMode, payload.startDate, payload.endDate, canonicalConfig)
      ]);
      const worshipDetails = indexCanonicalAttendanceDetails(worshipStats);
      const schoolDetails = indexCanonicalAttendanceDetails(schoolStats);
      const worshipSessions = Number(worshipStats && worshipStats.validDays) || 0;
      const schoolSessions = Number(schoolStats && schoolStats.validDays) || 0;

      const data = groupMembers.map(m => {
        const uid = m.uid;
        const cellCount = filteredRecords.filter(r => {
          const uList = r.present_uids || r.present_members || [];
          return uList.includes(uid) || uList.includes(m.name);
        }).length;
        const sundayCount = getCanonicalAttendanceCount(worshipDetails, uid);
        const schoolCount = getCanonicalAttendanceCount(schoolDetails, uid);

        if (isSingleDay) {
          return {
            name: m.name,
            uid: m.uid,
            group: m.group_name || groupName,
            cell: cellCount > 0,
            sunday: sundayCount > 0,
            school: schoolCount > 0
          };
        }

        return {
          name: m.name,
          uid: m.uid,
          group: m.group_name || groupName,
          cellRate: totalCellSessions > 0 ? ((cellCount / totalCellSessions) * 100).toFixed(1) : 0,
          cellStr: `${cellCount}/${totalCellSessions}`,
          sundayRate: worshipSessions > 0 ? ((sundayCount / worshipSessions) * 100).toFixed(1) : 0,
          sundayStr: `${sundayCount}/${worshipSessions}`,
          schoolRate: schoolSessions > 0 ? ((schoolCount / schoolSessions) * 100).toFixed(1) : 0,
          schoolStr: `${schoolCount}/${schoolSessions}`
        };
      });

      if (!isSingleDay) {
        data.sort((a, b) => parseFloat(b.cellRate) - parseFloat(a.cellRate));
      }

      return {
        success: true,
        groupName: groupName,
        isSingleDay: isSingleDay,
        data: data
      };
    },

    async getAllGroupsStats(payload = {}) {
      return this.getStats({ ...payload, groupName: 'ALL' });
    },

    async getAllGroupMembers(payload = {}) {
      const sb = getSupabase();
      if (!sb) return null;
      const source = window.AttendanceSupabaseService;
      if (!source || typeof source.getCurrentMemberProjection !== 'function') {
        throw new Error('目前小組名單服務不可用');
      }
      const mems = await source.getCurrentMemberProjection();

      const filtered = (mems || []).filter(m => Boolean(m.group_name));

      return {
        success: true,
        data: filtered.map(m => ({
          name: m.name,
          gender: m.gender || '',
          uid: m.uid || '',
          group: m.group_name || '',
          role: m.role || '小羊'
        }))
      };
    },

    // ── 8. 儲存小組點名 (submitAttendance) ───────────────────────
    async submitAttendance(payload, options = {}) {
      const sb = getSupabase();
      if (!sb) return null;

      const groupName = String(payload.groupName || '').trim();
      const dateStr = attendanceDate(payload.date);
      let newFriends = [];
      if (Array.isArray(payload.newFriends)) {
        newFriends = payload.newFriends;
      } else if (typeof payload.newFriends === 'string') {
        newFriends = payload.newFriends.split(/[^\u4e00-\u9fa5a-zA-Z0-9\s]+/).map(s => s.trim()).filter(Boolean);
      }
      const offering = Number(payload.offering || 0);
      const notes = String(payload.notes || '').trim();

      if (!groupName || !dateStr) {
        return { success: false, message: '請確認小組名稱與點名日期是否有效。' };
      }

      const present = payload.present ?? payload.attendees ?? [];
      if (!Array.isArray(present) || !Array.isArray(payload.absent ?? [])) {
        return {success:false, message:'出缺席名單格式錯誤。'};
      }
      const roster = await attendanceRoster(sb, groupName, present, payload.absent ?? []);
      if (roster.message) return {success:false, message:roster.message};
      const {attendees, absent} = roster;
      const backup = {groupName, present: attendees, absent, newFriends: newFriends.join(', ')};
      const record = {
        group_name: groupName,
        date: dateStr,
        present_uids: attendees,
        absent_uids: absent,
        new_friends: newFriends,
        new_friends_raw: Array.isArray(newFriends) ? newFriends.join(', ') : String(newFriends || ''),
        offering: offering,
        notes: notes,
        updated_at: new Date().toISOString()
      };

      if (options.editing) {
        const { error } = await sb.from('group_attendance_records').upsert(record, {
          onConflict: 'group_name,date'
        });
        if (error) throw error;
        syncToGasBackup('updateAttendanceRecord', {
          ...backup, originalDate: dateStr, newDate: dateStr
        });
      } else {
        // The database unique constraint decides the winner, including concurrent submissions.
        const { data, error } = await sb.from('group_attendance_records').upsert(record, {
          onConflict: 'group_name,date', ignoreDuplicates: true
        }).select('id').maybeSingle();
        if (error) throw error;
        if (!data) return { success: false, message: '此小組當天已有點名紀錄，請使用「修改紀錄」。' };
        syncToGasBackup('submitAttendance', {...backup, date: dateStr});
      }

      return { success: true, message: '小組點名已成功送出！' };
    },

    // ── 9. 更新點名紀錄 (updateAttendanceRecord) ─────────────────
    async updateAttendanceRecord(payload) {
      const sb = getSupabase();
      if (!sb) return null;

      const groupName = String(payload.groupName || '').trim();
      const originalDate = attendanceDate(payload.originalDate);
      const newDate = attendanceDate(payload.newDate ?? payload.date ?? originalDate);
      if (!originalDate || !newDate) return {success:false, message:'點名日期無效，請重新選擇。'};

      if (originalDate && newDate && originalDate !== newDate) {
        return { success: false, message: '暫時無法修改點名日期，請保留原日期以免遺失紀錄。' };
      }

      return this.submitAttendance({ ...payload, date: newDate }, { editing: true });
    },

    // ── 10. 刪除點名紀錄 (deleteAttendanceRecord) ────────────────
    async deleteAttendanceRecord(payload) {
      const sb = getSupabase();
      if (!sb) return null;

      const groupName = String(payload.groupName || '').trim();
      const dateStr = String(payload.originalDate || payload.date || '').slice(0, 10);

      if (!groupName || !dateStr) {
        return { success: false, message: '小組名稱與日期不可為空' };
      }

      const { error } = await sb
        .from('group_attendance_records')
        .delete()
        .eq('group_name', groupName)
        .eq('date', dateStr);

      if (error) throw error;

      syncToGasBackup('deleteAttendanceRecord', payload);

      return { success: true, message: '點名紀錄已成功刪除' };
    },

    // ── 11. 更新組員名冊 (updateMemberList) ──────────────────────
    async updateMemberList(payload) {
      const sb = getSupabase();
      if (!sb) return null;

      const groupName = String(payload.groupName || '').trim();
      const members = Array.isArray(payload.members) ? payload.members : [];
      const groupCode = decryptId(String(payload.groupCode || '').trim());

      if (!groupName) return { success: false, message: '小組名稱不可為空' };
      if (!groupCode) return { success: false, message: '請重新登入小組後再儲存名單' };
      if (!sb.functions || typeof sb.functions.invoke !== 'function') throw new Error('小組寫入服務不可用');
      const { data, error } = await sb.functions.invoke('lkc-group-write', {body:{
        action:'replaceMembers', groupName, groupCode, members,
        allowEmpty:payload.allowEmpty === true
      }});
      if (error) throw new Error(error.message || '小組名單儲存失敗');
      if (!data || !data.success) return { success:false, message:(data && data.message) || '小組名單儲存失敗' };
      // 背景同步備份至 GAS（不含小組密碼，僅寫入名單內容）
      syncToGasBackup('updateMemberList', { groupName, members });
      return { success: true, message: '名冊已成功更新！' };
    },

    // ── 12. 初始化新小組 (initGroup) ──────────────────────────────
    async initGroup(payload) {
      const sb = getSupabase();
      if (!sb) return null;

      const groupName = String(payload.groupName || '').trim();
      const type = payload.type || payload.groupType || '一般小組';
      const associatedGroup = payload.associatedGroup || '';
      const members = Array.isArray(payload.members) ? payload.members : [];

      // 檢查小組是否存在，不存在則建立
      const { data: existingGroup } = await sb.from('groups').select('uuid,name').eq('name', groupName).maybeSingle();
      if (!existingGroup) {
        await sb.from('groups').insert([{
          name: groupName,
          code: ('LK' + Math.floor(10 + Math.random() * 90)),
          group_type: type,
          associated_group: associatedGroup,
          status: '顯示',
          updated_at: new Date().toISOString()
        }]);
      }

      // 若有傳入初始成員名單，透過授權原子交易寫入 group_members
      if (members.length > 0) {
        const rosterRes = await this.updateMemberList({
          groupName,
          groupCode: payload.groupCode,
          members,
          allowEmpty: false
        });
        if (!rosterRes || !rosterRes.success) return rosterRes || { success: false, message: '小組名單初始化失敗' };
      } else {
        syncToGasBackup('initGroup', { groupName, members: [] });
      }

      return { success: true, message: '小組與名冊已成功初始化！' };
    },

    // ── 13. 會友名冊建議 (getMemberSuggestions) ──────────────────
    async getMemberSuggestions(payload = {}) {
      const sb = getSupabase();
      if (!sb) return null;
      const source = window.AttendanceSupabaseService;
      if (!source || typeof source.getCurrentMemberProjection !== 'function') {
        throw new Error('目前小組名單服務不可用');
      }
      const data = await source.getCurrentMemberProjection();

      const list = (data || []).map(m => ({
        uid: m.uid,
        name: m.name,
        phone: m.phone,
        groupName: m.group_name,
        role: m.role || '小羊'
      }));

      return {
        success: true,
        data: list,
        members: list
      };
    },

    // ── 14. 每週統計週報 (getWeeklyReport) ────────────────────────
    async getWeeklyReport(payload = {}) {
      const sb = getSupabase();
      if (!sb) {
        const gasFn = window.churchAPI_original || window.churchAPI;
        if (typeof gasFn === 'function') return await gasFn('getWeeklyReport', payload);
        return null;
      }

      // 計算本週區間 (週一至週日)
      const now = new Date();
      const day = now.getDay();
      const diffToMon = now.getDate() - (day === 0 ? 6 : day - 1);
      const mon = new Date(now.setDate(diffToMon));
      const sun = new Date(mon);
      sun.setDate(mon.getDate() + 6);
      const monStr = mon.toISOString().slice(0, 10);
      const sunStr = sun.toISOString().slice(0, 10);
      const dateRangeStr = `${monStr} ~ ${sunStr}`;

      const [groupsRes, recordsRes] = await Promise.all([
        sb.from('groups').select('uuid,name,status,group_type,associated_group,district_uuid,cluster_uuid,date').eq('status', '顯示').order('name'),
        sb.from('group_attendance_records').select('*').gte('date', monStr).lte('date', sunStr)
      ]);

      const groups = groupsRes.data || [];
      const records = recordsRes.data || [];

      // 若 Supabase 本週尚無紀錄，回退至 GAS 讀取
      if (records.length === 0) {
        const gasFn = window.churchAPI_original || window.churchAPI;
        if (typeof gasFn === 'function') {
          try {
            const gasRes = await gasFn('getWeeklyReport', payload);
            if (gasRes && gasRes.success) return gasRes;
          } catch (e) {}
        }
      }

      const recordMap = {};
      records.forEach(r => { recordMap[r.group_name] = r; });

      const reportData = [];
      groups.forEach(g => {
        const r = recordMap[g.name];
        if (r) {
          const list = r.present_uids || r.present_members || [];
          const presentCount = Array.isArray(list) ? list.length : 0;
          const newFriendsCount = Array.isArray(r.new_friends) ? r.new_friends.length : 0;
          reportData.push({
            groupName: g.name,
            groupType: g.group_type || '一般小組',
            total: presentCount + newFriendsCount,
            attendees: presentCount,
            newFriends: newFriendsCount,
            offering: Number(r.offering || 0)
          });
        }
      });

      return {
        success: true,
        data: reportData,
        report: reportData,
        dateRange: dateRangeStr
      };
    }
  };

  // 🎯 自動劫持 / 增強 window.churchAPI
  function setupGroupRouter() {
    if (typeof window.churchAPI === 'function' && !window.churchAPI_original) {
      window.churchAPI_original = window.churchAPI;
      window.churchAPI = async function(action, data = {}) {
        const canonicalAction = ['checkGroupStatus', 'getAllGroupMembers', 'getMemberSuggestions', 'submitAttendance', 'updateAttendanceRecord', 'updateMemberList', 'initGroup', 'verifyGroup', 'findGroupByCode', 'getAdminGroupsList'].includes(action);
        if (GroupSupabaseService[action] && typeof GroupSupabaseService[action] === 'function') {
          try {
            const res = await GroupSupabaseService[action](data);
            if (res !== null) return res;
          } catch (err) {
            if (canonicalAction) throw err;
            console.warn(`[GroupSupabase] Action ${action} local handling error, falling back to GAS:`, err);
          }
        }
        if (canonicalAction) throw new Error('Supabase 小組服務目前無法使用');
        return await window.churchAPI_original(action, data);
      };
    }
  }

  window.GroupSupabaseService = GroupSupabaseService;
  setupGroupRouter();
  window.addEventListener('DOMContentLoaded', setupGroupRouter);
})();
