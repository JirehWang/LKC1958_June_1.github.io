(function() {
  const core = window.ChurchBoardCore;
  const esc = core.escapeHtml;

  let _supabase = null;
  let _currentBounds = core.getWeekBounds(new Date());
  let _groupFilter = 'all';
  let _lastData = null;
  let _lastBounds = null;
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

  async function fetchCalendar(sb, bounds) {
    // 涵蓋前一主日（bounds.start 前一天），供小組聚會「套用講道」使用；
    // 本週佈告欄的講道資訊、行事曆事項與當週主日仍嚴格只取 [bounds.start, bounds.end]。
    const prevSunday = core.getPreviousSundayYmd(bounds.start) || bounds.start;
    const [typesRes, fieldsRes, eventsRes] = await Promise.all([
      sb.from('calendar_types').select('type_id,parent_type_id,name,icon,color,hidden'),
      sb.from('calendar_fields').select('field_id,type_id,name'),
      sb.from('calendar_events')
        .select('event_id,type_id,date,title,field_values')
        .gte('date', prevSunday)
        .lte('date', bounds.end)
        .order('date', { ascending: true })
    ]);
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
      weekEvents: allEvents.filter(ev => core.isInRange(ev.date, bounds.start, bounds.end)),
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
    if (rangeEl) rangeEl.textContent = bounds.label;
    if (picker) picker.value = bounds.start;

    const todayBounds = core.getWeekBounds(new Date());
    if (tagEl) {
      if (bounds.start === todayBounds.start) tagEl.textContent = '本週（週一至週日）';
      else if (bounds.start > todayBounds.start) tagEl.textContent = '未來週次（週一至週日）';
      else tagEl.textContent = '歷史週次（週一至週日）';
    }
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
      else if (sermons.length === 0) serSub.textContent = '本週尚未登錄';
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
      else if (data.worship.length === 0) worSub.textContent = '本週無敬拜團資料';
      else {
        const first = data.worship[0];
        const leader = (first.positions.find(p => p.role === '主領' || p.role === 'Leader') || {}).person || '';
        worSub.textContent = first.isClosed ? '聯合／暫停' : (leader ? `主領：${leader}` : (first.meetingCategory || '正常聚會'));
      }
    }

    if (grpEl) grpEl.textContent = errors.groups ? '讀取失敗' : `${data.groups.activeCount} / ${data.groups.total}`;
    if (grpSub) grpSub.textContent = errors.groups ? '請稍後再試' : (data.groups.attendedCount > 0 ? `已點名 ${data.groups.attendedCount} 組` : '本週有排定聚會');
  }

  function renderSermons(items, err) {
    const body = document.getElementById('sermonBody');
    const badge = document.getElementById('sermonBadge');
    if (badge) badge.textContent = err ? '錯誤' : `${items.length} 場`;
    if (!body) return;
    if (err) {
      body.innerHTML = `<div class="error-banner">無法讀取講道資訊：${esc(err)}</div>`;
      return;
    }
    if (items.length === 0) {
      body.innerHTML = '<div class="empty-state">本週尚未登錄講道資訊。</div>';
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
    const body = document.getElementById('calendarBody');
    const badge = document.getElementById('calendarBadge');
    if (badge) badge.textContent = err ? '錯誤' : `${items.length} 筆`;
    if (!body) return;
    if (err) {
      body.innerHTML = `<div class="error-banner">無法讀取行事曆：${esc(err)}</div>`;
      return;
    }
    if (items.length === 0) {
      body.innerHTML = '<div class="empty-state">本週目前沒有登記的行事曆事項。</div>';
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
        `).join('') : '<div class="group-sub">本週無排班資料</div>'}
      </article>
    `).join('')}</div>`;
  }

  function renderWorship(cards, err) {
    const body = document.getElementById('worshipBody');
    const badge = document.getElementById('worshipBadge');
    if (badge) badge.textContent = err ? '錯誤' : `${cards.length} 場`;
    if (!body) return;
    if (err) {
      body.innerHTML = `<div class="error-banner">無法讀取敬拜團資料：${esc(err)}</div>`;
      return;
    }
    if (cards.length === 0) {
      body.innerHTML = '<div class="empty-state">本週尚未排定敬拜團服事表。</div>';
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
              <div class="group-sub">本週無排定聚會紀錄${g.fixedTimeHint ? `<br>平常時段：${esc(g.fixedTimeHint)}` : ''}</div>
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

    if (_isLoading) {
      btn.disabled = true;
      btn.setAttribute('aria-disabled', 'true');
      btn.textContent = '載入中…';
      btn.title = '資料載入完成後即可複製本週公告';
      return;
    }
    if (!_lastData || !_lastBounds || hasAllErrors(_lastErrors)) {
      btn.disabled = true;
      btn.setAttribute('aria-disabled', 'true');
      btn.textContent = '複製本週公告';
      btn.title = '目前無法取得本週完整資料，請稍後再試';
      return;
    }
    btn.disabled = false;
    btn.removeAttribute('aria-disabled');
    if (hasAnyError(_lastErrors)) {
      btn.textContent = '複製本週公告（含錯誤）';
      btn.title = '部分區塊讀取失敗，複製內容會標示「讀取失敗」而非「尚未排定」';
    } else {
      btn.textContent = '複製本週公告';
      btn.title = '複製本週公告純文字';
    }
  }

  async function loadWeek(bounds) {
    const seq = ++_requestSeq;
    _currentBounds = bounds;
    _isLoading = true;
    _lastData = null;
    _lastBounds = null;
    _lastErrors = null;
    updateCopyButtonState();
    renderHeader(bounds);

    const loadingHtml = '<div class="empty-state">讀取本週資料中…</div>';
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
      renderSundayTitle([], bounds, rawMsg);
      ['sermonBody', 'calendarBody', 'ministryBody', 'worshipBody', 'groupsBody'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.innerHTML = `<div class="error-banner">${msg}</div>`;
      });
      return;
    }

    const [calRes, minRes, worRes, grpRes, grpViewRes] = await Promise.allSettled([
      fetchCalendar(sb, bounds),
      fetchMinistryData(sb, bounds),
      fetchWorship(sb, bounds),
      fetchGroupsMeta(sb, bounds),
      fetchGroupSchedulesFromView(sb, bounds)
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
    const calendarItems = calendarData.weekEvents || [];
    const groupSermonPool = calendarData.groupSermonPool || [];
    const ministryRaw = minRes.status === 'fulfilled' ? minRes.value : { pages: [], fields: [], schedules: [] };
    const worshipCards = worRes.status === 'fulfilled' ? worRes.value : [];
    const groupsRaw = grpRes.status === 'fulfilled' ? grpRes.value : { groups: [], attendanceRecords: [] };
    const effectiveGroupSchedules = usingGroupView ? groupViewRows : ministryRaw.schedules;

    const ministrySummary = core.buildMinistrySections(
      ministryRaw.pages, ministryRaw.fields, ministryRaw.schedules, bounds.start, bounds.end
    );
    const groupsSummary = core.buildGroupStatuses(
      groupsRaw.groups, ministryRaw.pages, effectiveGroupSchedules, groupsRaw.attendanceRecords,
      groupSermonPool, window.GROUP_MEETING_TIMES || null, bounds.start, bounds.end
    );

    _isLoading = false;
    _lastBounds = bounds;
    _lastErrors = errors;
    _lastData = { calendar: calendarItems, ministry: ministrySummary, worship: worshipCards, groups: groupsSummary };
    updateCopyButtonState();

    const { sermons, others } = core.splitCalendarBySermon(calendarItems);
    renderSundayTitle(calendarItems, bounds, errors.calendar);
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

  async function copyDigest(btn) {
    if (_isLoading || !_lastData || !_lastBounds || hasAllErrors(_lastErrors)) return;
    if (_lastBounds.start !== _currentBounds.start || _lastBounds.end !== _currentBounds.end) return;
    const text = core.buildPlainTextDigest(_lastBounds, _lastData, _lastErrors);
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
      btn.textContent = '✓ 已複製本週公告';
      btn.classList.add('copied');
      _copyResetTimer = setTimeout(() => {
        _copyResetTimer = null;
        updateCopyButtonState();
      }, 1600);
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const qWeek = new URLSearchParams(window.location.search).get('date');
    const initialBounds = qWeek ? core.getWeekBounds(qWeek) : core.getWeekBounds(new Date());

    document.getElementById('btnPrevWeek').addEventListener('click', () => loadWeek(core.shiftWeek(_currentBounds.start, -1)));
    document.getElementById('btnThisWeek').addEventListener('click', () => loadWeek(core.getWeekBounds(new Date())));
    document.getElementById('btnNextWeek').addEventListener('click', () => loadWeek(core.shiftWeek(_currentBounds.start, 1)));
    document.getElementById('btnCopyDigest').addEventListener('click', (e) => copyDigest(e.currentTarget));
    document.getElementById('weekDatePicker').addEventListener('change', (e) => {
      if (e.target.value) loadWeek(core.getWeekBounds(e.target.value));
    });

    loadWeek(initialBounds);
  });
})();
