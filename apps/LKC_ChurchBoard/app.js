(function() {
  const core = window.ChurchBoardCore;
  const esc = core.escapeHtml;

  let _supabase = null;
  let _currentBounds = core.getWeekBounds(new Date());
  let _viewMode = 'week'; // 'week' | 'day'
  let _selectedDate = null;
  const _todayYmd = core.formatYMD(new Date());
  let _calMonth = { year: new Date().getFullYear(), month: new Date().getMonth() + 1 };
  let _calendarExpanded = false;
  const _monthIndicatorsCache = new Map();
  let _monthRequestSeq = 0;
  let _groupFilter = 'all';
  let _lastData = null;
  let _lastWeekCalendar = [];
  let _lastBounds = null;
  let _lastMode = 'week';
  let _lastSelectedDate = null;
  let _lastErrors = null;
  let _isLoading = false;
  let _copyResetTimer = null;
  let _requestSeq = 0;

  function getClient() {
    if (_supabase) return _supabase;
    const cfg = window._SUPABASE_CONFIG || window.SUPABASE_CONFIG;
    if (!cfg || !window.supabase || typeof window.supabase.createClient !== 'function') {
      throw new Error('Supabase 設定尚未載入，請重新整理頁面。');
    }
    const opts = typeof window.__LKC_OBSERVABILITY_SUPABASE_OPTIONS__ === 'function'
      ? window.__LKC_OBSERVABILITY_SUPABASE_OPTIONS__({ system: 'LKC_ChurchBoard' })
      : undefined;
    _supabase = window.supabase.createClient(cfg.url, cfg.anonKey, opts);
    return _supabase;
  }

  function isMissingShowOnBoardColumn(error) {
    if (!error) return false;
    const code = String(error.code || '').toUpperCase();
    const msg = String(error.message || '');
    return /show_on_board/i.test(msg) && (
      code === '42703' ||
      code === 'PGRST204' ||
      /does not exist|not found|schema cache|column/i.test(msg)
    );
  }

  async function fetchCalendar(sb, bounds) {
    // 涵蓋前一主日（bounds.start 前一天），供小組聚會「套用講道」使用；
    // 本週佈告欄的講道資訊、行事曆事項與當週主日仍嚴格只取 [bounds.start, bounds.end]。
    const prevSunday = core.getPreviousSundayYmd(bounds.start) || bounds.start;
    const loadTypesAndEvents = (includeShowOnBoard) => Promise.all([
      sb.from('calendar_types').select(
        includeShowOnBoard
          ? 'type_id,parent_type_id,name,icon,color,hidden,show_on_board'
          : 'type_id,parent_type_id,name,icon,color,hidden'
      ),
      sb.from('calendar_fields').select('field_id,type_id,name'),
      sb.from('calendar_events')
        .select(
          includeShowOnBoard
            ? 'event_id,type_id,date,title,field_values,show_on_board'
            : 'event_id,type_id,date,title,field_values'
        )
        .gte('date', prevSunday)
        .lte('date', bounds.end)
        .order('date', { ascending: true })
    ]);

    let [typesRes, fieldsRes, eventsRes] = await loadTypesAndEvents(true);
    if (isMissingShowOnBoardColumn(typesRes.error) || isMissingShowOnBoardColumn(eventsRes.error)) {
      console.warn('[ChurchBoard] calendar_*.show_on_board 尚未建立，暫時回退為全部顯示');
      [typesRes, fieldsRes, eventsRes] = await loadTypesAndEvents(false);
    }
    if (typesRes.error) throw typesRes.error;
    if (fieldsRes.error) throw fieldsRes.error;
    if (eventsRes.error) throw eventsRes.error;

    const eventIds = (eventsRes.data || []).map(e => e.event_id);
    let values = [];
    if (eventIds.length > 0) {
      const valRes = await sb.from('calendar_event_values')
        .select('event_id,field_id,value')
        .in('event_id', eventIds);
      if (valRes.error) throw valRes.error;
      values = valRes.data || [];
    }

    const allEvents = core.normalizeCalendarEvents(
      eventsRes.data || [],
      typesRes.data || [],
      fieldsRes.data || [],
      values,
      prevSunday,
      bounds.end
    );
    return {
      weekEvents: allEvents.filter(ev => ev.showOnBoard !== false && core.isInRange(ev.date, bounds.start, bounds.end)),
      groupSermonPool: allEvents.filter(ev => ev.isSermon)
    };
  }

  async function fetchMinistryData(sb, bounds) {
    // 僅讀取公開非機密欄位（不含 page_id、prompt、custom_members）
    const [pagesRes, fieldsRes, schedRes] = await Promise.all([
      sb.from('ministry_pages').select('uuid,page_name,template_type,status,schedule_target'),
      sb.from('ministry_fields').select('page_name,field_name,enabled,sort_order'),
      sb.from('ministry_schedules')
        .select('page_name,date,assignments')
        .gte('date', bounds.start)
        .lte('date', bounds.end)
        .order('date', { ascending: true })
    ]);
    if (pagesRes.error) throw pagesRes.error;
    if (fieldsRes.error) throw fieldsRes.error;
    if (schedRes.error) throw schedRes.error;

    return {
      pages: pagesRes.data || [],
      fields: fieldsRes.data || [],
      schedules: schedRes.data || []
    };
  }

  async function fetchWorship(sb, bounds) {
    const { data, error } = await sb.from('worship_schedules')
      .select('date,meeting_name,meeting_category,preacher,topic,scripture,songs,positions_assignment')
      .gte('date', bounds.start)
      .lte('date', bounds.end)
      .order('date', { ascending: true });
    if (error) throw error;
    return core.buildWorshipCards(data || [], bounds.start, bounds.end);
  }

  async function fetchGroupsMeta(sb, bounds) {
    // 僅讀取公開非機密欄位（不含 code、encrypted_code）
    const [groupsRes, attRes] = await Promise.all([
      sb.from('groups').select('uuid,name,status,group_type'),
      sb.from('group_attendance_records')
        .select('group_name,date')
        .gte('date', bounds.start)
        .lte('date', bounds.end)
    ]);
    if (groupsRes.error) throw groupsRes.error;
    if (attRes.error) throw attRes.error;
    return {
      groups: groupsRes.data || [],
      attendanceRecords: attRes.data || []
    };
  }

  async function fetchMonthIndicators(year, month) {
    const key = `${year}-${String(month).padStart(2, '0')}`;
    if (_monthIndicatorsCache.has(key)) return _monthIndicatorsCache.get(key);

    const bounds = core.getMonthBounds(year, month);
    const sb = getClient();
    const loadCalForMonth = (includeShowOnBoard) => Promise.all([
      sb.from('calendar_types').select(
        includeShowOnBoard ? 'type_id,parent_type_id,name,show_on_board' : 'type_id,parent_type_id,name'
      ),
      sb.from('calendar_events').select(
        includeShowOnBoard ? 'type_id,date,show_on_board' : 'type_id,date'
      ).gte('date', bounds.gridStart).lte('date', bounds.gridEnd)
    ]);

    const [[initialTypesRes, initialEventsRes], pagesRes, schedRes, worRes, attRes] = await Promise.all([
      loadCalForMonth(true),
      sb.from('ministry_pages').select('page_name,template_type'),
      sb.from('ministry_schedules').select('page_name,date,assignments').gte('date', bounds.gridStart).lte('date', bounds.gridEnd),
      sb.from('worship_schedules').select('date').gte('date', bounds.gridStart).lte('date', bounds.gridEnd),
      sb.from('group_attendance_records').select('date').gte('date', bounds.gridStart).lte('date', bounds.gridEnd)
    ]);
    let typesRes = initialTypesRes;
    let eventsRes = initialEventsRes;
    if (isMissingShowOnBoardColumn(typesRes.error) || isMissingShowOnBoardColumn(eventsRes.error)) {
      [typesRes, eventsRes] = await loadCalForMonth(false);
    }
    if (typesRes.error) throw typesRes.error;
    if (eventsRes.error) throw eventsRes.error;
    if (pagesRes.error) throw pagesRes.error;
    if (schedRes.error) throw schedRes.error;
    if (worRes.error) throw worRes.error;
    if (attRes.error) throw attRes.error;

    const typeById = new Map();
    (typesRes.data || []).forEach(t => { if (t && t.type_id) typeById.set(t.type_id, t); });
    const calItems = (eventsRes.data || []).map(ev => {
      const t = typeById.get(ev.type_id) || {};
      const parent = t.parent_type_id ? (typeById.get(t.parent_type_id) || null) : null;
      return {
        date: String(ev.date || '').slice(0, 10),
        typeName: t.name || '',
        typeFullName: parent ? `${parent.name} · ${t.name || ''}` : (t.name || ''),
        isSermon: Boolean(parent && String(parent.name || '').includes('講道')),
        showOnBoard: core.resolveCalendarBoardVisibility(ev, t, parent)
      };
    }).filter(ev => ev.showOnBoard !== false);
    const groupPageNames = (pagesRes.data || [])
      .filter(p => p && p.template_type === 'gathering')
      .map(p => p.page_name);

    const map = core.buildDayIndicatorsMap(
      calItems,
      schedRes.data || [],
      worRes.data || [],
      groupPageNames,
      attRes.data || []
    );
    _monthIndicatorsCache.set(key, map);
    return map;
  }

  function renderMonthCalendar(statusText) {
    const labelEl = document.getElementById('monthCalLabel');
    const gridEl = document.getElementById('monthCalGrid');
    const statusEl = document.getElementById('monthCalStatus');
    const backBtn = document.getElementById('btnViewActiveWeek');
    if (!gridEl) return;

    const key = `${_calMonth.year}-${String(_calMonth.month).padStart(2, '0')}`;
    const indicators = _monthIndicatorsCache.get(key) || null;
    const { bounds, cells } = core.buildMonthGrid(
      _calMonth.year,
      _calMonth.month,
      _viewMode === 'day' ? _selectedDate : null,
      _currentBounds,
      indicators,
      _todayYmd
    );

    if (labelEl) labelEl.textContent = bounds.label;
    if (backBtn) backBtn.hidden = _viewMode !== 'day';
    if (statusEl && statusText !== undefined) statusEl.textContent = statusText;

    gridEl.innerHTML = cells.map(c => {
      const cls = ['cal-day-cell'];
      if (!c.inMonth) cls.push('is-out');
      if (c.isInActiveWeek) cls.push('is-in-week');
      if (c.weekday === 0) cls.push('is-sun');
      if (c.isToday) cls.push('is-today');
      if (c.isSelected) cls.push('is-selected');
      const ariaParts = [core.formatSingleDayLabel(c.ymd)];
      if (c.info && c.info.count > 0) ariaParts.push(`共 ${c.info.count} 筆資料`);
      else if (indicators) ariaParts.push('無登錄資料');
      const dotsHtml = c.dots.map(d => `<i class="cal-dot dot-${d}" aria-hidden="true"></i>`).join('');
      return `
        <button type="button" class="${cls.join(' ')}" data-ymd="${esc(c.ymd)}" aria-label="${esc(ariaParts.join('，'))}" aria-pressed="${c.isSelected ? 'true' : 'false'}">
          <span class="cal-day-num">${c.day}</span>
          <span class="cal-day-dots">${dotsHtml}</span>
        </button>
      `;
    }).join('');

    gridEl.querySelectorAll('[data-ymd]').forEach(btn => {
      btn.addEventListener('click', () => {
        const ymd = btn.getAttribute('data-ymd');
        if (!ymd) return;
        const dt = core.parseYMD(ymd);
        if (dt) _calMonth = { year: dt.getFullYear(), month: dt.getMonth() + 1 };
        loadDay(ymd, { scrollOnMobile: true });
      });
    });
  }

  async function ensureMonthIndicators(year, month) {
    const seq = ++_monthRequestSeq;
    const key = `${year}-${String(month).padStart(2, '0')}`;
    if (_monthIndicatorsCache.has(key)) {
      renderMonthCalendar('');
      return;
    }
    renderMonthCalendar('載入月曆標記中…');
    try {
      await fetchMonthIndicators(year, month);
      if (seq !== _monthRequestSeq) return;
      renderMonthCalendar('');
    } catch (_) {
      if (seq !== _monthRequestSeq) return;
      renderMonthCalendar('月曆標記暫無法讀取，仍可點擊任一日期查詢。');
    }
  }

  function syncCalendarMonthTo(ymd) {
    const dt = core.parseYMD(ymd);
    if (!dt) return;
    _calMonth = { year: dt.getFullYear(), month: dt.getMonth() + 1 };
  }

  async function fetchGroupSchedulesFromView(sb, bounds) {
    const { data, error } = await sb.from('v_group_meeting_schedules')
      .select('page_name,template_type,page_status,date,sermon_sunday,sermon_link,sermon_linked,sermon_matched,sermon_type,sermon_speaker,topic,scripture,assignments,resolved_assignments')
      .gte('date', bounds.start)
      .lte('date', bounds.end)
      .order('date', { ascending: true });
    if (error) {
      const code = String(error.code || '').toUpperCase();
      const msg = String(error.message || '');
      if (code === 'PGRST205' || code === '42P01' || (/v_group_meeting_schedules/i.test(msg) && /not found|does not exist|schema cache/i.test(msg))) {
        console.warn('[ChurchBoard] v_group_meeting_schedules 尚未建立，暫時回退至 ministry_schedules + 前一主日比對：', msg);
        return null;
      }
      throw error;
    }
    return data || [];
  }

  function renderHeader(bounds) {
    const rangeEl = document.getElementById('weekRangeText');
    const tagEl = document.getElementById('weekRangeTag');
    const picker = document.getElementById('weekDatePicker');
    const modeWeekBtn = document.getElementById('btnModeWeek');
    const modeDayBtn = document.getElementById('btnModeDay');
    const prevBtn = document.getElementById('btnPrevWeek');
    const todayBtn = document.getElementById('btnThisWeek');
    const nextBtn = document.getElementById('btnNextWeek');
    const copyBtn = document.getElementById('btnCopyDigest');

    const isDay = _viewMode === 'day' && Boolean(_selectedDate);
    if (modeWeekBtn) modeWeekBtn.classList.toggle('active', !isDay);
    if (modeDayBtn) modeDayBtn.classList.toggle('active', isDay);

    if (isDay) {
      if (rangeEl) rangeEl.textContent = core.formatSingleDayLabel(_selectedDate);
      if (picker) picker.value = _selectedDate;
      if (tagEl) {
        if (_selectedDate === _todayYmd) tagEl.textContent = '今日檢視';
        else if (_selectedDate > _todayYmd) tagEl.textContent = '指定日期（未來）';
        else tagEl.textContent = '指定日期（歷史）';
      }
      if (prevBtn) prevBtn.textContent = '‹ 前一日';
      if (todayBtn) todayBtn.textContent = '今天';
      if (nextBtn) nextBtn.textContent = '下一日 ›';
      if (copyBtn) copyBtn.textContent = '複製當日公告';
      return;
    }

    if (rangeEl) rangeEl.textContent = bounds.label;
    if (picker) picker.value = bounds.start;

    const todayBounds = core.getWeekBounds(new Date());
    if (tagEl) {
      if (bounds.start === todayBounds.start) tagEl.textContent = '本週（週一至週日）';
      else if (bounds.start > todayBounds.start) tagEl.textContent = '未來週次（週一至週日）';
      else tagEl.textContent = '歷史週次（週一至週日）';
    }
    if (prevBtn) prevBtn.textContent = '‹ 上一週';
    if (todayBtn) todayBtn.textContent = '本週';
    if (nextBtn) nextBtn.textContent = '下一週 ›';
    if (copyBtn) copyBtn.textContent = '複製本週公告';
  }

  function renderSundayTitle(calendarItems, bounds, calErr) {
    const banner = document.getElementById('weekSundayBanner');
    const textEl = document.getElementById('weekSundayText');
    if (!banner || !textEl) return;
    banner.classList.remove('is-normal', 'is-error');
    if (calErr) {
      banner.classList.add('is-error');
      textEl.textContent = '無法讀取聚會名稱';
      return;
    }
    const info = core.getWeekSundayTitle(calendarItems, bounds.end);
    if (!info.isSpecial) banner.classList.add('is-normal');
    textEl.textContent = info.text;
  }

  function renderSummary(data, errors) {
    const isDay = _viewMode === 'day';
    const periodWord = isDay ? '當日' : '本週';
    const { sermons, others } = core.splitCalendarBySermon(data.calendar);
    const serEl = document.getElementById('sumSermon');
    const serSub = document.getElementById('sumSermonSub');
    const calEl = document.getElementById('sumCal');
    const minEl = document.getElementById('sumMinistry');
    const minSub = document.getElementById('sumMinistrySub');
    const worEl = document.getElementById('sumWorship');
    const worSub = document.getElementById('sumWorshipSub');
    const grpEl = document.getElementById('sumGroup');
    const grpSub = document.getElementById('sumGroupSub');

    if (serEl) serEl.textContent = errors.calendar ? '讀取失敗' : `${sermons.length} 場`;
    if (serSub) {
      if (errors.calendar) serSub.textContent = '請稍後再試';
      else if (sermons.length === 0) serSub.textContent = `${periodWord}尚未登錄`;
      else {
        const firstTitle = (sermons[0].detailMap && sermons[0].detailMap['講題']) || sermons[0].title || '';
        serSub.textContent = firstTitle || '講題與經文';
      }
    }
    if (calEl) calEl.textContent = errors.calendar ? '讀取失敗' : `${others.length} 筆`;
    if (minEl) minEl.textContent = errors.ministry ? '讀取失敗' : `${data.ministry.scheduledCount} / ${data.ministry.total}`;
    if (minSub) minSub.textContent = errors.ministry ? '請稍後再試' : '已排班事工頁數';

    if (worEl) {
      if (errors.worship) worEl.textContent = '讀取失敗';
      else if (data.worship.length === 0) worEl.textContent = '未排定';
      else if (data.worship.some(w => w.isClosed)) worEl.textContent = '停開';
      else worEl.textContent = `${data.worship.length} 場`;
    }
    if (worSub) {
      if (errors.worship) worSub.textContent = '請稍後再試';
      else if (data.worship.length === 0) worSub.textContent = `${periodWord}無敬拜團資料`;
      else {
        const first = data.worship[0];
        const leader = (first.positions.find(p => p.role === '主領' || p.role === 'Leader') || {}).person || '';
        worSub.textContent = first.isClosed ? '聯合／暫停' : (leader ? `主領：${leader}` : (first.meetingCategory || '正常聚會'));
      }
    }

    if (grpEl) grpEl.textContent = errors.groups ? '讀取失敗' : `${data.groups.activeCount} / ${data.groups.total}`;
    if (grpSub) grpSub.textContent = errors.groups ? '請稍後再試' : (data.groups.attendedCount > 0 ? `已點名 ${data.groups.attendedCount} 組` : `${periodWord}有排定聚會`);
  }

  function renderSermons(items, err) {
    const periodWord = _viewMode === 'day' ? '當日' : '本週';
    const body = document.getElementById('sermonBody');
    const badge = document.getElementById('sermonBadge');
    if (badge) badge.textContent = err ? '錯誤' : `${items.length} 場`;
    if (!body) return;
    if (err) {
      body.innerHTML = `<div class="error-banner">無法讀取講道資訊：${esc(err)}</div>`;
      return;
    }
    if (items.length === 0) {
      body.innerHTML = `<div class="empty-state">${periodWord}尚未登錄講道資訊。</div>`;
      return;
    }
    body.innerHTML = `<div class="cal-list">${items.map(ev => `
      <article class="cal-item" style="--ev-color:${esc(ev.color || '#b88a1e')}">
        <div class="cal-meta">
          <span class="cal-date">${esc(core.formatDisplayDate(ev.date))}</span>
          <span class="type-pill">${esc(ev.icon)} ${esc(ev.typeName || ev.typeFullName)}</span>
        </div>
        <div class="cal-title">${esc(ev.title)}</div>
        ${ev.details.length > 0 ? `
          <div class="cal-details">
            ${ev.details.map(d => `<div class="cal-detail-row"><span class="cal-detail-key">${esc(d.label)}：</span><span>${esc(d.value)}</span></div>`).join('')}
          </div>
        ` : ''}
      </article>
    `).join('')}</div>`;
  }

  function renderCalendar(items, err) {
    const periodWord = _viewMode === 'day' ? '當日' : '本週';
    const body = document.getElementById('calendarBody');
    const badge = document.getElementById('calendarBadge');
    if (badge) badge.textContent = err ? '錯誤' : `${items.length} 筆`;
    if (!body) return;
    if (err) {
      body.innerHTML = `<div class="error-banner">無法讀取行事曆：${esc(err)}</div>`;
      return;
    }
    if (items.length === 0) {
      body.innerHTML = `<div class="empty-state">${periodWord}目前沒有登記的行事曆事項。</div>`;
      return;
    }
    body.innerHTML = `<div class="cal-list">${items.map(ev => `
      <article class="cal-item" style="--ev-color:${esc(ev.color)}">
        <div class="cal-meta">
          <span class="cal-date">${esc(core.formatDisplayDate(ev.date))}</span>
          <span class="type-pill">${esc(ev.icon)} ${esc(ev.typeFullName)}</span>
        </div>
        <div class="cal-title">${esc(ev.title)}</div>
        ${ev.details.length > 0 ? `
          <div class="cal-details">
            ${ev.details.map(d => `<div class="cal-detail-row"><span class="cal-detail-key">${esc(d.label)}：</span><span>${esc(d.value)}</span></div>`).join('')}
          </div>
        ` : ''}
      </article>
    `).join('')}</div>`;
  }

  function renderMinistry(summary, err) {
    const body = document.getElementById('ministryBody');
    const badge = document.getElementById('ministryBadge');
    if (badge) badge.textContent = err ? '錯誤' : `已排 ${summary.scheduledCount} / ${summary.total}`;
    if (!body) return;
    if (err) {
      body.innerHTML = `<div class="error-banner">無法讀取事工班表：${esc(err)}</div>`;
      return;
    }
    if (summary.items.length === 0) {
      body.innerHTML = '<div class="empty-state">目前沒有啟用中的事工型分頁。</div>';
      return;
    }
    body.innerHTML = `<div class="ministry-grid">${summary.items.map(item => `
      <article class="ministry-card ${item.hasSchedule ? '' : 'is-empty'}">
        <div class="ministry-head">
          <span class="ministry-name">${esc(item.pageName)}</span>
          <span class="status-chip ${item.hasSchedule ? 'ok' : 'muted'}">${item.hasSchedule ? '已排班' : '未排定'}</span>
        </div>
        ${item.hasSchedule ? item.rows.map(row => `
          <div class="ministry-row">
            <div class="ministry-date">${esc(core.formatDisplayDate(row.date))}</div>
            ${row.entries.map(e => `<div class="kv-line"><span class="kv-k">${esc(e.role)}</span><span class="kv-v">${esc(e.value)}</span></div>`).join('')}
          </div>
        `).join('') : `<div class="group-sub">${_viewMode === 'day' ? '當日' : '本週'}無排班資料</div>`}
      </article>
    `).join('')}</div>`;
  }

  function renderWorship(cards, err) {
    const periodWord = _viewMode === 'day' ? '當日' : '本週';
    const body = document.getElementById('worshipBody');
    const badge = document.getElementById('worshipBadge');
    if (badge) badge.textContent = err ? '錯誤' : `${cards.length} 場`;
    if (!body) return;
    if (err) {
      body.innerHTML = `<div class="error-banner">無法讀取敬拜團資料：${esc(err)}</div>`;
      return;
    }
    if (cards.length === 0) {
      body.innerHTML = `<div class="empty-state">${periodWord}尚未排定敬拜團服事表。</div>`;
      return;
    }
    body.innerHTML = `<div class="worship-list">${cards.map(w => `
      <article class="worship-card ${w.isClosed ? 'is-closed' : ''}">
        <div class="worship-head">
          <div class="group-name-wrap">
            <span class="cal-date">${esc(core.formatDisplayDate(w.date))}</span>
            <span class="group-name">${esc(w.meetingName || w.meetingCategory || '主日敬拜')}</span>
            ${w.meetingCategory && w.meetingName ? `<span class="type-pill">${esc(w.meetingCategory)}</span>` : ''}
          </div>
          <span class="status-chip ${w.isClosed ? 'warn' : 'ok'}">${esc(w.isClosed ? '停開' : (w.status || '正常'))}</span>
        </div>
        ${(w.preacher || w.topic || w.scripture || w.songs) ? `
          <div class="worship-meta">
            ${w.preacher ? `<span><strong>講員：</strong>${esc(w.preacher)}</span>` : ''}
            ${w.topic ? `<span><strong>講題：</strong>${esc(w.topic)}</span>` : ''}
            ${w.scripture ? `<span><strong>經文：</strong>${esc(w.scripture)}</span>` : ''}
            ${w.songs ? `<span><strong>詩歌：</strong>${esc(w.songs)}</span>` : ''}
          </div>
        ` : ''}
        ${w.isClosed
          ? '<div class="group-sub">本週華語敬拜團停開（詳見聯合禮拜公告）。</div>'
          : (w.positions.length > 0
            ? `<div class="worship-pos-grid">${w.positions.map(p => `
                <div class="pos-chip">
                  <span class="pos-role">${esc(p.role)}</span>
                  <span class="pos-person">${esc(p.person)}</span>
                </div>
              `).join('')}</div>`
            : '<div class="group-sub">本週尚未填入服事崗位人員。</div>')}
      </article>
    `).join('')}</div>`;
  }

  function renderGroups(summary, err) {
    const body = document.getElementById('groupsBody');
    const badge = document.getElementById('groupsBadge');
    if (badge) badge.textContent = err ? '錯誤' : `有聚會 ${summary.activeCount} / ${summary.total}`;
    if (!body) return;
    if (err) {
      body.innerHTML = `<div class="error-banner">無法讀取小組狀態：${esc(err)}</div>`;
      return;
    }

    const filtered = summary.items.filter(item => {
      if (_groupFilter === 'meeting') return item.hasMeeting;
      if (_groupFilter === 'none') return !item.hasMeeting;
      return true;
    });

    const filterHtml = `
      <div class="group-filter-row" role="group" aria-label="小組篩選">
        <button type="button" class="filter-chip ${_groupFilter === 'all' ? 'active' : ''}" data-gfilter="all">全部（${summary.total}）</button>
        <button type="button" class="filter-chip ${_groupFilter === 'meeting' ? 'active' : ''}" data-gfilter="meeting">有聚會（${summary.activeCount}）</button>
        <button type="button" class="filter-chip ${_groupFilter === 'none' ? 'active' : ''}" data-gfilter="none">無排定（${summary.total - summary.activeCount}）</button>
      </div>
    `;

    const cardsHtml = filtered.length === 0
      ? '<div class="empty-state">此篩選條件下沒有小組。</div>'
      : `<div class="group-grid">${filtered.map(g => `
          <article class="group-card ${g.isFellowship ? 'is-fellowship' : ''} ${g.hasMeeting ? '' : 'no-meeting'}">
            <div class="group-head">
              <div class="group-name-wrap">
                <span class="group-name">${esc(g.groupName)}</span>
                ${g.isFellowship ? '<span class="status-chip fellowship">團契</span>' : ''}
              </div>
              <div class="group-badges">
                ${g.hasAttendance ? '<span class="status-chip ok">✓ 已點名</span>' : ''}
                <span class="status-chip ${g.hasMeeting ? 'ok' : 'muted'}">${g.hasMeeting ? '有聚會' : '無排定'}</span>
              </div>
            </div>
            ${g.hasMeeting ? g.meetings.map(m => `
              <div class="group-meeting-box">
                <div class="ministry-date">${esc(core.formatDisplayDate(m.date))}${m.timeText ? ` · 🕒 ${esc(m.timeText)}` : ''}</div>
                <div class="group-topic">${esc(m.topic)}</div>
                ${m.location ? `<div class="group-sub">📍 ${esc(m.location)}</div>` : ''}
                ${m.scripture ? `<div class="group-sub">📖 ${esc(m.scripture)}</div>` : ''}
                ${m.duties.length > 0 ? `<div class="group-sub">${m.duties.map(d => `${esc(d.role)}：${esc(d.value)}`).join(' · ')}</div>` : ''}
              </div>
            `).join('') : `
              <div class="group-sub">${_viewMode === 'day' ? '當日' : '本週'}無排定聚會紀錄${g.fixedTimeHint ? `<br>平常時段：${esc(g.fixedTimeHint)}` : ''}</div>
            `}
          </article>
        `).join('')}</div>`;

    body.innerHTML = filterHtml + cardsHtml;
    body.querySelectorAll('[data-gfilter]').forEach(btn => {
      btn.addEventListener('click', () => {
        _groupFilter = btn.getAttribute('data-gfilter') || 'all';
        renderGroups(summary, null);
      });
    });
  }

  function hasAllErrors(errs) {
    return Boolean(errs && errs.calendar && errs.ministry && errs.worship && errs.groups);
  }

  function hasAnyError(errs) {
    return Boolean(errs && (errs.calendar || errs.ministry || errs.worship || errs.groups));
  }

  function updateCopyButtonState() {
    const btn = document.getElementById('btnCopyDigest');
    if (!btn) return;
    if (_copyResetTimer) {
      clearTimeout(_copyResetTimer);
      _copyResetTimer = null;
    }
    btn.classList.remove('copied');

    const periodWord = (_viewMode === 'day' && _selectedDate) ? '當日' : '本週';
    const baseLabel = `複製${periodWord}公告`;

    if (_isLoading) {
      btn.disabled = true;
      btn.setAttribute('aria-disabled', 'true');
      btn.textContent = '載入中…';
      btn.title = `資料載入完成後即可複製${periodWord}公告`;
      return;
    }
    if (!_lastData || !_lastBounds || hasAllErrors(_lastErrors)) {
      btn.disabled = true;
      btn.setAttribute('aria-disabled', 'true');
      btn.textContent = baseLabel;
      btn.title = `目前無法取得${periodWord}完整資料，請稍後再試`;
      return;
    }
    btn.disabled = false;
    btn.removeAttribute('aria-disabled');
    if (hasAnyError(_lastErrors)) {
      btn.textContent = `${baseLabel}（含錯誤）`;
      btn.title = '部分區塊讀取失敗，複製內容會標示「讀取失敗」而非「尚未排定」';
    } else {
      btn.textContent = baseLabel;
      btn.title = `複製${periodWord}公告純文字`;
    }
  }

  async function loadBoardRange(weekBounds, options) {
    const seq = ++_requestSeq;
    const isDay = Boolean(options && options.mode === 'day' && options.selectedDate);
    const targetDate = isDay ? options.selectedDate : null;
    const queryBounds = isDay ? { start: targetDate, end: targetDate } : weekBounds;
    const periodWord = isDay ? '當日' : '本週';

    _isLoading = true;
    _lastData = null;
    _lastBounds = null;
    _lastErrors = null;
    _lastWeekCalendar = [];
    updateCopyButtonState();

    _viewMode = isDay ? 'day' : 'week';
    _selectedDate = targetDate;
    _currentBounds = weekBounds;
    syncCalendarMonthTo(isDay ? targetDate : weekBounds.start);

    renderHeader(weekBounds);
    if (_calendarExpanded) {
      renderMonthCalendar();
      ensureMonthIndicators(_calMonth.year, _calMonth.month);
    }

    if (options && options.scrollOnMobile && window.innerWidth <= 780) {
      const summaryEl = document.getElementById('boardSummary');
      if (summaryEl && typeof summaryEl.scrollIntoView === 'function') {
        summaryEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }

    const loadingHtml = `<div class="empty-state">讀取${periodWord}資料中…</div>`;
    ['sermonBody', 'calendarBody', 'ministryBody', 'worshipBody', 'groupsBody'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = loadingHtml;
    });

    let sb;
    try {
      sb = getClient();
    } catch (err) {
      const rawMsg = err.message || '連線初始化失敗';
      const msg = esc(rawMsg);
      _isLoading = false;
      _lastData = null;
      _lastBounds = null;
      _lastErrors = { calendar: rawMsg, ministry: rawMsg, worship: rawMsg, groups: rawMsg };
      updateCopyButtonState();
      renderSundayTitle([], weekBounds, rawMsg);
      ['sermonBody', 'calendarBody', 'ministryBody', 'worshipBody', 'groupsBody'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.innerHTML = `<div class="error-banner">${msg}</div>`;
      });
      return;
    }

    const [calRes, minRes, worRes, grpRes, grpViewRes] = await Promise.allSettled([
      fetchCalendar(sb, weekBounds),
      fetchMinistryData(sb, queryBounds),
      fetchWorship(sb, queryBounds),
      fetchGroupsMeta(sb, queryBounds),
      fetchGroupSchedulesFromView(sb, queryBounds)
    ]);

    if (seq !== _requestSeq) return;

    const groupViewRows = grpViewRes.status === 'fulfilled' ? grpViewRes.value : null;
    const usingGroupView = Array.isArray(groupViewRows);
    const errors = {
      calendar: calRes.status === 'rejected' ? (calRes.reason && calRes.reason.message || '查詢失敗') : null,
      ministry: minRes.status === 'rejected' ? (minRes.reason && minRes.reason.message || '查詢失敗') : null,
      worship: worRes.status === 'rejected' ? (worRes.reason && worRes.reason.message || '查詢失敗') : null,
      groups: grpRes.status === 'rejected'
        ? (grpRes.reason && grpRes.reason.message || '查詢失敗')
        : (grpViewRes.status === 'rejected'
          ? (grpViewRes.reason && grpViewRes.reason.message || '聚會檢視讀取失敗')
          : (!usingGroupView && minRes.status === 'rejected' ? '事工排班讀取失敗' : null))
    };

    const calendarData = calRes.status === 'fulfilled' ? calRes.value : { weekEvents: [], groupSermonPool: [] };
    const weekCalendarItems = calendarData.weekEvents || [];
    const groupSermonPool = calendarData.groupSermonPool || [];
    const calendarItems = isDay
      ? weekCalendarItems.filter(ev => ev.date === targetDate)
      : weekCalendarItems;
    const ministryRaw = minRes.status === 'fulfilled' ? minRes.value : { pages: [], fields: [], schedules: [] };
    const worshipCards = worRes.status === 'fulfilled' ? worRes.value : [];
    const groupsRaw = grpRes.status === 'fulfilled' ? grpRes.value : { groups: [], attendanceRecords: [] };
    const effectiveGroupSchedules = usingGroupView ? groupViewRows : ministryRaw.schedules;

    const ministrySummary = core.buildMinistrySections(
      ministryRaw.pages, ministryRaw.fields, ministryRaw.schedules, queryBounds.start, queryBounds.end
    );
    const groupsSummary = core.buildGroupStatuses(
      groupsRaw.groups, ministryRaw.pages, effectiveGroupSchedules, groupsRaw.attendanceRecords,
      groupSermonPool, window.GROUP_MEETING_TIMES || null, queryBounds.start, queryBounds.end
    );

    _isLoading = false;
    _lastBounds = weekBounds;
    _lastMode = isDay ? 'day' : 'week';
    _lastSelectedDate = targetDate;
    _lastErrors = errors;
    _lastWeekCalendar = weekCalendarItems;
    _lastData = { calendar: calendarItems, ministry: ministrySummary, worship: worshipCards, groups: groupsSummary };
    updateCopyButtonState();

    const { sermons, others } = core.splitCalendarBySermon(calendarItems);
    renderSundayTitle(weekCalendarItems, weekBounds, errors.calendar);
    renderSummary(_lastData, errors);
    renderSermons(sermons, errors.calendar);
    renderCalendar(others, errors.calendar);
    renderMinistry(ministrySummary, errors.ministry);
    renderWorship(worshipCards, errors.worship);
    renderGroups(groupsSummary, errors.groups);

    const updatedEl = document.getElementById('lastUpdatedText');
    if (updatedEl) {
      const now = new Date();
      updatedEl.textContent = `更新時間：${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    }
  }

  function loadWeek(bounds) {
    return loadBoardRange(bounds, { mode: 'week' });
  }

  function loadDay(ymd, opts) {
    const clean = core.formatYMD(core.parseYMD(ymd) || new Date());
    return loadBoardRange(core.getWeekBounds(clean), {
      mode: 'day',
      selectedDate: clean,
      scrollOnMobile: Boolean(opts && opts.scrollOnMobile)
    });
  }

  async function copyDigest(btn) {
    if (_isLoading || !_lastData || !_lastBounds || hasAllErrors(_lastErrors)) return;
    if (_lastBounds.start !== _currentBounds.start || _lastBounds.end !== _currentBounds.end) return;
    if (_lastMode !== _viewMode || _lastSelectedDate !== _selectedDate) return;
    const isDay = _viewMode === 'day' && Boolean(_selectedDate);
    const text = core.buildPlainTextDigest(_lastBounds, _lastData, _lastErrors, {
      mode: _viewMode,
      selectedDate: _selectedDate,
      weekCalendar: _lastWeekCalendar
    });
    try {
      await navigator.clipboard.writeText(text);
    } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    if (btn) {
      if (_copyResetTimer) clearTimeout(_copyResetTimer);
      btn.textContent = isDay ? '✓ 已複製當日公告' : '✓ 已複製本週公告';
      btn.classList.add('copied');
      _copyResetTimer = setTimeout(() => {
        _copyResetTimer = null;
        updateCopyButtonState();
      }, 1600);
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const params = new URLSearchParams(window.location.search);
    const qDay = params.get('day');
    const qWeek = params.get('date');

    document.getElementById('btnPrevWeek').addEventListener('click', () => {
      if (_viewMode === 'day' && _selectedDate) loadDay(core.shiftDay(_selectedDate, -1));
      else loadWeek(core.shiftWeek(_currentBounds.start, -1));
    });
    document.getElementById('btnThisWeek').addEventListener('click', () => {
      if (_viewMode === 'day') loadDay(_todayYmd);
      else loadWeek(core.getWeekBounds(new Date()));
    });
    document.getElementById('btnNextWeek').addEventListener('click', () => {
      if (_viewMode === 'day' && _selectedDate) loadDay(core.shiftDay(_selectedDate, 1));
      else loadWeek(core.shiftWeek(_currentBounds.start, 1));
    });
    document.getElementById('btnCopyDigest').addEventListener('click', (e) => copyDigest(e.currentTarget));
    document.getElementById('weekDatePicker').addEventListener('change', (e) => {
      if (!e.target.value) return;
      if (_viewMode === 'day') loadDay(e.target.value);
      else loadWeek(core.getWeekBounds(e.target.value));
    });

    document.getElementById('btnModeWeek').addEventListener('click', () => loadWeek(_currentBounds));
    document.getElementById('btnModeDay').addEventListener('click', () => {
      const target = _selectedDate || ((_todayYmd >= _currentBounds.start && _todayYmd <= _currentBounds.end) ? _todayYmd : _currentBounds.end);
      loadDay(target);
    });
    document.getElementById('btnViewActiveWeek').addEventListener('click', () => loadWeek(_currentBounds));

    const calPanel = document.getElementById('monthCalendarPanel');
    const toggleBtn = document.getElementById('btnToggleCalendar');
    if (toggleBtn && calPanel) {
      toggleBtn.addEventListener('click', () => {
        _calendarExpanded = !_calendarExpanded;
        calPanel.hidden = !_calendarExpanded;
        toggleBtn.setAttribute('aria-expanded', _calendarExpanded ? 'true' : 'false');
        toggleBtn.textContent = _calendarExpanded ? '收合月曆' : '展開月曆';
        if (_calendarExpanded) {
          renderMonthCalendar();
          ensureMonthIndicators(_calMonth.year, _calMonth.month);
        }
      });
    }

    document.getElementById('btnPrevMonth').addEventListener('click', () => {
      const next = core.shiftMonth(_calMonth.year, _calMonth.month, -1);
      _calMonth = { year: next.year, month: next.month };
      renderMonthCalendar();
      ensureMonthIndicators(_calMonth.year, _calMonth.month);
    });
    document.getElementById('btnThisMonth').addEventListener('click', () => {
      const now = new Date();
      _calMonth = { year: now.getFullYear(), month: now.getMonth() + 1 };
      renderMonthCalendar();
      ensureMonthIndicators(_calMonth.year, _calMonth.month);
    });
    document.getElementById('btnNextMonth').addEventListener('click', () => {
      const next = core.shiftMonth(_calMonth.year, _calMonth.month, 1);
      _calMonth = { year: next.year, month: next.month };
      renderMonthCalendar();
      ensureMonthIndicators(_calMonth.year, _calMonth.month);
    });

    if (qDay && core.parseYMD(qDay)) {
      loadDay(qDay);
    } else {
      const initialBounds = qWeek ? core.getWeekBounds(qWeek) : core.getWeekBounds(new Date());
      loadWeek(initialBounds);
    }
  });
})();
