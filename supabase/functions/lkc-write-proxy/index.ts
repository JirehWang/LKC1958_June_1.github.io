import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const ALLOWED_ORIGINS = [
  'https://jirehwang.github.io',
  'http://localhost',
  'http://127.0.0.1'
];

const TABLE_ALLOWLIST: Record<string, Set<string>> = {
  // LKC_Group (group_members writes moved to authorized lkc-group-write Edge Function)
  groups: new Set(['insert', 'update']),
  group_attendance_records: new Set(['upsert', 'delete']),

  // LKC_MasterSchedule
  calendar_types: new Set(['insert', 'update', 'delete']),
  calendar_fields: new Set(['insert', 'update', 'delete']),
  calendar_events: new Set(['insert', 'update', 'upsert', 'delete']),
  calendar_event_values: new Set(['insert', 'delete']),

  // LKC_MinistrySchedule
  ministry_pages: new Set(['upsert', 'update']),
  ministry_fields: new Set(['insert', 'delete']),
  ministry_schedules: new Set(['upsert', 'delete']),

  // LKC_NewFamily: removed from unauthenticated write proxy to protect PII.
  // Re-enable only behind an authenticated Edge Function.

  // LKC_SundayserviceAttendance
  attendance_records: new Set(['upsert', 'update', 'delete']),
  church_members: new Set(['insert', 'update', 'delete']),
  official_members: new Set(['insert', 'update', 'upsert']),

  // LKC_worship
  worship_positions: new Set(['insert', 'delete']),
  worship_team_members: new Set(['insert', 'delete']),
  worship_schedules: new Set(['upsert', 'update']),
  worship_calendar_links: new Set(['upsert']),

  // LKC_WorshipPPT
  worship_ppt_layouts: new Set(['upsert']),

  // LKC_SundayBulletin
  sunday_bulletins: new Set(['upsert', 'delete']),
  sunday_bulletin_reports: new Set(['upsert']),
  sunday_bulletin_praise: new Set(['upsert']),
  sunday_bulletin_praise_titles: new Set(['upsert', 'update'])
};

type FilterSpec =
  | { type: 'eq' | 'neq' | 'gte' | 'lte' | 'is'; column: string; value: unknown }
  | { type: 'in'; column: string; values: unknown[] }
  | { type: 'or'; expr: string };

interface WriteProxyRequest {
  system?: string;
  table: string;
  op: 'insert' | 'update' | 'upsert' | 'delete';
  payload?: unknown;
  upsertOptions?: { onConflict?: string; ignoreDuplicates?: boolean };
  filters?: FilterSpec[];
  selectAfter?: string | null;
  singleMode?: 'single' | 'maybeSingle' | null;
}

function isAllowedOrigin(origin: string | null): boolean {
  if (!origin) return false;
  const lower = origin.toLowerCase();
  return ALLOWED_ORIGINS.some(prefix => lower === prefix || lower.startsWith(prefix + ':'));
}

function corsHeaders(origin: string | null): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': isAllowedOrigin(origin) ? origin! : 'https://jirehwang.github.io',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json'
  };
}

function jsonResponse(body: unknown, status: number, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: corsHeaders(origin)
  });
}

