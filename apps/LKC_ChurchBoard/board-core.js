// 教會佈告欄核心純函式（週一～週日計算、資料聚合與 XSS 防護）
(function(root) {
  const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

  function escapeHtml(value) {
    return String(value === null || value === undefined ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function parseYMD(value) {
    const m = String(value || '').trim().match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (!m) return null;
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    const dt = new Date(y, mo - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
    return dt;
  }

  function formatYMD(dateObj) {
    const d = dateObj instanceof Date ? dateObj : parseYMD(dateObj);
    if (!d) return '';
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function formatDisplayDate(ymd) {
    const d = parseYMD(ymd);
    if (!d) return String(ymd || '');
    return `${d.getMonth() + 1}/${d.getDate()}（${WEEKDAYS[d.getDay()]}）`;
  }

  function formatRangeLabel(startYmd, endYmd) {
    const s = parseYMD(startYmd);
    const e = parseYMD(endYmd);
    if (!s || !e) return '';
    const sameYear = s.getFullYear() === e.getFullYear();
    const sStr = `${s.getFullYear()}/${String(s.getMonth() + 1).padStart(2, '0')}/${String(s.getDate()).padStart(2, '0')}（一）`;
    const eStr = sameYear
      ? `${String(e.getMonth() + 1).padStart(2, '0')}/${String(e.getDate()).padStart(2, '0')}（日）`
      : `${e.getFullYear()}/${String(e.getMonth() + 1).padStart(2, '0')}/${String(e.getDate()).padStart(2, '0')}（日）`;
    return `${sStr} — ${eStr}`;
  }

  // 以週一為起始、週日為結束（若傳入週日，則屬於該週日結束的那一週）
  function getWeekBounds(input) {
    const base = input instanceof Date
      ? new Date(input.getFullYear(), input.getMonth(), input.getDate())
      : (parseYMD(input) || (() => {
          const now = new Date();
          return new Date(now.getFullYear(), now.getMonth(), now.getDate());
        })());
    const dow = base.getDay(); // 0=日, 1=一, ..., 6=六
    const diffToMonday = dow === 0 ? -6 : 1 - dow;
    const monday = new Date(base.getFullYear(), base.getMonth(), base.getDate() + diffToMonday);
    const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
    const days = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
      days.push(formatYMD(d));
    }
    const start = formatYMD(monday);
    const end = formatYMD(sunday);
    return { start, end, days, label: formatRangeLabel(start, end) };
  }

  function shiftWeek(dateOrYmd, deltaWeeks) {
    const bounds = getWeekBounds(dateOrYmd);
    const monday = parseYMD(bounds.start);
    const shifted = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + (deltaWeeks * 7));
    return getWeekBounds(shifted);
  }

  function shiftDay(ymd, deltaDays) {
    const dt = parseYMD(ymd) || new Date();
    const shifted = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + deltaDays);
    return formatYMD(shifted);
  }

  function formatSingleDayLabel(ymd) {
    const d = parseYMD(ymd);
    if (!d) return String(ymd || '');
    return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}（${WEEKDAYS[d.getDay()]}）`;
  }

  // 月曆範圍（1-indexed month，週一為起始、週日為結束）
  function getMonthBounds(year, month) {
    const y = Number(year);
    const m = Number(month);
    const first = new Date(y, m - 1, 1);
    const last = new Date(y, m, 0);
    const firstDow = first.getDay();
    const leadDays = firstDow === 0 ? 6 : firstDow - 1;
    const gridStartDate = new Date(y, m - 1, 1 - leadDays);
    const lastDow = last.getDay();
    const trailDays = lastDow === 0 ? 0 : 7 - lastDow;
    const gridEndDate = new Date(y, m - 1, last.getDate() + trailDays);
    return {
      year: first.getFullYear(),
      month: first.getMonth() + 1,
      firstDay: formatYMD(first),
      lastDay: formatYMD(last),
      gridStart: formatYMD(gridStartDate),
      gridEnd: formatYMD(gridEndDate),
      label: `${first.getFullYear()} 年 ${first.getMonth() + 1} 月`
    };
  }

  function shiftMonth(year, month, deltaMonths) {
    const dt = new Date(Number(year), Number(month) - 1 + Number(deltaMonths), 1);
    return getMonthBounds(dt.getFullYear(), dt.getMonth() + 1);
  }

  function buildDayIndicatorsMap(calendarItems, ministrySchedules, worshipRows, groupPageNames, attendanceRecords) {
    const map = {};
    const groupSet = new Set(groupPageNames || []);
    const ensure = (ymd) => {
      const key = String(ymd || '').slice(0, 10);
      if (!key) return null;
      if (!map[key]) {
        map[key] = {
          hasSermon: false,
          hasSpecial: false,
          hasCalendar: false,
          hasMinistry: false,
          hasWorship: false,
          hasGroup: false,
          count: 0
        };
      }
      return map[key];
    };

    (calendarItems || []).forEach(ev => {
      if (ev && ev.showOnBoard === false) return;
      const slot = ensure(ev && ev.date);
      if (!slot) return;
      if (ev.isSermon) slot.hasSermon = true;
      else if (ev.typeName === '聚會名稱' || ev.typeFullName === '聚會名稱') slot.hasSpecial = true;
      else slot.hasCalendar = true;
      slot.count += 1;
    });

    (ministrySchedules || []).forEach(s => {
      if (!s || !s.date) return;
      const a = s.assignments;
      const hasVal = a && typeof a === 'object' && Object.entries(a).some(([k, v]) => {
        if (k === '日期' || k === '聚會名稱' || k === '聚會類別') return false;
        const txt = String(v || '').trim();
        return Boolean(txt && txt !== '-');
      });
      if (!hasVal) return;
      const slot = ensure(s.date);
      if (!slot) return;
      if (groupSet.has(s.page_name)) slot.hasGroup = true;
      else slot.hasMinistry = true;
      slot.count += 1;
    });

    (worshipRows || []).forEach(w => {
      const slot = ensure(w && w.date);
      if (!slot) return;
      slot.hasWorship = true;
      slot.count += 1;
    });

    (attendanceRecords || []).forEach(r => {
      const slot = ensure(r && r.date);
      if (!slot) return;
      slot.hasGroup = true;
      slot.count += 1;
    });

    return map;
  }

  function buildMonthGrid(year, month, selectedDate, activeWeekBounds, indicatorsMap, todayYmd) {
    const bounds = getMonthBounds(year, month);
    const startDt = parseYMD(bounds.gridStart);
    const endDt = parseYMD(bounds.gridEnd);
    const cells = [];
    const cur = new Date(startDt.getFullYear(), startDt.getMonth(), startDt.getDate());
    while (cur <= endDt) {
      const ymd = formatYMD(cur);
      const info = (indicatorsMap && indicatorsMap[ymd]) || null;
      const dots = [];
      if (info) {
        if (info.hasSermon || info.hasSpecial) dots.push('sermon');
        if (info.hasCalendar) dots.push('calendar');
        if (info.hasMinistry || info.hasWorship) dots.push('service');
        if (info.hasGroup) dots.push('group');
      }
      cells.push({
        ymd,
        day: cur.getDate(),
        inMonth: cur.getMonth() + 1 === bounds.month && cur.getFullYear() === bounds.year,
        isToday: Boolean(todayYmd && ymd === todayYmd),
        isSelected: Boolean(selectedDate && ymd === selectedDate),
        isInActiveWeek: Boolean(activeWeekBounds && ymd >= activeWeekBounds.start && ymd <= activeWeekBounds.end),
        weekday: cur.getDay(),
        dots,
        info
      });
      cur.setDate(cur.getDate() + 1);
    }
    return { bounds, cells };
  }

  function isInRange(ymd, start, end) {
    const s = String(ymd || '').slice(0, 10);
    return Boolean(s && s >= start && s <= end);
  }

  function parseNullableBoolean(value) {
    if (value === true || value === false) return value;
    if (value === null || value === undefined || value === '') return null;
    const str = String(value).trim().toLowerCase();
    if (str === 'true' || str === '1') return true;
    if (str === 'false' || str === '0') return false;
    return null;
  }

  function resolveCalendarBoardVisibility(eventRow, typeRow, parentTypeRow) {
    const rawEvent = eventRow && (Object.prototype.hasOwnProperty.call(eventRow, 'show_on_board') ? eventRow.show_on_board : eventRow.showOnBoard);
    const rawType = typeRow && (Object.prototype.hasOwnProperty.call(typeRow, 'show_on_board') ? typeRow.show_on_board : typeRow.showOnBoard);
    const rawParent = parentTypeRow && (Object.prototype.hasOwnProperty.call(parentTypeRow, 'show_on_board') ? parentTypeRow.show_on_board : parentTypeRow.showOnBoard);

    const eventVal = parseNullableBoolean(rawEvent);
    if (eventVal !== null) return eventVal;
    const typeVal = parseNullableBoolean(rawType);
    if (typeVal !== null) return typeVal;
    const parentVal = parseNullableBoolean(rawParent);
    if (parentVal !== null) return parentVal;
    return true;
  }

  function normalizeCalendarEvents(events, types, fields, values, start, end) {
    const typeById = new Map();
    (types || []).forEach(t => { if (t && t.type_id) typeById.set(t.type_id, t); });

    const fieldById = new Map();
    (fields || []).forEach(f => { if (f && f.field_id && f.name) fieldById.set(f.field_id, f.name); });

    const valuesByEvent = new Map();
    (values || []).forEach(v => {
      if (!v || !v.event_id) return;
      if (!valuesByEvent.has(v.event_id)) valuesByEvent.set(v.event_id, {});
      const fName = fieldById.get(v.field_id);
      if (fName) valuesByEvent.get(v.event_id)[fName] = String(v.value || '').trim();
    });

    return (events || [])
      .filter(e => e && isInRange(e.date, start, end))
      .map(e => {
        const type = typeById.get(e.type_id) || {};
        const parent = type.parent_type_id ? (typeById.get(type.parent_type_id) || null) : null;
        const typeName = type.name || '';
        const typeFullName = parent ? `${parent.name} · ${typeName}` : typeName;
        const detailMap = Object.assign({}, valuesByEvent.get(e.event_id) || {});
        if (e.field_values && typeof e.field_values === 'object') {
          Object.entries(e.field_values).forEach(([fid, val]) => {
            const fName = fieldById.get(fid);
            const txt = String(val || '').trim();
            if (fName && txt && !detailMap[fName]) detailMap[fName] = txt;
          });
        }
        const details = Object.entries(detailMap)
          .filter(([k, v]) => v && !(k === '聚會名稱' && v === e.title))
          .map(([label, value]) => ({ label, value }));

        return {
          eventId: e.event_id,
          date: String(e.date).slice(0, 10),
          title: String(e.title || typeName || '教會事項').trim(),
          typeName,
          typeFullName: typeFullName || '一般事項',
          icon: type.icon || (parent && parent.icon) || '📌',
          color: type.color || (parent && parent.color) || '#059669',
          isSermon: Boolean(parent && String(parent.name || '').includes('講道')),
          showOnBoard: resolveCalendarBoardVisibility(e, type, parent),
          detailMap,
          details
        };
      })
      .sort((a, b) => a.date.localeCompare(b.date) || (a.isSermon ? 1 : 0) - (b.isSermon ? 1 : 0) || a.title.localeCompare(b.title));
  }

  function buildMinistrySections(pages, fields, schedules, start, end) {
    const ministryPages = (pages || [])
      .filter(p => p && p.template_type === 'ministry' && p.status !== '停用' && p.status !== '隱藏')
      .sort((a, b) => a.page_name.localeCompare(b.page_name, 'zh-Hant'));

    const enabledFieldsByPage = new Map();
    (fields || []).forEach(f => {
      if (!f || !f.page_name || f.enabled === false) return;
      if (!enabledFieldsByPage.has(f.page_name)) enabledFieldsByPage.set(f.page_name, []);
      enabledFieldsByPage.get(f.page_name).push({
        name: f.field_name,
        sortOrder: Number(f.sort_order) || 0
      });
    });
    enabledFieldsByPage.forEach(list => list.sort((a, b) => a.sortOrder - b.sortOrder));

    const schedByPage = new Map();
    (schedules || []).forEach(s => {
      if (!s || !isInRange(s.date, start, end)) return;
      if (!schedByPage.has(s.page_name)) schedByPage.set(s.page_name, []);
      schedByPage.get(s.page_name).push(s);
    });

    const items = ministryPages.map(p => {
      const allowedFields = (enabledFieldsByPage.get(p.page_name) || []).map(f => f.name);
      const rows = (schedByPage.get(p.page_name) || [])
        .sort((a, b) => String(a.date).localeCompare(String(b.date)))
        .map(row => {
          const assignments = row.assignments || {};
          const keys = allowedFields.length > 0 ? allowedFields : Object.keys(assignments);
          const entries = keys
            .filter(k => k && k !== '日期')
            .map(k => ({ role: k, value: String(assignments[k] || '').trim() }))
            .filter(item => item.value && item.value !== '-');
          return {
            date: String(row.date).slice(0, 10),
            entries
          };
        })
        .filter(row => row.entries.length > 0);

      return {
        pageName: p.page_name,
        hasSchedule: rows.length > 0,
        rows
      };
    });

    return {
      total: items.length,
      scheduledCount: items.filter(i => i.hasSchedule).length,
      items
    };
  }

  const WORSHIP_ROLE_ORDER = [
    '主領', 'Leader',
    '配唱1', '配唱2', '配唱3', 'Vocal', 'H. Vocal',
    'Keyboard', 'E. Piano', '吉他', 'Guitar', 'BASS', '鼓', 'Drum',
    '音控', 'P.A.', '投影', 'Slide', '其它', '其他樂器支援'
  ];

  function buildWorshipCards(rows, start, end) {
    return (rows || [])
      .filter(r => r && isInRange(r.date, start, end))
      .sort((a, b) => String(a.date).localeCompare(String(b.date)))
      .map(r => {
        const posObj = r.positions_assignment && typeof r.positions_assignment === 'object'
          ? r.positions_assignment
          : {};
        const status = String(posObj['狀態'] || '').trim();
        const isClosed = status === '停開';
        const seen = new Set();
        const positions = [];

        WORSHIP_ROLE_ORDER.forEach(key => {
          if (seen.has(key) || !Object.prototype.hasOwnProperty.call(posObj, key)) return;
          seen.add(key);
          const val = String(posObj[key] || '').trim();
          if (val) positions.push({ role: key, person: val });
        });
        Object.keys(posObj).forEach(key => {
          if (seen.has(key) || key === '狀態') return;
          const val = String(posObj[key] || '').trim();
          if (val) positions.push({ role: key, person: val });
        });

        return {
          date: String(r.date).slice(0, 10),
          meetingName: String(r.meeting_name || '').trim(),
          meetingCategory: String(r.meeting_category || '').trim(),
          preacher: String(r.preacher || '').trim(),
          topic: String(r.topic || '').trim(),
          scripture: String(r.scripture || '').trim(),
          songs: String(r.songs || '').trim(),
          status: status || (positions.length > 0 ? '正常' : ''),
          isClosed,
          positions
        };
      });
  }

  // 取得指定日期「前一主日」的 YYYY-MM-DD（週日聚會取 7 天前；週一至週六取當週往前最近的週日）
  // 與 LKC_MinistrySchedule/groupboard.html 及 script.js 規則一致
  function getPreviousSundayYmd(dateOrYmd) {
    const d = dateOrYmd instanceof Date
      ? new Date(dateOrYmd.getFullYear(), dateOrYmd.getMonth(), dateOrYmd.getDate())
      : parseYMD(dateOrYmd);
    if (!d) return '';
    const dow = d.getDay(); // 0=日, 1=一, ..., 6=六
    const offset = dow === 0 ? 7 : dow;
    d.setDate(d.getDate() - offset);
    return formatYMD(d);
  }

  function resolveSermonForGroupRow(assignments, sermonEvents, meetingDate) {
    const rawLink = assignments ? assignments['套用講道'] : '';
    const linkStr = String(rawLink || '').trim();
    if (!linkStr || linkStr === 'N' || linkStr.toUpperCase() === 'FALSE' || linkStr === '0') {
      return {
        topic: String((assignments && (assignments['主題'] || assignments['聚會名稱'])) || '').trim(),
        scripture: String((assignments && assignments['經文']) || '').trim()
      };
    }

    const targetSunday = meetingDate ? getPreviousSundayYmd(meetingDate) : '';
    if (!targetSunday) {
      return {
        topic: '主日講道信息',
        scripture: ''
      };
    }

    const sundaySermons = (sermonEvents || []).filter(
      ev => ev && ev.isSermon && String(ev.date || '').slice(0, 10) === targetSunday
    );
    if (sundaySermons.length === 0) {
      return {
        topic: '主日講道信息',
        scripture: ''
      };
    }

    const targetTypes = (linkStr === 'Y' || linkStr.toUpperCase() === 'TRUE' || linkStr === '1')
      ? ['華語', '聯合']
      : linkStr.split('/').map(s => s.trim()).filter(Boolean);

    let match = null;
    for (const t of targetTypes) {
      match = sundaySermons.find(ev => ev.typeName && ev.typeName.includes(t));
      if (match) break;
    }
    if (!match) {
      return {
        topic: '主日講道信息',
        scripture: ''
      };
    }
    const detailTopic = String((match.detailMap && (match.detailMap['講題'] || match.detailMap['主題'])) || '').trim();
    const fallbackTitle = String(match.title || '').replace(/（.*）|\(.*\)|\s*牧師.*/, '').trim();
    return {
      topic: detailTopic || fallbackTitle || '主日講道信息',
      scripture: String((match.detailMap && match.detailMap['經文']) || '').trim()
    };
  }

  function buildGroupStatuses(groups, pages, schedules, attendanceRecords, sermonCalendarEvents, meetingTimesApi, start, end) {
    const excludedKeys = new Set([
      '日期', '分頁名稱', '模板類型', '聚會名稱', '聚會類別',
      '地點', '經文', '主題', '講道連動', '套用講道', '聚會時間'
    ]);

    const gatheringStatusByName = new Map();
    (pages || []).forEach(p => {
      if (p && p.page_name && p.template_type === 'gathering') {
        gatheringStatusByName.set(p.page_name, p.status || '顯示');
      }
    });

    const activeNames = [];
    const seen = new Set();
    (groups || []).forEach(g => {
      if (!g || !g.name || g.status === '隱藏' || g.status === '停用') return;
      if (gatheringStatusByName.get(g.name) === '停用' || gatheringStatusByName.get(g.name) === '隱藏') return;
      if (!seen.has(g.name)) {
        seen.add(g.name);
        activeNames.push(g.name);
      }
    });
    activeNames.sort((a, b) => {
      const ta = meetingTimesApi && meetingTimesApi.lookup(a);
      const tb = meetingTimesApi && meetingTimesApi.lookup(b);
      const da = ta ? ta.dayOrder : 9;
      const db = tb ? tb.dayOrder : 9;
      if (da !== db) return da - db;
      return a.localeCompare(b, 'zh-Hant');
    });

    const schedByGroup = new Map();
    (schedules || []).forEach(s => {
      if (!s || !isInRange(s.date, start, end)) return;
      if (!schedByGroup.has(s.page_name)) schedByGroup.set(s.page_name, []);
      schedByGroup.get(s.page_name).push(s);
    });

    const attendedByGroup = new Set();
    (attendanceRecords || []).forEach(r => {
      if (r && r.group_name && isInRange(r.date, start, end)) {
        attendedByGroup.add(r.group_name);
      }
    });

    const items = activeNames.map(groupName => {
      const fixed = meetingTimesApi ? meetingTimesApi.lookup(groupName) : null;
      const rows = (schedByGroup.get(groupName) || []).sort((a, b) => String(a.date).localeCompare(String(b.date)));
      const meetings = rows.map(row => {
        const isResolvedByView = Boolean(row && (row.sermon_linked !== undefined || row.resolved_assignments));
        const a = (isResolvedByView && row.resolved_assignments) ? row.resolved_assignments : (row.assignments || {});
        const resolved = isResolvedByView
          ? {
              topic: String(row.topic != null ? row.topic : (a['主題'] || a['聚會名稱'] || '')).trim(),
              scripture: String(row.scripture != null ? row.scripture : (a['經文'] || '')).trim()
            }
          : resolveSermonForGroupRow(a, sermonCalendarEvents, row.date);
        const overrideTime = String(a['聚會時間'] || '').trim();
        const timeText = overrideTime && overrideTime !== '-'
          ? overrideTime
          : (fixed ? fixed.timeText : '');
        const duties = Object.keys(a)
          .filter(k => !excludedKeys.has(k) && a[k] && String(a[k]).trim() && String(a[k]).trim() !== '-')
          .map(k => ({ role: k, value: String(a[k]).trim() }));
        return {
          date: String(row.date).slice(0, 10),
          timeText,
          location: String(a['地點'] || '').trim(),
          topic: resolved.topic || (groupName.includes('團契') ? '團契聚會' : '小組聚會'),
          scripture: resolved.scripture,
          duties
        };
      });

      return {
        groupName,
        isFellowship: groupName.includes('團契'),
        hasMeeting: meetings.length > 0,
        hasAttendance: attendedByGroup.has(groupName),
        fixedTimeHint: fixed
          ? (fixed.frequencyNote ? `${fixed.frequencyNote} ${fixed.timeText}` : `${fixed.dayLabel} ${fixed.timeText}`)
          : '',
        meetings
      };
    });

    return {
      total: items.length,
      activeCount: items.filter(i => i.hasMeeting).length,
      attendedCount: items.filter(i => i.hasAttendance).length,
      items
    };
  }

  // 取得當週主日（或特殊禮拜）的「聚會名稱」
  function getWeekSundayTitle(calendarEvents, weekEndYmd) {
    const meetingEvents = (calendarEvents || []).filter(ev =>
      ev && (ev.typeName === '聚會名稱' || ev.typeFullName === '聚會名稱')
    );
    if (meetingEvents.length === 0) {
      return {
        isSpecial: false,
        text: '一般主日',
        items: []
      };
    }
    const distinctDates = new Set(meetingEvents.map(ev => ev.date));
    const showDatePrefix = distinctDates.size > 1 || meetingEvents.some(ev => weekEndYmd && ev.date !== weekEndYmd);
    const parts = meetingEvents.map(ev => showDatePrefix ? `${formatDisplayDate(ev.date)} ${ev.title}` : ev.title);
    return {
      isSpecial: true,
      text: parts.join(' ／ '),
      items: meetingEvents
    };
  }

  function splitCalendarBySermon(calendarEvents) {
    const sermons = [];
    const others = [];
    (calendarEvents || []).forEach(ev => {
      if (ev && ev.isSermon) sermons.push(ev);
      else if (ev) others.push(ev);
    });
    return { sermons, others };
  }

  function buildPlainTextDigest(bounds, data, errors, options) {
    const err = errors || {};
    const isDay = Boolean(options && options.mode === 'day' && options.selectedDate);
    const targetDate = isDay ? options.selectedDate : null;
    const periodWord = isDay ? '當日' : '本週';
    const headerTitle = isDay ? '林口教會 當日佈告欄' : '林口教會 本週佈告欄';
    const headerDate = isDay ? formatSingleDayLabel(targetDate) : bounds.label;
    const sundaySource = (options && options.weekCalendar) ? options.weekCalendar : data.calendar;
    const sundayTitle = err.calendar
      ? { text: '讀取失敗（請稍後再試）' }
      : getWeekSundayTitle(sundaySource, bounds.end);
    const { sermons, others } = splitCalendarBySermon(data.calendar);
    const lines = [
      `📢【${headerTitle}】`,
      `📅 ${headerDate}`,
      `⛪ 當週主日：${sundayTitle.text}`,
      ''
    ];

    lines.push('【一、講道資訊】');
    if (err.calendar) {
      lines.push(`• 讀取失敗（${err.calendar}）`);
    } else if (sermons.length === 0) {
      lines.push(`• ${periodWord}尚未登錄講道資訊`);
    } else {
      sermons.forEach(ev => {
        const speaker = ev.detailMap && ev.detailMap['講員'] ? `（${ev.detailMap['講員']}）` : '';
        const scripture = ev.detailMap && ev.detailMap['經文'] ? `｜${ev.detailMap['經文']}` : '';
        lines.push(`• ${formatDisplayDate(ev.date)} ${ev.typeName || '講道'}：${ev.title}${speaker}${scripture}`);
      });
    }
    lines.push('');

    lines.push('【二、行事曆事項】');
    if (err.calendar) {
      lines.push(`• 讀取失敗（${err.calendar}）`);
    } else if (others.length === 0) {
      lines.push(`• ${periodWord}無特別登記事項`);
    } else {
      others.forEach(ev => {
        lines.push(`• ${formatDisplayDate(ev.date)} ${ev.title}（${ev.typeFullName}）`);
      });
    }
    lines.push('');

    lines.push('【三、主日事工排班】');
    if (err.ministry) {
      lines.push(`• 讀取失敗（${err.ministry}）`);
    } else {
      const schedMins = data.ministry.items.filter(i => i.hasSchedule);
      if (schedMins.length === 0) {
        lines.push(`• ${periodWord}尚未登錄事工排班`);
      } else {
        schedMins.forEach(item => {
          item.rows.forEach(row => {
            const text = row.entries.map(e => `${e.role}：${e.value}`).join('、');
            lines.push(`• ${item.pageName}（${formatDisplayDate(row.date)}）：${text}`);
          });
        });
      }
    }
    lines.push('');

    lines.push('【四、敬拜團服事】');
    if (err.worship) {
      lines.push(`• 讀取失敗（${err.worship}）`);
    } else if (data.worship.length === 0) {
      lines.push(`• ${periodWord}尚未排定敬拜團`);
    } else {
      data.worship.forEach(w => {
        if (w.isClosed) {
          lines.push(`• ${formatDisplayDate(w.date)} ${w.meetingName || w.meetingCategory || '主日'}：停開`);
        } else {
          const posText = w.positions.map(p => `${p.role}：${p.person}`).join('、');
          lines.push(`• ${formatDisplayDate(w.date)} ${w.meetingName || w.meetingCategory || '主日'}：${posText || '尚未指定崗位'}`);
        }
      });
    }
    lines.push('');

    if (err.groups) {
      lines.push('【五、小組聚會狀況】');
      lines.push(`• 讀取失敗（${err.groups}）`);
    } else {
      lines.push(`【五、小組聚會狀況（有聚會 ${data.groups.activeCount} / ${data.groups.total}）】`);
      data.groups.items.forEach(g => {
        if (g.hasMeeting) {
          g.meetings.forEach(m => {
            lines.push(`• ✅ ${g.groupName}｜${formatDisplayDate(m.date)}${m.timeText ? ' ' + m.timeText : ''}｜${m.topic}`);
          });
        } else {
          lines.push(`• ⏸️ ${g.groupName}｜${periodWord}無排定聚會`);
        }
      });
    }

    return lines.join('\n');
  }

  const api = {
    WEEKDAYS,
    escapeHtml,
    parseYMD,
    formatYMD,
    formatDisplayDate,
    formatSingleDayLabel,
    formatRangeLabel,
    getWeekBounds,
    shiftWeek,
    shiftDay,
    getMonthBounds,
    shiftMonth,
    buildDayIndicatorsMap,
    buildMonthGrid,
    isInRange,
    parseNullableBoolean,
    resolveCalendarBoardVisibility,
    normalizeCalendarEvents,
    splitCalendarBySermon,
    buildMinistrySections,
    buildWorshipCards,
    getPreviousSundayYmd,
    resolveSermonForGroupRow,
    buildGroupStatuses,
    getWeekSundayTitle,
    buildPlainTextDigest
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ChurchBoardCore = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
