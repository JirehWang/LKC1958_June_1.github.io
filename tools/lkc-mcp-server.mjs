import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

function loadEnvFromRepo() {
  const envPath = path.join(REPO_ROOT, '.env');
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath, quiet: true });
  }
}

function createAdminSupabase() {
  loadEnvFromRepo();
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env');
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
}

function normalizeDateYmd(input) {
  const s = String(input || '').trim().replace(/\//g, '-');
  const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return s.slice(0, 10);
  return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
}

function addDaysYmd(ymd, days) {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

const DEFAULT_BULLETIN_GAS_URL = 'https://script.google.com/macros/s/AKfycbySKQ7JF7b1S_H7L2oPZJKOttGnEO_ZeAc8uTSd7xCCyRPa5SbL1e791BM0T0lJg33q/exec?target=LKC_SundayBulletin';

export function createLkcHandlers(sb, options = {}) {
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const gasUrl = String(options.gasUrl || process.env.LKC_SUNDAY_BULLETIN_GAS_URL || DEFAULT_BULLETIN_GAS_URL).trim();

  function resolveGasToken() {
    if (options.gasToken !== undefined) return String(options.gasToken || '').trim();
    loadEnvFromRepo();
    return String(process.env.GAS_SHARED_TOKEN || process.env.SYNC_LEDGER_GAS_TOKEN || '').trim();
  }

  async function requestPraiseGasGet(action, params = {}) {
    if (typeof fetchImpl !== 'function') throw new Error('fetch is not available');
    const url = new URL(gasUrl);
    url.searchParams.set('action', action);
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
    }
    const res = await fetchImpl(url.toString());
    if (!res.ok) throw new Error(`GAS HTTP ${res.status}`);
    const payload = await res.json();
    if (!(payload && (payload.ok === true || payload.success === true))) {
      throw new Error(payload?.message || payload?.error || `GAS ${action} failed`);
    }
    return Object.prototype.hasOwnProperty.call(payload, 'data') ? payload.data : payload;
  }

  async function requestPraiseGasPost(action, data = {}) {
    if (typeof fetchImpl !== 'function') throw new Error('fetch is not available');
    const token = resolveGasToken();
    if (!token) {
      throw new Error('Missing GAS_SHARED_TOKEN in .env');
    }
    const res = await fetchImpl(gasUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({
        action,
        token,
        data,
        clientOrigin: 'https://jirehwang.github.io'
      })
    });
    if (!res.ok) throw new Error(`GAS HTTP ${res.status}`);
    const payload = await res.json();
    if (!(payload && (payload.ok === true || payload.success === true))) {
      throw new Error(payload?.message || payload?.error || `GAS ${action} failed`);
    }
    return Object.prototype.hasOwnProperty.call(payload, 'data') ? payload.data : payload;
  }
  async function getCalendarMetadata() {
    const [{ data: types, error: tErr }, { data: fields, error: fErr }] = await Promise.all([
      sb.from('calendar_types').select('*').order('sort_order', { ascending: true }),
      sb.from('calendar_fields').select('*').order('sort_order', { ascending: true })
    ]);
    if (tErr) throw tErr;
    if (fErr) throw fErr;
    return { types: types || [], fields: fields || [] };
  }

  function resolveType(types, typeIdOrName) {
    if (!typeIdOrName) return null;
    const q = String(typeIdOrName).trim();
    return (
      types.find(t => t.type_id === q) ||
      types.find(t => t.name === q) ||
      types.find(t => String(t.name || '').includes(q)) ||
      null
    );
  }

  return {
    async list_calendar_types() {
      const { types, fields } = await getCalendarMetadata();
      const fieldsByType = {};
      for (const f of fields) {
        if (!fieldsByType[f.type_id]) fieldsByType[f.type_id] = [];
        fieldsByType[f.type_id].push({
          fieldId: f.field_id,
          name: f.name,
          fieldType: f.field_type || 'text',
          required: Boolean(f.is_required),
          options: f.options || []
        });
      }
      return types.map(t => ({
        typeId: t.type_id,
        name: t.name,
        parentTypeId: t.parent_type_id || null,
        icon: t.icon || '',
        syncToWorship: Boolean(t.sync_to_worship),
        fields: [
          ...(t.parent_type_id ? (fieldsByType[t.parent_type_id] || []) : []),
          ...(fieldsByType[t.type_id] || [])
        ]
      }));
    },

    async list_calendar_events({ startDate, endDate, typeIdOrName, keyword } = {}) {
      const { types, fields } = await getCalendarMetadata();
      const typeById = Object.fromEntries(types.map(t => [t.type_id, t]));
      const fieldById = Object.fromEntries(fields.map(f => [f.field_id, f]));

      let query = sb.from('calendar_events').select('*').order('date', { ascending: true });
      if (startDate) query = query.gte('date', normalizeDateYmd(startDate));
      if (endDate) query = query.lte('date', normalizeDateYmd(endDate));
      if (typeIdOrName) {
        const matched = resolveType(types, typeIdOrName);
        if (matched) query = query.eq('type_id', matched.type_id);
      }

      const { data: events, error: eErr } = await query;
      if (eErr) throw eErr;

      const eventIds = (events || []).map(e => e.event_id);
      let values = [];
      if (eventIds.length > 0) {
        const { data: vData, error: vErr } = await sb
          .from('calendar_event_values')
          .select('*')
          .in('event_id', eventIds);
        if (vErr) throw vErr;
        values = vData || [];
      }

      const valsByEvent = {};
      for (const v of values) {
        if (!valsByEvent[v.event_id]) valsByEvent[v.event_id] = {};
        const fname = (fieldById[v.field_id] && fieldById[v.field_id].name) || v.field_id;
        valsByEvent[v.event_id][fname] = v.value || '';
      }

      let mapped = (events || []).map(e => {
        const t = typeById[e.type_id] || {};
        const merged = { ...(valsByEvent[e.event_id] || {}) };
        if (e.field_values && typeof e.field_values === 'object') {
          for (const [fId, fVal] of Object.entries(e.field_values)) {
            const fname = (fieldById[fId] && fieldById[fId].name) || fId;
            if (!merged[fname] && fVal) merged[fname] = fVal;
          }
        }
        return {
          eventId: e.event_id,
          date: String(e.date).slice(0, 10),
          typeId: e.type_id,
          typeName: t.name || '',
          title: e.title || '',
          fields: merged
        };
      });

      if (keyword) {
        const kw = String(keyword).trim().toLowerCase();
        mapped = mapped.filter(ev =>
          ev.title.toLowerCase().includes(kw) ||
          ev.typeName.toLowerCase().includes(kw) ||
          ev.date.includes(kw) ||
          Object.values(ev.fields).some(v => String(v || '').toLowerCase().includes(kw))
        );
      }
      return mapped;
    },

    async upsert_calendar_event({ eventId, typeIdOrName, date, title, fields: inputFields = {} }) {
      const { types, fields } = await getCalendarMetadata();
      const targetType = resolveType(types, typeIdOrName);
      if (!targetType) {
        throw new Error(`找不到行事曆類型：${typeIdOrName}`);
      }

      const rootId = targetType.parent_type_id || targetType.type_id;
      const typeFields = fields.filter(f => f.type_id === rootId || f.type_id === targetType.type_id);
      const fieldIdByName = new Map(typeFields.map(f => [f.name, f.field_id]));
      const validFieldIds = new Set(typeFields.map(f => f.field_id));

      const resolvedValues = {};
      for (const [k, v] of Object.entries(inputFields || {})) {
        const fid = validFieldIds.has(k) ? k : fieldIdByName.get(k);
        if (fid && v !== undefined && v !== null && String(v).trim() !== '') {
          resolvedValues[fid] = String(v);
        }
      }

      const normDate = normalizeDateYmd(date);
      let finalTitle = String(title || '').trim();
      if (!finalTitle) {
        const topic = inputFields['講題'] || inputFields['題目'] || '';
        const speaker = inputFields['講員'] || '';
        if (topic && speaker) finalTitle = `${topic}(${speaker})`;
        else finalTitle = topic || speaker || Object.values(resolvedValues)[0] || targetType.name;
      }

      const finalEventId = eventId || `ev_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
      const nowIso = new Date().toISOString();

      const { error: upsertErr } = await sb.from('calendar_events').upsert({
        event_id: finalEventId,
        type_id: targetType.type_id,
        date: normDate,
        title: finalTitle.slice(0, 120),
        field_values: resolvedValues,
        updated_at: nowIso
      }, { onConflict: 'event_id' });
      if (upsertErr) throw upsertErr;

      if (eventId) {
        const { error: delErr } = await sb.from('calendar_event_values').delete().eq('event_id', finalEventId);
        if (delErr) throw delErr;
      }

      const valueRows = Object.entries(resolvedValues).map(([fieldId, value]) => ({
        event_id: finalEventId,
        field_id: fieldId,
        value
      }));
      if (valueRows.length > 0) {
        const { error: insErr } = await sb.from('calendar_event_values').insert(valueRows);
        if (insErr) throw insErr;
      }

      return {
        success: true,
        eventId: finalEventId,
        date: normDate,
        typeName: targetType.name,
        title: finalTitle
      };
    },

    async batch_create_calendar_events({ events }) {
      const results = [];
      for (const item of events) {
        results.push(await this.upsert_calendar_event(item));
      }
      return { success: true, count: results.length, events: results };
    },

    async delete_calendar_event({ eventId }) {
      if (!eventId) throw new Error('eventId 必填');
      const { error: vErr } = await sb.from('calendar_event_values').delete().eq('event_id', eventId);
      if (vErr) throw vErr;
      const { error: eErr } = await sb.from('calendar_events').delete().eq('event_id', eventId);
      if (eErr) throw eErr;
      return { success: true, deletedEventId: eventId };
    },

    async get_ministry_schedule({ pageNameOrId, startDate, endDate } = {}) {
      const { data: pages, error: pErr } = await sb
        .from('ministry_pages')
        .select('page_id, page_name, template_type, status')
        .order('page_name');
      if (pErr) throw pErr;

      if (!pageNameOrId) {
        return { pages: pages || [] };
      }

      const q = String(pageNameOrId).trim();
      const matchedPage = (pages || []).find(p => p.page_name === q || p.page_id === q) ||
        (pages || []).find(p => String(p.page_name || '').includes(q));
      const targetPageName = matchedPage ? matchedPage.page_name : q;

      const [{ data: fields, error: fErr }, { data: rows, error: rErr }] = await Promise.all([
        sb.from('ministry_fields').select('field_name, enabled, sort_order').eq('page_name', targetPageName).order('sort_order'),
        sb.from('ministry_schedules').select('page_name, date, assignments').eq('page_name', targetPageName).order('date')
      ]);
      if (fErr) throw fErr;
      if (rErr) throw rErr;

      let filteredRows = rows || [];
      if (startDate || endDate) {
        const s = startDate ? normalizeDateYmd(startDate) : '0000-00-00';
        const e = endDate ? normalizeDateYmd(endDate) : '9999-99-99';
        filteredRows = filteredRows.filter(r => {
          const d = normalizeDateYmd(r.date);
          return d >= s && d <= e;
        });
      }

      return {
        page: matchedPage || { page_name: targetPageName },
        fields: fields || [],
        rows: filteredRows
      };
    },

    async upsert_ministry_rows({ pageName, rows = [], deleteDates = [] }) {
      const target = String(pageName || '').trim();
      if (!target) throw new Error('pageName 必填');

      if (Array.isArray(deleteDates) && deleteDates.length > 0) {
        const cleanDeletes = deleteDates.flatMap(d => {
          const ymd = normalizeDateYmd(d);
          return [ymd, ymd.replace(/-/g, '/')];
        });
        const { error: delErr } = await sb
          .from('ministry_schedules')
          .delete()
          .eq('page_name', target)
          .in('date', cleanDeletes);
        if (delErr) throw delErr;
      }

      const nowIso = new Date().toISOString();
      const payload = (rows || []).map(r => ({
        page_name: target,
        date: normalizeDateYmd(r.date),
        assignments: r.assignments || {},
        updated_at: nowIso
      }));

      if (payload.length > 0) {
        const { error: upErr } = await sb
          .from('ministry_schedules')
          .upsert(payload, { onConflict: 'page_name,date' });
        if (upErr) throw upErr;
      }

      return {
        success: true,
        pageName: target,
        upsertedCount: payload.length,
        deletedDatesCount: Array.isArray(deleteDates) ? deleteDates.length : 0
      };
    },

    async get_bulletin_draft({ date } = {}) {
      if (!date) {
        const { data, error } = await sb
          .from('sunday_bulletins')
          .select('date, service_type, updated_at')
          .order('date', { ascending: false })
          .limit(15);
        if (error) throw error;
        return { recentBulletins: data || [] };
      }

      const normDate = normalizeDateYmd(date);
      const { data, error } = await sb
        .from('sunday_bulletins')
        .select('*')
        .eq('date', normDate)
        .maybeSingle();
      if (error) throw error;
      return { bulletin: data || null };
    },

    async build_bulletin_draft({ date, save = false }) {
      const sunday = normalizeDateYmd(date);
      const nextSunday = addDaysYmd(sunday, 7);
      const threeMonthsLater = addDaysYmd(sunday, 90);

      const [calEvents, twMinistry, nextMinistry, reportsRes, praiseRes, existingRes] = await Promise.all([
        this.list_calendar_events({ startDate: sunday, endDate: threeMonthsLater }),
        sb.from('ministry_schedules').select('page_name, date, assignments').in('date', [sunday, sunday.replace(/-/g, '/')]),
        sb.from('ministry_schedules').select('page_name, date, assignments').in('date', [nextSunday, nextSunday.replace(/-/g, '/')]),
        sb.from('sunday_bulletin_reports').select('*').eq('date', sunday).maybeSingle(),
        sb.from('sunday_bulletin_praise').select('*').eq('date', sunday).maybeSingle(),
        sb.from('sunday_bulletins').select('*').eq('date', sunday).maybeSingle()
      ]);

      const todayEvents = calEvents.filter(e => e.date === sunday);
      const twSermon = todayEvents.find(e => e.typeName.includes('台語')) || todayEvents[0] || null;
      const zhSermon = todayEvents.find(e => e.typeName.includes('華語')) || null;

      function mergeMinistry(rows) {
        const merged = {};
        for (const r of (rows || [])) {
          for (const [k, v] of Object.entries(r.assignments || {})) {
            const s = String(v || '').trim();
            if (s && !merged[k]) merged[k] = s;
          }
        }
        return merged;
      }

      const thisM = mergeMinistry(twMinistry.data);
      const nextM = mergeMinistry(nextMinistry.data);
      const reports = reportsRes.data || {};
      const praise = praiseRes.data || {};
      const existingData = (existingRes.data && existingRes.data.data) || {};

      const draft = {
        ...existingData,
        date: sunday,
        serviceType: existingData.serviceType || (todayEvents.some(e => e.typeName.includes('聯合')) ? '聯合-台語' : '台華語'),
        taiwanese: {
          ...(existingData.taiwanese || {}),
          presider: twSermon?.fields?.['講員'] || existingData.taiwanese?.presider || '',
          sermonTitle: twSermon?.fields?.['講題'] || twSermon?.fields?.['題目'] || twSermon?.title || existingData.taiwanese?.sermonTitle || '',
          scripture: twSermon?.fields?.['經文'] || existingData.taiwanese?.scripture || '',
          callToWorship: twSermon?.fields?.['宣召'] || existingData.taiwanese?.callToWorship || '',
          goldenVerse: twSermon?.fields?.['金句'] || existingData.taiwanese?.goldenVerse || '',
          choirSong: praise.title || existingData.taiwanese?.choirSong || '',
          choirLyrics: praise.lyrics || existingData.taiwanese?.choirLyrics || ''
        },
        mandarin: {
          ...(existingData.mandarin || {}),
          presider: zhSermon?.fields?.['講員'] || existingData.mandarin?.presider || '',
          sermonTitle: zhSermon?.fields?.['講題'] || zhSermon?.fields?.['題目'] || zhSermon?.title || existingData.mandarin?.sermonTitle || '',
          scripture: zhSermon?.fields?.['經文'] || existingData.mandarin?.scripture || '',
          goldenVerse: zhSermon?.fields?.['金句'] || existingData.mandarin?.goldenVerse || ''
        },
        ministry: {
          thisWeek: {
            date: sunday,
            tw: {
              ...(existingData.ministry?.thisWeek?.tw || {}),
              presider: twSermon?.fields?.['講員'] || existingData.ministry?.thisWeek?.tw?.presider || '',
              mc: thisM['台語司會'] || thisM['司會'] || existingData.ministry?.thisWeek?.tw?.mc || '',
              pianist: thisM['司琴'] || existingData.ministry?.thisWeek?.tw?.pianist || '',
              usher: thisM['招待/停車'] || thisM['招待'] || existingData.ministry?.thisWeek?.tw?.usher || '',
              soundControl: thisM['音控同工'] || thisM['音控'] || existingData.ministry?.thisWeek?.tw?.soundControl || ''
            },
            zh: {
              ...(existingData.ministry?.thisWeek?.zh || {}),
              presider: zhSermon?.fields?.['講員'] || existingData.ministry?.thisWeek?.zh?.presider || '',
              mc: thisM['華語司會'] || existingData.ministry?.thisWeek?.zh?.mc || ''
            }
          },
          nextWeek: {
            date: nextSunday,
            tw: {
              ...(existingData.ministry?.nextWeek?.tw || {}),
              mc: nextM['台語司會'] || nextM['司會'] || existingData.ministry?.nextWeek?.tw?.mc || '',
              pianist: nextM['司琴'] || existingData.ministry?.nextWeek?.tw?.pianist || '',
              usher: nextM['招待/停車'] || nextM['招待'] || existingData.ministry?.nextWeek?.tw?.usher || '',
              soundControl: nextM['音控同工'] || nextM['音控'] || existingData.ministry?.nextWeek?.tw?.soundControl || ''
            },
            zh: {
              ...(existingData.ministry?.nextWeek?.zh || {}),
              mc: nextM['華語司會'] || existingData.ministry?.nextWeek?.zh?.mc || ''
            }
          }
        },
        events: calEvents
          .filter(e => e.date >= sunday && !e.typeName.includes('講道'))
          .slice(0, 15)
          .map(e => ({ date: e.date, name: e.title || e.typeName, desc: e.fields['備註'] || '' })),
        announcements: Array.isArray(reports.announcements) ? reports.announcements : (existingData.announcements || []),
        churchNews: Array.isArray(reports.church_news) ? reports.church_news : (existingData.churchNews || []),
        prayer: reports.prayer || existingData.prayer || { homeRest: '', hospital: '', other: '' }
      };

      if (save) {
        const nowIso = new Date().toISOString();
        const { error: saveErr } = await sb.from('sunday_bulletins').upsert({
          date: sunday,
          service_type: draft.serviceType,
          taiwanese: draft.taiwanese,
          mandarin: draft.mandarin,
          ministry: draft.ministry,
          attendance: draft.attendance || {},
          events: draft.events,
          announcements: draft.announcements,
          church_news: draft.churchNews,
          prayer: draft.prayer,
          offering_report: draft.offeringReport || {},
          data: draft,
          updated_at: nowIso,
          updated_by: 'lkc-mcp'
        }, { onConflict: 'date' });
        if (saveErr) throw saveErr;
      }

      return { saved: Boolean(save), draft };
    },

    async get_praise_by_date({ date }) {
      const sunday = normalizeDateYmd(date);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(sunday)) {
        throw new Error('請提供正確的主日日期 YYYY-MM-DD');
      }
      const song = await requestPraiseGasGet('loadPraiseByDate', { date: sunday });
      return { date: sunday, song };
    },

    async upsert_praise_song({
      title,
      composer,
      lyricist = '',
      taiwaneseTranslator = '',
      arrangement = '',
      performer = '',
      lyrics = '',
      date = '',
      allowReplace = true
    }) {
      const cleanTitle = String(title || '').trim();
      const cleanComposer = String(composer || '').trim();
      if (!cleanTitle) throw new Error('歌名 (title) 為必填');
      if (!cleanComposer) throw new Error('曲 (composer) 為必填');

      const { data: existingRows, error: queryErr } = await sb
        .from('sunday_bulletin_praise_titles')
        .select('song_id, title, deleted_at, updated_at')
        .eq('title', cleanTitle);
      if (queryErr) throw queryErr;

      const existing = (existingRows || []).find(row => !row.deleted_at);
      const nowIso = new Date().toISOString();
      let songId = existing ? String(existing.song_id || '').trim() : '';

      if (!songId) {
        songId = crypto.randomUUID();
        const { error: upsertErr } = await sb
          .from('sunday_bulletin_praise_titles')
          .upsert({
            song_id: songId,
            title: cleanTitle,
            updated_at: nowIso,
            updated_by: 'lkc-mcp'
          }, { onConflict: 'song_id', defaultToNull: false });
        if (upsertErr) throw upsertErr;
      }

      const cleanLyrics = String(lyrics || '').trim();
      const cleanPerformer = String(performer || '').trim();
      const songPayload = {
        songId,
        title: cleanTitle,
        performanceType: cleanLyrics ? 'vocal' : 'instrumental',
        composer: cleanComposer,
        lyricist: String(lyricist || '').trim(),
        taiwaneseTranslator: String(taiwaneseTranslator || '').trim(),
        arrangement: String(arrangement || '').trim(),
        performer: cleanPerformer,
        kicker: cleanPerformer,
        tune: cleanComposer,
        performers: cleanPerformer,
        lyrics: cleanLyrics,
        updatedAt: nowIso,
        updatedBy: 'lkc-mcp'
      };

      const savedSong = await requestPraiseGasPost('praise_saveSong', songPayload);
      const resolvedSongId = String(savedSong?.song?.songId || savedSong?.songId || songId).trim();

      let binding = null;
      const cleanDate = date ? normalizeDateYmd(date) : '';
      if (cleanDate) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
          throw new Error('日期格式錯誤，請使用 YYYY-MM-DD');
        }
        binding = await requestPraiseGasPost('praise_bindDate', {
          date: cleanDate,
          songId: resolvedSongId,
          allowReplace: Boolean(allowReplace),
          updatedBy: 'lkc-mcp'
        });
      }

      return {
        success: true,
        songId: resolvedSongId,
        title: cleanTitle,
        date: cleanDate || null,
        savedSong,
        binding
      };
    }
  };
}

export function buildMcpServer(sb) {
  const handlers = createLkcHandlers(sb);
  const server = new McpServer({
    name: 'lkc-church',
    version: '1.0.0'
  });

  const textResult = obj => ({
    content: [{ type: 'text', text: JSON.stringify(obj, null, 2) }]
  });

  server.tool(
    'list_calendar_types',
    '查詢教會行事曆所有類型與對應欄位定義（typeId、名稱、欄位名稱）',
    {},
    async () => textResult(await handlers.list_calendar_types())
  );

  server.tool(
    'list_calendar_events',
    '查詢指定日期區間、類型或關鍵字的行事曆活動',
    {
      startDate: z.string().optional().describe('開始日期 YYYY-MM-DD'),
      endDate: z.string().optional().describe('結束日期 YYYY-MM-DD'),
      typeIdOrName: z.string().optional().describe('類型 ID 或名稱（如：台語/聯合、華語）'),
      keyword: z.string().optional().describe('搜尋標題、講員或內容關鍵字')
    },
    async args => textResult(await handlers.list_calendar_events(args))
  );

  server.tool(
    'upsert_calendar_event',
    '新增或更新單筆行事曆活動（支援用中文欄位名稱如 講題、講員、經文、金句、宣召）',
    {
      eventId: z.string().optional().describe('既有 eventId；留空表示新增'),
      typeIdOrName: z.string().describe('類型 ID 或類型名稱（如：台語/聯合、華語）'),
      date: z.string().describe('活動日期 YYYY-MM-DD'),
      title: z.string().optional().describe('顯示標題；留空則自動由 講題(講員) 產生'),
      fields: z.record(z.string(), z.string()).optional().describe('欄位鍵值對，鍵可用欄位名稱或 fieldId')
    },
    async args => textResult(await handlers.upsert_calendar_event(args))
  );

  server.tool(
    'batch_create_calendar_events',
    '批量新增多筆行事曆活動',
    {
      events: z.array(z.object({
        eventId: z.string().optional(),
        typeIdOrName: z.string(),
        date: z.string(),
        title: z.string().optional(),
        fields: z.record(z.string(), z.string()).optional()
      }))
    },
    async args => textResult(await handlers.batch_create_calendar_events(args))
  );

  server.tool(
    'delete_calendar_event',
    '依 eventId 刪除單筆行事曆活動',
    {
      eventId: z.string().describe('要刪除的 eventId')
    },
    async args => textResult(await handlers.delete_calendar_event(args))
  );

  server.tool(
    'get_ministry_schedule',
    '查詢事工排班分頁清單或指定分頁的排班表與欄位',
    {
      pageNameOrId: z.string().optional().describe('事工分頁名稱或 ID；留空回傳所有分頁清單'),
      startDate: z.string().optional().describe('開始日期 YYYY-MM-DD'),
      endDate: z.string().optional().describe('結束日期 YYYY-MM-DD')
    },
    async args => textResult(await handlers.get_ministry_schedule(args))
  );

  server.tool(
    'upsert_ministry_rows',
    '批次寫入、更新或刪除指定事工分頁的排班資料',
    {
      pageName: z.string().describe('事工分頁名稱（page_name）'),
      rows: z.array(z.object({
        date: z.string().describe('日期 YYYY-MM-DD'),
        assignments: z.record(z.string(), z.string()).describe('欄位名稱與服事人員對照表')
      })).optional(),
      deleteDates: z.array(z.string()).optional().describe('要同步刪除的日期 YYYY-MM-DD 陣列')
    },
    async args => textResult(await handlers.upsert_ministry_rows(args))
  );

  server.tool(
    'get_bulletin_draft',
    '查詢指定主日日期的週報草稿，或列出近期週報日期',
    {
      date: z.string().optional().describe('主日日期 YYYY-MM-DD；留空列出近期週報')
    },
    async args => textResult(await handlers.get_bulletin_draft(args))
  );

  server.tool(
    'build_bulletin_draft',
    '從行事曆、事工排班、已上傳消息與讚美自動組合該週週報草稿（可選擇直接存檔）',
    {
      date: z.string().describe('主日日期 YYYY-MM-DD'),
      save: z.boolean().optional().describe('是否直接寫入 sunday_bulletins（預設 false 僅預覽）')
    },
    async args => textResult(await handlers.build_bulletin_draft(args))
  );

  server.tool(
    'get_praise_by_date',
    '查詢指定主日日期在 GAS 已綁定的讚美歌曲與歌詞',
    {
      date: z.string().describe('主日日期 YYYY-MM-DD')
    },
    async args => textResult(await handlers.get_praise_by_date(args))
  );

  server.tool(
    'upsert_praise_song',
    '上傳或更新讚美歌曲（維護 Supabase 歌名 UUID 索引與 GAS 歌詞本體，並可指定綁定主日日期）',
    {
      title: z.string().describe('讚美歌曲名稱（必填）'),
      composer: z.string().describe('曲／原曲來源（必填）'),
      lyricist: z.string().optional().describe('詞'),
      taiwaneseTranslator: z.string().optional().describe('台語譯詞'),
      arrangement: z.string().optional().describe('編曲'),
      performer: z.string().optional().describe('演出者'),
      lyrics: z.string().optional().describe('歌詞（段落之間空一行）'),
      date: z.string().optional().describe('要綁定的主日日期 YYYY-MM-DD（選填）'),
      allowReplace: z.boolean().optional().describe('該日已有歌曲時是否覆寫綁定（預設 true）')
    },
    async args => textResult(await handlers.upsert_praise_song(args))
  );

  return server;
}

async function main() {
  const sb = createAdminSupabase();
  const server = buildMcpServer(sb);
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(err => {
    console.error('[lkc-mcp-server] Fatal error:', err);
    process.exit(1);
  });
}