const ALLOWED_COLUMN_NAME = /^[a-zA-Z_][a-zA-Z0-9_]*$/;
const MAX_FILTERS = 50;
const MAX_BATCH_ROWS = 1000;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get('origin');

  if (req.method === 'OPTIONS') {
    if (!isAllowedOrigin(origin)) {
      return jsonResponse({ error: { message: 'Origin not allowed' } }, 403, origin);
    }
    return new Response('ok', { headers: corsHeaders(origin) });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: { message: 'Method not allowed' } }, 405, origin);
  }

  if (!isAllowedOrigin(origin)) {
    return jsonResponse({ error: { message: 'Unauthorized origin' } }, 403, origin);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: { message: 'Write proxy misconfigured' } }, 500, origin);
  }

  let body: WriteProxyRequest;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: { message: 'Invalid JSON body' } }, 400, origin);
  }

  const { table, op, payload, upsertOptions, filters = [], selectAfter, singleMode } = body || {};
  const allowedOps = table ? TABLE_ALLOWLIST[table] : undefined;
  if (!allowedOps || !allowedOps.has(op)) {
    return jsonResponse({ error: { message: `Operation ${op} on ${table} is not allowed` } }, 403, origin);
  }

  if ((op === 'update' || op === 'delete') && (!Array.isArray(filters) || filters.length === 0)) {
    return jsonResponse({ error: { message: `${op} requires at least one filter` } }, 400, origin);
  }
  if (!Array.isArray(filters) || filters.length > MAX_FILTERS) {
    return jsonResponse({ error: { message: `filters must be an array of at most ${MAX_FILTERS} items` } }, 400, origin);
  }
  if (op === 'insert' || op === 'upsert' || op === 'update') {
    const validObject = isPlainObject(payload) && Object.keys(payload).length > 0;
    const validArray = Array.isArray(payload) && payload.length > 0 && payload.length <= MAX_BATCH_ROWS && payload.every(isPlainObject);
    if (!validObject && !validArray) {
      return jsonResponse({ error: { message: `Invalid payload for ${op} (must be non-empty object or array of <= ${MAX_BATCH_ROWS} objects)` } }, 400, origin);
    }
    if (op === 'update' && !validObject) {
      return jsonResponse({ error: { message: 'update payload must be a non-empty object' } }, 400, origin);
    }
  }

  for (const f of filters) {
    if (!f || !f.type) {
      return jsonResponse({ error: { message: 'Invalid filter specification' } }, 400, origin);
    }
    if (f.type === 'or') {
      if (typeof f.expr !== 'string' || f.expr.length === 0 || f.expr.length > 1000) {
        return jsonResponse({ error: { message: 'Invalid or filter expression' } }, 400, origin);
      }
      continue;
    }
    if (!['eq', 'neq', 'gte', 'lte', 'is', 'in'].includes(f.type)) {
      return jsonResponse({ error: { message: `Unsupported filter type: ${String(f.type)}` } }, 400, origin);
    }
    if (typeof f.column !== 'string' || !ALLOWED_COLUMN_NAME.test(f.column)) {
      return jsonResponse({ error: { message: 'Invalid filter column name' } }, 400, origin);
    }
    if (f.type === 'in' && (!Array.isArray(f.values) || f.values.length > MAX_BATCH_ROWS)) {
      return jsonResponse({ error: { message: `in filter values must be an array of <= ${MAX_BATCH_ROWS} items` } }, 400, origin);
    }
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let query: any = admin.from(table);
  if (op === 'insert') {
    query = query.insert(payload);
  } else if (op === 'update') {
    query = query.update(payload);
  } else if (op === 'upsert') {
    query = query.upsert(payload, upsertOptions || undefined);
  } else if (op === 'delete') {
    query = query.delete();
  }

  for (const f of filters) {
    if (!f || !f.type) continue;
    if (f.type === 'eq') query = query.eq(f.column, f.value);
    else if (f.type === 'neq') query = query.neq(f.column, f.value);
    else if (f.type === 'gte') query = query.gte(f.column, f.value);
    else if (f.type === 'lte') query = query.lte(f.column, f.value);
    else if (f.type === 'is') query = query.is(f.column, f.value);
    else if (f.type === 'in') query = query.in(f.column, Array.isArray(f.values) ? f.values : []);
    else if (f.type === 'or') query = query.or(f.expr);
  }

  if (selectAfter !== undefined && selectAfter !== null) {
    query = selectAfter === '' ? query.select() : query.select(selectAfter);
  }
  if (singleMode === 'single') {
    query = query.single();
  } else if (singleMode === 'maybeSingle') {
    query = query.maybeSingle();
  }

  const { data, error, count } = await query;
  if (error) {
    return jsonResponse({ data: null, error }, 400, origin);
  }
  return jsonResponse({ data: data ?? null, error: null, count: count ?? null }, 200, origin);
});
