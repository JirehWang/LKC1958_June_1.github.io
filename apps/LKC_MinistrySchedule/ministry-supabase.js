// ⚡ apps/LKC_MinistrySchedule/ministry-supabase.js
// 事工排班管理系統 Supabase 本地熱響應服務模組 (<50ms)
// 包含排班分頁配置、動態欄位定義、季度排班二維矩陣讀寫、同工名單快搜與佈告欄總表

(function() {
  function getSupabase() {
    if (window._supabase) return window._supabase;
    const config = window._SUPABASE_CONFIG || window.SUPABASE_CONFIG;
    const create = (window.supabase && window.supabase.createClient) || (typeof supabase !== 'undefined' && supabase.createClient);
    if (config && create) {
      const options = typeof window.__LKC_OBSERVABILITY_SUPABASE_OPTIONS__ === 'function'
        ? window.__LKC_OBSERVABILITY_SUPABASE_OPTIONS__({ system: 'LKC_MinistrySchedule' })
        : undefined;
      window._supabase = create(config.url, config.anonKey, options);
      return window._supabase;
    }
    return null;
  }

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

  let _cachedPages = null;
  let _cachedPagesTime = 0;
  let _cachedFields = null;
  let _cachedFieldsTime = 0;

  async function getSermonEventData(sb) {
    try {
      const { data: types } = await sb.from('calendar_types').select('*');
      const typeById = {};
      (types || []).forEach(t => { typeById[t.type_id] = t; });

      const sermonRoot = (types || []).find(t => !t.parent_type_id && (t.name === '講道資訊' || t.name.includes('講道')));
      const sermonSubIds = new Set(
        (types || []).filter(t => t.parent_type_id === sermonRoot?.type_id || t.type_id === sermonRoot?.type_id).map(t => t.type_id)
      );

      const [eventsRes, fieldsRes, valuesRes] = await Promise.all([
        sb.from('calendar_events').select('*').in('type_id', Array.from(sermonSubIds)).order('date', { ascending: true }),
        sb.from('calendar_fields').select('*'),
        sb.from('calendar_event_values').select('*')
      ]);

      const fieldById = {};
      (fieldsRes.data || []).forEach(f => { fieldById[f.field_id] = f.name; });

      const valuesByEvent = {};
      (valuesRes.data || []).forEach(v => {
        if (!valuesByEvent[v.event_id]) valuesByEvent[v.event_id] = {};
        const fName = fieldById[v.field_id];
        if (fName) valuesByEvent[v.event_id][fName] = v.value;
      });

      return (eventsRes.data || []).map(e => {
        const typeName = (typeById[e.type_id] && typeById[e.type_id].name) || '';
        const vals = valuesByEvent[e.event_id] || {};
        const fieldVals = e.field_values || {};

        const sTitle = vals['講題'] || vals['題目'] || vals['主題'] || fieldVals['3ac284d2-34d0-4a9f-862c-d57cb9cea0fe'] || e.title || '';
        const sSpeaker = vals['講員'] || fieldVals['642f029e-8af1-4eae-80e2-4480c14bd858'] || '';
        const sScripture = vals['經文'] || fieldVals['e088899b-4779-477d-8072-4b5339f9c7f0'] || fieldVals['2d4ca2b1-ee8a-4fef-99f9-768127760fc9'] || '';

        return {
          date: String(e.date).slice(0, 10),
          name: e.title || typeName,
          category: typeName,
          sermons: [{
            type: typeName,
            title: sTitle,
            speaker: sSpeaker,
            scripture: sScripture
          }]
        };
      });
    } catch (err) {
      console.warn('[MinistrySupabase] Failed to fetch sermon events:', err);
      return [];
    }
  }

  const MinistrySupabaseService = {
    // ── 1. 取得排班分頁與二維矩陣配置 (getPageConfig) ──────────────
    async getPageConfig(payload) {
      const sb = getSupabase();
      if (!sb) return null;

      const rawId = String(payload.id || payload.groupCode || '').trim();
      const pageId = decryptId(rawId).trim();
      const rawName = String(payload.groupName || payload.name || '').trim();
      const pageName = decryptId(rawName).trim();
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(pageId);

      const publicPageCols = 'uuid,page_name,template_type,status,schedule_target,created_at,updated_at';
      let pageQuery = sb.from('ministry_pages').select(publicPageCols);
      const pageFilters = [];
      if (isUuid) pageFilters.push(`uuid.eq.${pageId}`);
      if (pageName) pageFilters.push(`page_name.eq.${pageName}`);
      if (pageId && pageId !== pageName && !isUuid) pageFilters.push(`page_name.eq.${pageId}`);
      if (pageFilters.length === 0) return null;
      if (pageFilters.length === 1 && !isUuid && pageName) {
        pageQuery = pageQuery.eq('page_name', pageName);
      } else {
        pageQuery = pageQuery.or(pageFilters.join(','));
      }

      const { data: pageList, error: pageErr } = await pageQuery;
      if (pageErr) throw pageErr;

      let page = (pageList && pageList.length > 0) ? pageList[0] : null;

      // 若未找到但有指定 pageName 或 uuid，檢查 groups 表（不讀取私密代碼欄位）
      if (!page && (pageName || isUuid)) {
        const groupFilters = [];
        if (pageName) groupFilters.push(`name.eq.${pageName}`);
        if (isUuid) groupFilters.push(`uuid.eq.${pageId}`);
        const { data: group } = await sb.from('groups')
          .select('uuid,name,status,group_type,associated_group')
          .or(groupFilters.join(','))
          .maybeSingle();

        if (group) {
          page = {
            uuid: group.uuid,
            page_name: group.name,
            page_id: group.uuid,
            template_type: group.group_type === '事工' ? 'ministry' : 'gathering',
            status: group.status || '顯示',
            schedule_target: '',
            custom_members: []
          };
          await sb.from('ministry_pages').upsert(page, { onConflict: 'page_name' });
        }
      }

      // 若仍找不到（例如舊書籤只帶不透明代碼如 ?id=MS02），交回權威 GAS
      // ministry_getPageConfig（支援代碼比對與 ScriptLock 冪等 ensure），
      // 絕不可直接用代碼字串建立幽靈分頁！
      if (!page) {
        return null;
      }
      const effectivePageName = page.page_name;

      // 僅聚會型模板需要講道行事曆連動；事工型模板跳過講道日期查詢。
      const isMinistryPage = page.template_type === 'ministry' || page.template_type === '事工型模板';

      // 平行查詢欄位、排班矩陣、組員名冊與（必要時的）講道行事曆
      const [fieldsRes, schedulesRes, membersRes, sermonEvents] = await Promise.all([
        sb.from('ministry_fields').select('*').eq('page_name', effectivePageName).order('sort_order', { ascending: true }),
        sb.from('ministry_schedules').select('*').eq('page_name', effectivePageName).order('date', { ascending: true }),
        sb.from('group_members').select('*').eq('group_name', effectivePageName).order('sort_order', { ascending: true }),
        isMinistryPage ? Promise.resolve([]) : getSermonEventData(sb)
      ]);

      const fields = (fieldsRes.data || []).map(f => ({
        name: f.field_name,
        key: f.field_key || f.field_name,
        enabled: f.enabled !== false,
        custom: f.is_custom === true,
        useMemberList: f.use_member_list !== false
      }));

      // 建構 2D Matrix (matrix[0] 為標題列，matrix[1..N] 為各日期資料列)
      let headerNames = fields.map(f => f.name);
      if (headerNames.length === 0) {
        headerNames = ['破冰', '敬拜', '話語分享', '主題', '經文', '地點', '套用講道'];
      }
      if (!headerNames.includes('套用講道')) {
        headerNames.push('套用講道');
      }

      const fullHeaders = ['日期', ...headerNames];
      const matrix = [fullHeaders];

      (schedulesRes.data || []).forEach(s => {
        const dateStr = String(s.date).slice(0, 10);
        const assignments = s.assignments || {};

        const row = [dateStr];
        for (let i = 1; i < fullHeaders.length; i++) {
          const h = fullHeaders[i];
          row.push(assignments[h] || '');
        }
        matrix.push(row);
      });

      const groupMembers = membersRes.data || [];
      const members = [];
      const coreWorkers = [];
      const generalWorkers = [];
      const companionWorkers = [];
      const coreOnlyList = [];

      groupMembers.forEach(m => {
        const name = String(m.name || '').trim();
        const role = String(m.role || '').trim();
        if (!name || role === '小羊') return;

        if (role === '陪伴同工') {
          if (!companionWorkers.includes(name)) companionWorkers.push(name);
          if (!coreOnlyList.includes(name)) coreOnlyList.push(name);
          return;
        }

        if (!members.includes(name)) members.push(name);
        if (role === '核心同工' || role === '福長') {
          if (!coreWorkers.includes(name)) coreWorkers.push(name);
          if (!coreOnlyList.includes(name)) coreOnlyList.push(name);
        } else if (role === '一般同工') {
          if (!generalWorkers.includes(name)) generalWorkers.push(name);
        }
      });

      let autoRoleRules = '【系統自動判斷之名單權限】：\n';
      if (coreWorkers.length > 0) {
        autoRoleRules += `- 核心同工 (${coreWorkers.join(', ')})：可排「破冰、敬拜、話語分享」。\n`;
      }
      if (generalWorkers.length > 0) {
        autoRoleRules += `- 一般同工 (${generalWorkers.join(', ')})：僅可排「破冰、敬拜」。\n`;
      }
      if (companionWorkers.length > 0) {
        autoRoleRules += `- 陪伴同工 (${companionWorkers.join(', ')})：具核心同工權限，不列入自動排班。\n`;
      }
      autoRoleRules += '- 小羊：不可列入排班。\n';

      let templateName = page.template_type || '聚會型模板';
      if (templateName === 'gathering' || templateName === '小組聚會表模板' || templateName === '團契聚會表模板') {
        templateName = '聚會型模板';
      } else if (templateName === 'ministry') {
        templateName = '事工型模板';
      }

      return {
        status: 'success',
        data: {
          id: page.uuid,
          groupName: effectivePageName,
          pageName: effectivePageName,
          template: templateName,
          templateType: templateName,
          status: page.status || '顯示',
          prompt: page.prompt || '',
          groupPrompt: page.prompt || '',
          autoRoleRules: autoRoleRules,
          scheduleTarget: page.schedule_target || 'members',
          customMembers: page.custom_members || [],
          pageFieldConfig: {
            fields: fields.length > 0 ? fields : undefined,
            fieldTemplateType: templateName.includes('事工') ? '事工型模板' : '聚會型模板',
            requiredFields: ['日期']
          },
          matrix: matrix,
          eventData: sermonEvents || [],
          events: sermonEvents || [],
          sermonSettings: {
            useSermon: true,
            sermonType: "華語/聯合"
          },
          members: members,
          coreMembers: coreOnlyList,
          generalMembers: members
        }
      };
    },

    // ── 2. 取得所有分頁清單 (getGroups) ──────────────────────────
    async getGroups(payload) {
      const sb = getSupabase();
      if (!sb) return null;

      const { data, error } = await sb.from('ministry_pages').select('uuid,page_name,template_type,status,schedule_target').order('page_name');
      if (error) throw error;

      const groups = (data || []).map(p => ({
        uuid: p.uuid,
        name: p.page_name,
        id: p.uuid,
        template: p.template_type === 'ministry' ? '事工型模板' : (p.template_type || '聚會型模板'),
        templateType: p.template_type === 'ministry' ? '事工型模板' : '聚會型模板',
        status: p.status || '顯示',
        scheduleTarget: p.schedule_target || ''
      }));

      return { status: 'success', data: groups, groups: groups };
    },

    // ── 2.5. 後端驗證最高權限並讀取分頁代碼 (getPageCodes) ───────
    async getPageCodes(payload) {
      const sb = getSupabase();
      if (!sb || !sb.functions || typeof sb.functions.invoke !== 'function') {
        return { success: false, message: '驗證服務不可用' };
      }
      const masterCode = String((payload && payload.masterCode) || '').trim();
      if (!masterCode) return { success: false, message: '請輸入最高權限代碼' };
      const { data, error } = await sb.functions.invoke('lkc-ministry-auth', {
        body: { action: 'getPageCodes', masterCode }
      });
      if (error || !data || !data.success) {
        return { success: false, message: (data && data.message) || '最高權限代碼錯誤' };
      }
      return data;
    },

    // ── 2.6. 後端驗證分頁解鎖代碼 (verifyUnlockCode) ─────────────
    async verifyUnlockCode(payload) {
      const sb = getSupabase();
      if (!sb || !sb.functions || typeof sb.functions.invoke !== 'function') {
        return { success: false, message: '驗證服務不可用' };
      }
      const identifier = String((payload && payload.identifier) || '').trim();
      const code = String((payload && payload.code) || '').trim();
      if (!code) return { success: false, message: '請輸入專屬代碼' };
      const { data, error } = await sb.functions.invoke('lkc-ministry-auth', {
        body: { action: 'verifyUnlockCode', identifier, code }
      });
      if (error || !data || !data.success) {
        return { success: false, message: (data && data.message) || '代碼錯誤' };
      }
      return data;
    },

    // ── 2.7. 授權讀取自訂同工／小組名單 (getCustomMembers) ────────
    async getCustomMembers(payload) {
      const sb = getSupabase();
      if (!sb || !sb.functions || typeof sb.functions.invoke !== 'function') {
        return { success: false, message: '驗證服務不可用' };
      }
      const identifier = decryptId(String((payload && (payload.identifier || payload.groupName || payload.id)) || '')).trim();
      const code = String((payload && payload.code) || '').trim();
      if (!identifier || !code) return { success: false, message: '請提供分頁與代碼' };
      const { data, error } = await sb.functions.invoke('lkc-ministry-auth', {
        body: { action: 'getCustomMembers', identifier, code }
      });
      if (error || !data || !data.success) {
        return { success: false, message: (data && data.message) || '代碼錯誤或讀取失敗' };
      }
      return data;
    },

    // ── 2.8. 授權儲存自訂同工／小組名單 (saveGroupMembers) ────────
    async saveGroupMembers(payload) {
      const sb = getSupabase();
      if (!sb || !sb.functions || typeof sb.functions.invoke !== 'function') {
        return null;
      }
      const identifier = String((payload && (payload.groupName || payload.pageName || decryptId(payload.id || ''))) || '').trim();
      const code = String((payload && payload.code) || '').trim();
      const members = Array.isArray(payload && payload.members) ? payload.members : null;
      if (!identifier || !code || !members) {
        throw new Error('請先驗證此分頁代碼後再儲存名單');
      }
      const { data, error } = await sb.functions.invoke('lkc-ministry-auth', {
        body: { action: 'saveCustomMembers', identifier, code, members }
      });
      if (error || !data || !data.success) {
        throw new Error((data && data.message) || '名單儲存失敗（請確認代碼是否正確）');
      }
      // 背景非同步雙寫同步至 Google Sheets（若已設定）
      setTimeout(() => {
        try {
          if (typeof window.churchAPI_original === 'function') {
            window.churchAPI_original('ministry_saveGroupMembers', {
              id: payload.id,
              members: data.customMembers || members
            }).catch(e => console.warn('[Ministry Backup] GAS sync:', e.message));
          }
        } catch (e) {}
      }, 10);
      return { status: 'success', data: { message: '名單儲存成功', customMembers: data.customMembers || members } };
    },

    // ── 3. 取得模板清單 (getTemplates) ───────────────────────────
    async getTemplates(payload) {
      const templates = ['聚會型模板', '事工型模板'];
      return { status: 'success', data: templates, templates: templates };
    },

    // ── 4. 取得牧區與群組 (getDistrictsAndClusters) ──────────────
    async getDistrictsAndClusters(payload) {
      return {
        status: 'success',
        data: { districts: [], clusters: [] }
      };
    },

    // ── 5. 儲存排班二維表格資料 (saveSheetData) ───────────────────
    async saveSheetData(payload) {
      const sb = getSupabase();
      if (!sb) return null;

      const groupName = String(payload.groupName || payload.pageName || '').trim();
      const matrix = Array.isArray(payload.matrix) ? payload.matrix : [];

      if (groupName && Array.isArray(payload.matrix)) {
        const headers = matrix[0] || [];
        const dateIdx = 0;

        const normalizeIsoDate = (val) => {
          const m = String(val || '').trim().match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
          if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
          return String(val || '').slice(0, 10).replace(/\//g, '-');
        };
        const countFilled = (assignments) => Object.values(assignments || {})
          .filter(v => String(v === null || v === undefined ? '' : v).trim() !== '').length;

        const scheduleRows = [];
        for (let i = 1; i < matrix.length; i++) {
          const row = matrix[i];
          const rawDate = row[dateIdx];
          if (!rawDate) continue;
          const dateStr = normalizeIsoDate(rawDate);

          const assignments = {};
          for (let col = 1; col < headers.length; col++) {
            const h = headers[col];
            if (h) {
              assignments[h] = row[col] || '';
            }
          }

          scheduleRows.push({
            page_name: groupName,
            date: dateStr,
            assignments: assignments,
            updated_at: new Date().toISOString()
          });
        }
        const rowByDate = new Map();
        scheduleRows.forEach(r => {
          const prev = rowByDate.get(r.date);
          if (!prev || countFilled(r.assignments) >= countFilled(prev.assignments)) {
            rowByDate.set(r.date, r);
          }
        });
        const dedupedRows = Array.from(rowByDate.values());

        const { data: existingRows, error: fetchErr } = await sb
          .from('ministry_schedules')
          .select('date')
          .eq('page_name', groupName);
        if (!fetchErr && Array.isArray(existingRows)) {
          const datesToDelete = existingRows
            .map(r => r.date)
            .filter(d => d && !rowByDate.has(d));
          if (datesToDelete.length > 0) {
            const { error: delErr } = await sb
              .from('ministry_schedules')
              .delete()
              .eq('page_name', groupName)
              .in('date', datesToDelete);
            if (delErr) throw delErr;
          }
        }

        if (dedupedRows.length > 0) {
          const { error: upsertErr } = await sb
            .from('ministry_schedules')
            .upsert(dedupedRows, { onConflict: 'page_name,date' });
          if (upsertErr) throw upsertErr;
        }
      }

      // 背景非同步雙寫同步至 Google Sheets
      setTimeout(() => {
        try {
          if (typeof window.churchAPI_original === 'function') {
            window.churchAPI_original('ministry_saveSheetData', payload).catch(e => console.warn('[Ministry Backup] GAS sync:', e.message));
          }
        } catch (e) {}
      }, 10);

      return { status: 'success', data: { message: '排班表已成功儲存' } };
    },

    // ── 6. 儲存欄位配置 (savePageFieldConfig) ────────────────────
    async savePageFieldConfig(payload) {
      const sb = getSupabase();
      if (!sb) return null;

      const rawId = String(payload.id || '').trim();
      const pageId = decryptId(rawId).trim();
      const pageFieldConfig = payload.pageFieldConfig || {};
      const fields = Array.isArray(pageFieldConfig.fields) ? pageFieldConfig.fields : [];

      const { data: page } = await sb.from('ministry_pages')
        .select('page_name')
        .or(`uuid.eq.${pageId},page_name.eq.${pageId}`)
        .maybeSingle();

      const pageName = page ? page.page_name : pageId;

      if (pageName && fields.length > 0) {
        await sb.from('ministry_fields').delete().eq('page_name', pageName);

        const fieldRows = fields.map((f, idx) => ({
          page_name: pageName,
          field_name: f.name || f.key,
          field_key: f.key || f.name,
          enabled: f.enabled !== false,
          is_custom: f.custom === true,
          use_member_list: f.useMemberList !== false,
          sort_order: idx + 1,
          updated_at: new Date().toISOString()
        }));

        await sb.from('ministry_fields').insert(fieldRows);
      }

      setTimeout(() => {
        try {
          if (typeof window.churchAPI_original === 'function') {
            window.churchAPI_original('ministry_savePageFieldConfig', payload).catch(e => console.warn('[Ministry Backup] GAS sync:', e.message));
          }
        } catch (e) {}
      }, 10);

      return { status: 'success', data: { message: '欄位配置已更新' } };
    },

    // ── 7. 切換分頁狀態 (toggleGroupStatus) ──────────────────────
    async toggleGroupStatus(payload) {
      const sb = getSupabase();
      if (!sb) return null;
      const rawId = String(payload.id || '');
      const id = decryptId(rawId).trim();
      const newStatus = payload.status === '顯示' ? '停用' : '顯示';
      await sb.from('ministry_pages')
        .update({ status: newStatus, updated_at: new Date().toISOString() })
        .or(`uuid.eq.${id},page_name.eq.${id}`);
      return { status: 'success', data: { status: newStatus } };
    },

    // ── 8. 儲存 AI 提示詞 (saveGroupPrompt) ──────────────────────
    async saveGroupPrompt(payload) {
      const sb = getSupabase();
      if (!sb) return null;
      const rawId = String(payload.id || '');
      const id = decryptId(rawId).trim();
      const prompt = payload.prompt || '';
      await sb.from('ministry_pages')
        .update({ prompt: prompt, updated_at: new Date().toISOString() })
        .or(`uuid.eq.${id},page_name.eq.${id}`);
      return { status: 'success', data: { prompt } };
    },

    // ── 9. 會友大名單建議 (getMemberSuggestions) ──────────────────
    async getMemberSuggestions(payload) {
      const sb = getSupabase();
      if (!sb) return null;

      const { data, error } = await sb
        .from('church_members')
        .select('uid, name, phone, group_name')
        .order('name');

      if (error) throw error;

      return {
        status: 'success',
        data: {
          members: (data || []).map(m => ({
            uid: m.uid,
            name: m.name,
            phone: m.phone,
            groupName: m.group_name
          }))
        }
      };
    },

    // ── 10. 聚合未來 7 天服事總表 (getAggregatedReport) ───────────
    async getAggregatedReport(payload) {
      const sb = getSupabase();
      if (!sb) return null;

      const reportType = (payload && payload.type) || 'smallGroup';
      // 查詢分頁與欄位（支援 30 秒記憶體快取避免並發重複查詢）
      const now = Date.now();
      if (!_cachedPages || (now - _cachedPagesTime > 30000)) {
        const { data: pages, error: pagesErr } = await sb.from('ministry_pages').select('page_name,template_type,status');
        if (pagesErr) throw pagesErr;
        _cachedPages = pages || [];
        _cachedPagesTime = now;
      }
      if (!_cachedFields || (now - _cachedFieldsTime > 30000)) {
        const { data: allFields, error: fieldsErr } = await sb.from('ministry_fields').select('*').order('sort_order');
        if (fieldsErr) throw fieldsErr;
        _cachedFields = allFields || [];
        _cachedFieldsTime = now;
      }

      const pageMap = {};
      (_cachedPages || []).forEach(p => { pageMap[p.page_name] = p; });

      const matchedSchedules = [];
      const matchedPageNames = new Set();
      let resolvedByView = false;

      if (reportType === 'smallGroup') {
        try {
          const viewRows = [];
          const pageSize = 1000;
          for (let from = 0; ; from += pageSize) {
            const { data: pageRows, error } = await sb
              .from('v_group_meeting_schedules')
              .select('page_name,template_type,page_status,date,topic,scripture,resolved_assignments')
              .order('date', { ascending: true })
              .order('page_name', { ascending: true })
              .range(from, from + pageSize - 1);

            if (error) throw error;
            const rows = pageRows || [];
            viewRows.push(...rows);
            if (rows.length < pageSize) break;
          }

          viewRows.forEach(r => {
            if (r.page_status === '隱藏') return;
            const merged = Object.assign({}, r.resolved_assignments || {});
            merged['主題'] = r.topic != null ? r.topic : (merged['主題'] || '');
            merged['經文'] = r.scripture != null ? r.scripture : (merged['經文'] || '');
            matchedSchedules.push({
              page_name: r.page_name,
              tType: '聚會型模板',
              dateStr: String(r.date).slice(0, 10),
              assignments: merged
            });
            if (r.page_name) matchedPageNames.add(r.page_name);
          });
          resolvedByView = true;
        } catch (viewErr) {
          const code = String((viewErr && viewErr.code) || '').toUpperCase();
          const msg = String((viewErr && viewErr.message) || '');
          const isMissingView = code === 'PGRST205' || code === '42P01' || (/v_group_meeting_schedules/i.test(msg) && /not found|does not exist|schema cache/i.test(msg));
          if (!isMissingView) throw viewErr;
          console.warn('[MinistrySupabase] v_group_meeting_schedules 尚未建立，暫時回退至 ministry_schedules：', msg);
        }
      }

      if (!resolvedByView) {
        // 讀取所有排班紀錄並分頁，讓前端年度／季度篩選能取得完整資料。
        const schedules = [];
        const pageSize = 1000;
        for (let from = 0; ; from += pageSize) {
          const { data: pageRows, error } = await sb
            .from('ministry_schedules')
            .select('*')
            .order('date', { ascending: true })
            .order('page_name', { ascending: true })
            .range(from, from + pageSize - 1);

          if (error) throw error;
          const rows = pageRows || [];
          schedules.push(...rows);
          if (rows.length < pageSize) break;
        }

        // 先依報表類型篩選排班列，再只彙整該類型分頁的欄位，避免聚會型與事工型表頭互相混雜
        (schedules || []).forEach(s => {
          const page = pageMap[s.page_name];
          // 判斷是否為聚會型分頁 (小組/團契) 或 事工型排班
          let isGathering = false;
          let tType = '事工型模板';

          if (page) {
            if (page.status === '隱藏') return;
            if (page.template_type === 'gathering' || page.template_type === '聚會型模板' || page.template_type === '小組聚會表模板' || page.template_type === '團契聚會表模板') {
              isGathering = true;
              tType = '聚會型模板';
            }
          }

          if (reportType === 'smallGroup') {
            if (!isGathering) return;
          } else if (reportType === 'others') {
            if (isGathering) return;
          }

          matchedSchedules.push({
            page_name: s.page_name,
            tType,
            dateStr: String(s.date).slice(0, 10),
            assignments: s.assignments || {}
          });
          if (s.page_name) matchedPageNames.add(s.page_name);
        });
      }

      const fieldNamesSet = reportType === 'smallGroup'
        ? new Set(['破冰', '敬拜', '話語分享', '主題', '經文', '地點', '套用講道'])
        : new Set();

      (_cachedFields || []).forEach(f => {
        if (f.field_name && f.field_name !== '日期' && matchedPageNames.has(f.page_name)) {
          fieldNamesSet.add(f.field_name);
        }
      });
      matchedSchedules.forEach(item => {
        Object.keys(item.assignments).forEach(k => {
          if (k && k !== '日期') fieldNamesSet.add(k);
        });
      });

      const extraCols = Array.from(fieldNamesSet);
      const headerRow = ['分頁名稱', '模板類型', '日期', ...extraCols];
      const matrix = [headerRow];

      matchedSchedules.forEach(item => {
        const row = [item.page_name, item.tType, item.dateStr];
        for (const col of extraCols) {
          row.push(item.assignments[col] || '');
        }
        matrix.push(row);
      });

      if (resolvedByView) {
        Object.defineProperty(matrix, '__resolvedByView', { value: true, enumerable: false });
      }
      return { status: 'success', data: matrix, matrix: matrix, resolvedByView };
    },

    // ── 11. 強制重整講道行事曆 (forceRefreshEvents) ─────────────
    async forceRefreshEvents(payload) {
      const sb = getSupabase();
      if (!sb) return null;
      const events = await getSermonEventData(sb);
      return { status: 'success', count: events.length, data: events };
    },

    // ── 12. 取得行事曆與主日講道事件 (cal_getEvents) ───────────────
    async cal_getEvents(data = {}) {
      const sb = getSupabase();
      if (!sb) return null;

      const startDate = data.startDate ? String(data.startDate).slice(0, 10) : '';
      const endDate = data.endDate ? String(data.endDate).slice(0, 10) : startDate;

      const { data: types } = await sb.from('calendar_types').select('*');
      const typeById = {};
      (types || []).forEach(t => { typeById[t.type_id] = t; });

      let query = sb.from('calendar_events').select('*');
      if (startDate && endDate) {
        query = query.gte('date', startDate).lte('date', endDate);
      } else if (startDate) {
        query = query.eq('date', startDate);
      }
      query = query.order('date', { ascending: true });

      const { data: events, error: eventsErr } = await query;
      if (eventsErr) throw eventsErr;

      const eventIds = (events || []).map(e => e.event_id);
      const [fieldsRes, valuesRes] = await Promise.all([
        sb.from('calendar_fields').select('*'),
        eventIds.length > 0 ? sb.from('calendar_event_values').select('*').in('event_id', eventIds) : { data: [] }
      ]);

      const fieldById = {};
      (fieldsRes.data || []).forEach(f => { fieldById[f.field_id] = f.name; });

      const valuesByEvent = {};
      (valuesRes.data || []).forEach(v => {
        if (!valuesByEvent[v.event_id]) valuesByEvent[v.event_id] = [];
        const fName = fieldById[v.field_id] || v.field_id;
        valuesByEvent[v.event_id].push({
          fieldId: v.field_id,
          fieldName: fName,
          name: fName,
          value: v.value || ''
        });
      });

      const formattedEvents = (events || []).map(e => {
        const type = typeById[e.type_id] || {};
        let values = valuesByEvent[e.event_id] || [];

        if (e.field_values && typeof e.field_values === 'object') {
          Object.keys(e.field_values).forEach(fId => {
            if (!values.some(v => v.fieldId === fId)) {
              const fName = fieldById[fId] || fId;
              values.push({
                fieldId: fId,
                fieldName: fName,
                name: fName,
                value: e.field_values[fId] || ''
              });
            }
          });
        }

        return {
          eventId: e.event_id,
          typeId: e.type_id,
          typeName: type.name || '',
          typeFullName: type.parent_type_id ? '講道資訊 - ' + type.name : (type.name || ''),
          typeIcon: type.icon || '📌',
          typeColor: type.color || '#5b8def',
          date: String(e.date).slice(0, 10),
          title: e.title || '',
          values: values
        };
      });

      return {
        success: true,
        data: formattedEvents
      };
    }
  };

  // 🎯 自動劫持 / 增強 window.churchAPI（支援 ministry_ 前綴）
  function setupMinistryRouter() {
    if (typeof window.churchAPI === 'function' && !window.churchAPI_original) {
      window.churchAPI_original = window.churchAPI;
      window.churchAPI = async function(action, data = {}) {
        const cleanAction = action.replace(/^ministry_/, '');
        if (MinistrySupabaseService[cleanAction] && typeof MinistrySupabaseService[cleanAction] === 'function') {
          try {
            const res = await MinistrySupabaseService[cleanAction](data);
            if (res !== null) return res;
          } catch (err) {
            console.warn(`[MinistrySupabase] Action ${action} handling error, falling back to GAS:`, err);
          }
        }
        return await window.churchAPI_original(action, data);
      };
    }
  }

  window.MinistrySupabaseService = MinistrySupabaseService;
  setupMinistryRouter();
  window.addEventListener('DOMContentLoaded', setupMinistryRouter);
})();
