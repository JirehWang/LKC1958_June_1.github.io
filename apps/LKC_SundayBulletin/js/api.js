// API 客戶端 - 教會週報管理系統

const ChurchAPI = {

  // 共用 fetch helper：統一處理 HTTP 錯誤與 JSON 解析
  async _postJSON(url, init) {
    const res = await fetch(url, init);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  },

  // 通用 GAS：text/plain，body = { action, token, data }
  callGAS(url, action, data = {}) {
    return this._postJSON(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, data })
    });
  },

  // LKC1958：form-urlencoded，避開 GAS preflight；body 包在 payload 欄位
  callLKC1958(action, data = {}) {
    const payload = { action, data };
    return this._postJSON(CONFIG.LKC1958_GAS_URL, {
      method:   'POST',
      headers:  { 'Content-Type': 'application/x-www-form-urlencoded' },
      body:     'payload=' + encodeURIComponent(JSON.stringify(payload)),
      redirect: 'follow'
    });
  },

  // Attendance：text/plain，body 形狀為 { action, payload }（不同 schema）
  callAttendance(action, payload = null) {
    return this._postJSON(CONFIG.LKC_ATTENDANCE_GAS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ action, payload })
    });
  },

  _unwrap(result) {
    if (Array.isArray(result)) return result;
    if (result && result.status === 'success' && result.data !== undefined) return result.data;
    if (result && result.success === true && result.data !== undefined) return result.data;
    return null;
  },

  _dateMatch(cellDate, targetDate) {
    const d = String(cellDate || '');
    if (!d || !targetDate) return false;
    if (d.startsWith(targetDate) || d.includes(targetDate)) return true;
    const cellClean   = d.replace(/[^\d]/g, '').substring(0, 8);
    const targetClean = targetDate.replace(/[^\d]/g, '');
    return cellClean === targetClean;
  },
  _getSupabaseClient() {
    if (typeof window !== 'undefined') {
      if (window.SundayBulletinSupabaseService && typeof window.SundayBulletinSupabaseService.getClient === 'function') {
        const sb = window.SundayBulletinSupabaseService.getClient();
        if (sb) return sb;
      }
      if (window._supabase) return window._supabase;
    }
    return null;
  },

  _formatServiceScheduleResult(r) {
    const newcomer = [r['新家人同工1'] || '', r['新家人同工2'] || ''].filter(Boolean).join('、');
    return {
      success: true, source: 'LKC1958_June_1',
      data: {
        mc:           r['台語司會'] || r['司會'] || r['司儀'] || '',
        zhMc:         r['華語司會'] || '',
        pianist:      r['司琴'] || '',
        choir:        r['詩班'] || '',
        usher:        r['招待/停車'] || r['招待'] || r['小組'] || '',
        chairman:     r['主席'] || r['主理'] || '',
        songLeader:   r['領詩'] || '',
        soundControl: r['音控同工'] || r['音控'] || '',
        newcomerCare: newcomer,
        raw: r
      }
    };
  },

  async fetchServiceSchedule(sundayDate, requireMatch = false) {
    try {
      const sb = this._getSupabaseClient();
      if (sb && sundayDate) {
        try {
          const slashDate = sundayDate.replace(/-/g, '/');
          const [{ data: pages, error: pagesErr }, { data: schedules, error: schedErr }] = await Promise.all([
            sb.from('ministry_pages').select('page_name, template_type'),
            sb.from('ministry_schedules').select('page_name, date, assignments').in('date', [sundayDate, slashDate])
          ]);
          if (pagesErr) {
            throw pagesErr;
          }
          if (!schedErr && Array.isArray(schedules) && schedules.length > 0) {
            const meetingPages = new Set(
              (pages || [])
                .filter(p => p.template_type && p.template_type !== 'ministry' && p.template_type !== '事工型模板')
                .map(p => p.page_name)
            );
            const matchingRows = schedules.filter(s => !meetingPages.has(s.page_name));
            if (matchingRows.length > 0) {
              const r = {};
              for (const row of matchingRows) {
                const a = row.assignments || {};
                for (const [k, v] of Object.entries(a)) {
                  const val = String(v || '').trim();
                  if (val !== '' && !r[k]) r[k] = val;
                }
              }
              return this._formatServiceScheduleResult(r);
            }
          }
        } catch (sbErr) {
          console.warn('[LKC1958] Supabase 讀取失敗，改用 GAS:', sbErr.message);
        }
      }
      const result = await this.callLKC1958('getAggregatedReport', { type: 'others' });
      const rawData = this._unwrap(result);
      if (!Array.isArray(rawData) || rawData.length === 0) throw new Error('資料格式不符');

      const headers  = rawData[0] || [];
      const rows     = rawData.slice(1);
      const dateIdx  = headers.indexOf('日期');
      debug('[LKC1958] headers:', headers, '| dateIdx:', dateIdx, '| looking for:', sundayDate);

      const matchingRows = dateIdx !== -1
        ? rows.filter(row => this._dateMatch(row[dateIdx], sundayDate))
        : rows.filter(row => this._dateMatch(row[0], sundayDate));

      debug('[LKC1958] matchingRows:', matchingRows.length);

      let sourceRows;
      if (matchingRows.length > 0) {
        sourceRows = matchingRows;
      } else if (requireMatch) {
        return { success: false, source: 'LKC1958_June_1', error: '查無資料' };
      } else {
        sourceRows = [rows[rows.length - 1] || []];
      }

      const r = {};
      headers.forEach((h, i) => {
        if (!h) return;
        for (const row of sourceRows) {
          const v = String(row[i] || '').trim();
          if (v !== '') { r[h] = v; break; }
        }
        if (r[h] === undefined) r[h] = '';
      });

      const newcomer = [r['新家人同工1'] || '', r['新家人同工2'] || ''].filter(Boolean).join('、');

      return {
        success: true, source: 'LKC1958_June_1',
        data: {
          mc:           r['台語司會'] || r['司會'] || r['司儀'] || '',
          zhMc:         r['華語司會'] || '',
          pianist:      r['司琴'] || '',
          choir:        r['詩班'] || '',
          usher:        r['招待/停車'] || r['招待'] || r['小組'] || '',
          chairman:     r['主席'] || r['主理'] || '',
          songLeader:   r['領詩'] || '',
          soundControl: r['音控同工'] || r['音控'] || '',
          newcomerCare: newcomer,
          raw: r
        }
      };
    } catch (err) {
      console.error('[LKC1958]', err);
      return { success: false, source: 'LKC1958_June_1', error: err.message };
    }
  },

  // ==========================================
  // LKworship - 敬拜曲目（華語禮拜）
  //
  // getSongs 動作支援 { startDate, endDate } 或 { year, quarter }
  // 回傳每列含：日期 / 聚會名稱 / 聚會類別 / 主領 / 敬拜曲目
  // ==========================================
  async fetchWorshipSongs(date, requireMatch = false) {
    try {
      const result = await this.callGAS(CONFIG.LKWORSHIP_GAS_URL, 'getSongs', {
        startDate: date,
        endDate:   date
      });
      const rows = this._unwrap(result);
      debug('[LKworship-songs]', date, '| rows:', Array.isArray(rows) ? rows.length : 0);

      if (!Array.isArray(rows) || rows.length === 0) {
        return requireMatch
          ? { success: false, source: 'LKworship-songs', error: '查無曲目資料' }
          : { success: true,  source: 'LKworship-songs', data: { songs: '', leader: '', raw: null } };
      }

      // 在當天的列中找華語場次（聚會類別或聚會名稱含「華語」）
      const dayRows = rows.filter(r => this._dateMatch(r['日期'] || r['date'], date));
      const zhRow =
        dayRows.find(r => String(r['聚會類別'] || '').includes('華語')) ||
        dayRows.find(r => String(r['聚會名稱'] || '').includes('華語')) ||
        dayRows[0] || null;

      if (!zhRow) {
        return { success: true, source: 'LKworship-songs', data: { songs: '', leader: '', raw: null } };
      }

      return {
        success: true, source: 'LKworship-songs',
        data: {
          songs:  zhRow['敬拜曲目'] || '',
          leader: zhRow['主領']     || '',
          raw:    zhRow
        }
      };
    } catch (err) {
      console.error('[LKworship-songs]', err);
      return { success: false, source: 'LKworship-songs', error: err.message };
    }
  },

  async fetchWorshipSchedule(date, requireMatch = false) {
    try {
      const d = new Date(date);
      const year    = d.getFullYear();
      const quarter = 'Q' + Math.ceil((d.getMonth() + 1) / 3);

      const result = await this.callGAS(CONFIG.LKWORSHIP_GAS_URL, 'getSchedule', { year, quarter });
      const scheduleData = this._unwrap(result);
      let row = null;
      if (Array.isArray(scheduleData)) {
        row = scheduleData.find(r => this._dateMatch(r['日期'] || r[0], date)) || null;
        if (!row && !requireMatch) row = scheduleData[scheduleData.length - 1] || null;
      }

      let singers = '';
      if (row) {
        const parts = [row['配唱1'] || '', row['配唱2'] || '', row['配唱3'] || ''].filter(Boolean);
        singers = parts.length > 0 ? parts.join('、') : (row['配唱'] || '');
      }

      return {
        success: true, source: 'LKworship',
        data: { leader: row ? (row['主領'] || '') : '', singers, raw: row || {} }
      };
    } catch (err) {
      console.error('[LKworship]', err);
      return { success: false, source: 'LKworship', error: err.message };
    }
  },

  async fetchCalendar() {
    const formatBibleReference = value => {
      const reference = String(value || '');
      return window.BibleFormatter ? window.BibleFormatter.format(reference) : reference;
    };

    try {
      const sb = this._getSupabaseClient();
      if (sb) {
        try {
          const [typesRes, eventsRes, fieldsRes, valuesRes] = await Promise.all([
            sb.from('calendar_types').select('*'),
            sb.from('calendar_events').select('*').order('date', { ascending: true }),
            sb.from('calendar_fields').select('*'),
            sb.from('calendar_event_values').select('*')
          ]);

          if (!eventsRes.error && Array.isArray(eventsRes.data) && eventsRes.data.length > 0) {
            const typeById = {};
            (typesRes.data || []).forEach(t => { typeById[t.type_id] = t; });
            const fieldById = {};
            (fieldsRes.data || []).forEach(f => { fieldById[f.field_id] = f.name; });
            const valuesByEvent = {};
            (valuesRes.data || []).forEach(v => {
              if (!valuesByEvent[v.event_id]) valuesByEvent[v.event_id] = {};
              const fName = fieldById[v.field_id];
              if (fName) valuesByEvent[v.event_id][fName] = v.value || '';
            });

            const mapped = eventsRes.data.map(e => {
              const t = typeById[e.type_id] || {};
              const parent = t.parent_type_id ? (typeById[t.parent_type_id] || {}) : null;
              const typeName = t.name || '';
              const parentName = parent ? (parent.name || '') : '';
              const vals = { ...(valuesByEvent[e.event_id] || {}) };
              if (e.field_values && typeof e.field_values === 'object') {
                for (const [fId, fVal] of Object.entries(e.field_values)) {
                  const fName = fieldById[fId] || fId;
                  if (vals[fName] === undefined || vals[fName] === '') vals[fName] = fVal || '';
                }
              }

              const isTw = typeName.includes('台語') || typeName === '台語/聯合' || typeName === '聯合-台語';
              const isZh = typeName.includes('華語') || typeName === '聯合-華語';
              const sTitle = vals['講題'] || vals['題目'] || vals['主題'] || e.title || '';
              const sSpeaker = vals['講員'] || '';
              const sScripture = formatBibleReference(vals['經文'] || '');
              const sCall = formatBibleReference(vals['宣召'] || '');
              const sGolden = formatBibleReference(vals['金句'] || '');
              const sPsalm = vals['啟應'] || vals['啟應文'] || '';
              const sHymn = vals['詩歌'] || vals['聖詩'] || '';
              const sNotes = vals['備註'] || '';
              const isSermon = Boolean(t.sync_to_worship || (parent && parent.sync_to_worship) || parentName.includes('講道') || typeName.includes('講道') || isTw || isZh);

              return {
                date:            String(e.date || '').slice(0, 10),
                name:            e.title || typeName,
                category:        typeName || parentName,
                sermonTitle:     sTitle,
                speaker:         sSpeaker,
                scripture:       sScripture,
                callToWorship:   sCall,
                goldenVerse:     sGolden,
                responsivePsalm: sPsalm,
                hymn:            sHymn,
                notes:           sNotes,
                zhSermonTitle:   isZh ? sTitle : '',
                zhSpeaker:       isZh ? sSpeaker : '',
                zhScripture:     isZh ? sScripture : '',
                hasTwSermon:     isTw,
                hasZhSermon:     isZh,
                raw: {
                  ...e,
                  sermons: isSermon ? [{
                    type: typeName,
                    title: sTitle,
                    speaker: sSpeaker,
                    scripture: sScripture,
                    callToWorship: sCall,
                    goldenVerse: sGolden,
                    responsiveReading: sPsalm,
                    hymns: sHymn
                  }] : []
                }
              };
            });
            return { success: true, source: 'LKCschedule', data: mapped };
          }
        } catch (sbErr) {
          console.warn('[LKCschedule] Supabase 讀取失敗，改用 GAS:', sbErr.message);
        }
      }

      const result = await this.callGAS(CONFIG.LKCSCHEDULE_GAS_URL, 'load', {});
      debug('[LKCschedule] raw (first 800):', JSON.stringify(result).substring(0, 800));

      let events = [];
      if (result && result.success && Array.isArray(result.events)) {
        events = result.events;
      } else {
        const raw = this._unwrap(result);
        events = Array.isArray(raw) ? raw : [];
      }

      return {
        success: true, source: 'LKCschedule',
        data: events.map(e => {
          const sermons = e.sermons || [];
          const twS = sermons.find(s => s.type === '台語/聯合' || s.type === '台語' || s.type === '聯合-台語') || null;
          const zhS = sermons.find(s => s.type === '華語' || s.type === '聯合-華語') || null;
          return {
            date:         e['日期']     || e.date         || '',
            name:         e['聚會名稱'] || e.name         || '',
            category:     e['講道類別'] || e['聚會類別'] || e.category || '',
            // 若台語或華語單方缺少，則互相 Fallback
            sermonTitle:  twS?.title          || zhS?.title          || e['講題']  || e.sermonTitle  || '',
            speaker:      twS?.speaker        || zhS?.speaker        || e['講員']  || e.speaker      || '',
            scripture:    formatBibleReference(twS?.scripture      || zhS?.scripture      || e['經文']  || e.scripture    || ''),
            callToWorship:formatBibleReference(twS?.callToWorship  || zhS?.callToWorship  || e['宣召']  || e.callToWorship|| ''),
            goldenVerse:  formatBibleReference(twS?.goldenVerse    || zhS?.goldenVerse    || e['金句']  || e.goldenVerse  || ''),
            responsivePsalm: twS?.responsiveReading || e.responsiveReading || '',
            hymn:         twS?.hymns          || zhS?.hymns          || e['詩歌']  || e['聖詩'] || e.hymn || '',
            notes:        e['備註']           || e.notes        || '',
            zhSermonTitle: zhS?.title     || twS?.title     || '',
            zhSpeaker:     zhS?.speaker   || twS?.speaker   || '',
            zhScripture:   formatBibleReference(zhS?.scripture || twS?.scripture || ''),
            hasTwSermon: !!twS,
            hasZhSermon: !!zhS,
            raw: e
          };
        })
      };
    } catch (err) {
      console.error('[LKCschedule]', err);
      return { success: false, source: 'LKCschedule', error: err.message };
    }
  },

  async fetchCalendarForDate(date) {
    const result = await this.fetchCalendar();
    if (!result.success) return result;
    const events = result.data;

    const dayEvents = events.filter(e => this._dateMatch(e.date, date));
    debug('[LKCschedule] date:', date, '| dayEvents:', dayEvents.length);

    // 優先以含有講道資訊的聚會作為 Fallback 基準
    const baseEvent = dayEvents.find(e => e.sermons && e.sermons.length > 0) || dayEvents[0] || null;

    const twEvent = dayEvents.find(e => e.hasTwSermon)
      || dayEvents.find(e => e.category.includes('台語') || e.name.includes('台語') || e.category === '主日')
      || baseEvent;
    const zhEvent = dayEvents.find(e => e.hasZhSermon)
      || dayEvents.find(e => e.category.includes('華語') || e.name.includes('華語'))
      || baseEvent;

    const twService = twEvent || null;
    const zhService = zhEvent ? {
      date:        zhEvent.date,
      name:        zhEvent.name,
      sermonTitle: zhEvent.zhSermonTitle || zhEvent.sermonTitle || '',
      speaker:     zhEvent.zhSpeaker     || zhEvent.speaker     || '',
      scripture:   zhEvent.zhScripture   || zhEvent.scripture   || '',
      callToWorship: zhEvent.callToWorship || '',
      goldenVerse:   zhEvent.goldenVerse   || ''
    } : null;

    // If golden verse reference exists, fetch its text via queryBible and attach as goldenVerseText
    async function fetchGoldenText(ref, version = 'unv') {
      if (!ref) return '';
      let book = '';
      let chap = '';
      let sec = '';

      let bookRegexPart = null;
      if (window.BibleFormatter && typeof window.BibleFormatter.bookRegexPart === 'string') {
        bookRegexPart = window.BibleFormatter.bookRegexPart;
      }

      let match = null;
      if (bookRegexPart) {
        match = ref.match(new RegExp('^(' + bookRegexPart + ')\\s*(\\d+):(\\d+)(?:-(\\d+))?'));
      } else {
        match = ref.match(/^([^\d\s:]+)\s*(\d+):(\d+)(?:-(\d+))?/);
      }

      if (match) {
        book = match[1];
        chap = match[2];
        const startSec = match[3];
        const endSec = match[4];
        sec = endSec ? `${startSec}-${endSec}` : startSec;
      } else {
        // Fallback simple parser
        const parts = ref.trim().split(/\s+/);
        if (parts.length >= 2) {
          book = parts[0];
          const chapSec = parts[1];
          const [c, s] = chapSec.split(':');
          chap = c;
          sec = s || '';
        }
      }

      if (!book || !chap) return '';

      try {
        const res = await this.queryBible(book, chap, sec, version);
        if (res && res.success && Array.isArray(res.records)) {
          return res.records.map(r => r.text.replace(/<[^>]+>/g, '').trim()).join(' ');
        }
      } catch (e) {
        console.error('[ChurchAPI fetchGoldenText] error', e);
      }
      return '';
    }

    const isUnited = dayEvents.some(e => String(e.category || '').includes('聯合') || String(e.name || '').includes('聯合'));

    if (twService && twService.goldenVerse) {
      if (isUnited) {
        const twText = await fetchGoldenText.call(this, twService.goldenVerse, 'tghg');
        const zhText = await fetchGoldenText.call(this, twService.goldenVerse, 'unv');
        if (twText && zhText) {
          twService.goldenVerseText = `台：${twText}\n華：${zhText}`;
        } else {
          twService.goldenVerseText = twText || zhText || '';
        }
      } else {
        twService.goldenVerseText = await fetchGoldenText.call(this, twService.goldenVerse, 'tghg');
      }
    }
    if (zhService && zhService.goldenVerse) {
      if (isUnited) {
        const twText = await fetchGoldenText.call(this, zhService.goldenVerse, 'tghg');
        const zhText = await fetchGoldenText.call(this, zhService.goldenVerse, 'unv');
        if (twText && zhText) {
          zhService.goldenVerseText = `台：${twText}\n華：${zhText}`;
        } else {
          zhService.goldenVerseText = twText || zhText || '';
        }
      } else {
        zhService.goldenVerseText = await fetchGoldenText.call(this, zhService.goldenVerse, 'unv');
      }
    }

    const today = new Date(date);
    const limit = new Date(today); limit.setMonth(limit.getMonth() + 3);
    const upcoming = events
      .filter(e => { const d = new Date(e.date); return d >= today && d <= limit; })
      .sort((a, b) => new Date(a.date) - new Date(b.date));

    return { success: true, source: 'LKCschedule', data: { taiwanese: twService, mandarin: zhService, upcoming } };
  },

  // ==========================================
  // LKC_Attendance - 主日禮拜出席人數
  //
  // 報告的是「上一個週日」的人數（週報日期 - 7 天）
  // ==========================================
  async fetchAttendance(date) {
    try {
      // 主日禮拜人數報告上一個週日的資料
      const d = new Date(date + 'T00:00:00');
      d.setDate(d.getDate() - 7);
      const prevSunday = formatYMD(d);
      debug('[LKC_Attendance] 查詢日期:', prevSunday, '(週報日期', date, '-7天)');

      const req = (type) => ({ type, mode: 'single', date: prevSunday, baseSheet: '會友名單', targetGroups: [] });

      const [twRaw, zhRaw] = await Promise.allSettled([
        this.callAttendance('getAttendanceStats', req('台語')),
        this.callAttendance('getAttendanceStats', req('華語'))
      ]);

      debug('[LKC_Attendance] 台語 raw:', twRaw.status === 'fulfilled' ? twRaw.value : twRaw.reason);
      debug('[LKC_Attendance] 華語 raw:', zhRaw.status === 'fulfilled' ? zhRaw.value : zhRaw.reason);

      const parseTotal = (settled) => {
        if (settled.status !== 'fulfilled') return 0;
        const data = settled.value?.data ?? settled.value;
        if (!data) return 0;
        return (Number(data.presentCount) || 0) + (Number(data.nfMale) || 0) + (Number(data.nfFemale) || 0);
      };

      return {
        success: true, source: 'LKC_Attendance',
        data: {
          taiwanese: { total: parseTotal(twRaw) },
          mandarin:  { total: parseTotal(zhRaw) }
        }
      };
    } catch (err) {
      console.error('[LKC_Attendance]', err);
      return { success: false, source: 'LKC_Attendance', error: err.message };
    }
  },

  // ==========================================
  // LKGroup - 小組人數
  //
  // 1. getGroups        → { success, groups: [{name}] }  完整小組列表
  // 2. getWeeklyReport  → { success, data: [{groupName, total, newFriends}], dateRange }
  //    統計區間：以主日日期為參照，往前推一週（上一週日 ~ 主日前一日週六）
  // ==========================================
  async fetchSmallGroups(date) {
    try {
      // 計算以主日日期為參照的小組統計區間：上一週日 ~ 主日前一日（週六）
      const sundayD   = new Date(date + 'T00:00:00');
      const prevSunD  = new Date(sundayD); prevSunD.setDate(sundayD.getDate() - 7);
      const prevSatD  = new Date(sundayD); prevSatD.setDate(sundayD.getDate() - 1);
      const startDate = formatYMD(prevSunD);
      const endDate   = formatYMD(prevSatD);
      debug('[LKGroup] 參照主日:', date, '統計區間:', startDate, '~', endDate);

      // Step 1: 取得小組列表。查詢失敗必須回報，不能降級成空資料。
      const groupsRes = await this.callGAS(CONFIG.LKGROUP_GAS_URL, 'getGroups', {});
      debug('[LKGroup] getGroups response:', JSON.stringify(groupsRes).substring(0, 500));
      if (!groupsRes?.success || !Array.isArray(groupsRes.groups)) {
        throw new Error(groupsRes?.error || '小組清單查詢失敗');
      }
      const groupNames = groupsRes.groups.map(g => g.name || g).filter(Boolean);
      debug('[LKGroup] 小組列表:', groupNames);
      if (groupNames.length === 0) throw new Error('小組清單為空');

      // Step 2: 成功查詢但沒有該週紀錄時，明確標示本週無聚會。
      const noMeeting = '本週無聚會';
      const results = {};
      groupNames.forEach(name => { results[name] = { date: '', attendance: noMeeting, newFriends: '' }; });

      // Step 3: 取得以主日日期為參照的小組人數。任何失敗或格式錯誤都往上回報。
      const weeklyRes = await this.callGAS(CONFIG.LKGROUP_GAS_URL, 'getWeeklyReport', {
        referenceDate: date,
        startDate,
        endDate
      });
      debug('[LKGroup] getWeeklyReport response:', JSON.stringify(weeklyRes).substring(0, 500));
      if (!weeklyRes?.success) throw new Error(weeklyRes?.error || '小組週報查詢失敗');
      if (!Array.isArray(weeklyRes.data)) throw new Error('小組週報資料格式不符');

      weeklyRes.data.forEach(g => {
        if (!Object.prototype.hasOwnProperty.call(results, g.groupName)) return;
        const totalText = String(g.total ?? '').trim();
        let attendance = noMeeting;
        if (totalText !== '') {
          const total = Number(totalText);
          if (!Number.isFinite(total)) throw new Error(`小組「${g.groupName}」人數格式不符`);
          attendance = total;
        }
        results[g.groupName] = {
          date:       weeklyRes.dateRange || '',
          attendance,
          newFriends: g.newFriends || ''
        };
      });

      return { success: true, source: 'LKGroup', data: results };
    } catch (err) {
      console.error('[LKGroup]', err);
      return { success: false, source: 'LKGroup', error: err.message };
    }
  },

  async fetchAll(date) {
    const [calendar, service, worship, worshipSongs, attendance, smallGroups] = await Promise.allSettled([
      this.fetchCalendarForDate(date),
      this.fetchServiceSchedule(date),
      this.fetchWorshipSchedule(date),
      this.fetchWorshipSongs(date),
      this.fetchAttendance(date),
      this.fetchSmallGroups(date)
    ]);
    const val = r => r.status === 'fulfilled' ? r.value : { success: false, error: r.reason?.message };
    return {
      calendar:     val(calendar),
      service:      val(service),
      worship:      val(worship),
      worshipSongs: val(worshipSongs),
      attendance:   val(attendance),
      smallGroups:  val(smallGroups)
    };
  },

  async queryBible(book, chap, sec = '', version = 'unv') {
    try {
      const parseInput = `${book} ${chap}${sec ? ':' + sec : ''}`;
      const queries = FhlBibleService.parseQuery(parseInput);
      if (queries.length === 0) {
        throw new Error(`無法識別書卷名稱: ${book}`);
      }
      const queryObj = queries[0];
      const res = await FhlBibleService.fetchScripture(queryObj, version);
      if (res && res.record) {
        res.record = res.record.map(v => ({
          ...v,
          bible_text: v.bible_text.replace(/<\/?[a-zA-Z0-9]+[^>]*>/g, '')
        }));
      }
      return res;
    } catch (err) {
      console.error('[ChurchAPI queryBible]', err);
      return { success: false, error: err.message };
    }
  }
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = ChurchAPI;
}

