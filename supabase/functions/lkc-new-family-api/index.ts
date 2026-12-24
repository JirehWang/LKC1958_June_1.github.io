import { createClient } from 'npm:@supabase/supabase-js@2.112.4';
import { createNewFamilyApiHandler, createRateLimiter } from './handler.mjs';

const loginLimiter = createRateLimiter();

const ALLOWED_ORIGINS = new Set([
  'https://jirehwang.github.io',
  'http://localhost',
  'http://127.0.0.1'
]);

const DEFAULT_NEW_FAMILY_GAS_URL =
  'https://script.google.com/macros/s/AKfycbzU4f0XKtniINXQMbIK5QDPuT3ub2HeyiEYI60oUM3YHipdf-02uvuP3lp963dogxml/exec';

function isAllowedOrigin(origin: string): boolean {
  if (!origin) return false;
  if (ALLOWED_ORIGINS.has(origin)) return true;
  try {
    const parsed = new URL(origin);
    return parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
  } catch {
    return false;
  }
}

function createDbOperations(admin: ReturnType<typeof createClient>) {
  return {
    async getTrackingCases() {
      const { data, error } = await admin
        .from('new_family_cases')
        .select('*')
        .eq('status', 'tracking')
        .order('form_number', { ascending: false });
      if (error) throw error;
      return data || [];
    },

    async getClosedCases({ startDate, endDate }: { startDate?: string; endDate?: string }) {
      let query = admin
        .from('new_family_cases')
        .select('*')
        .eq('status', 'closed');
      if (startDate) query = query.gte('first_visit_date', startDate);
      if (endDate) query = query.lte('first_visit_date', endDate);
      const { data, error } = await query.order('form_number', { ascending: false });
      if (error) throw error;
      return data || [];
    },

    async submitNewFamily(
      payload: Record<string, unknown>,
      meta: { basePrefix: string; firstVisitDate: string; serviceType: string }
    ) {
      let formNumber = String(payload['表單號'] || '').trim();
      const needFormNumber = !formNumber;
      const [matchesRes, maxRowRes] = await Promise.all([
        needFormNumber
          ? admin
              .from('new_family_cases')
              .select('form_number')
              .like('form_number', `${meta.basePrefix}%`)
          : Promise.resolve({ data: null }),
        admin
          .from('new_family_cases')
          .select('row_number')
          .not('row_number', 'is', null)
          .order('row_number', { ascending: false })
          .limit(1)
          .maybeSingle()
      ]);

      if (needFormNumber) {
        let maxSeq = 0;
        (matchesRes.data || []).forEach(m => {
          const fn = String(m.form_number || '');
          if (fn.startsWith(meta.basePrefix)) {
            const seq = parseInt(fn.slice(meta.basePrefix.length), 10);
            if (!Number.isNaN(seq) && seq > maxSeq) maxSeq = seq;
          }
        });
        formNumber = `${meta.basePrefix}${String(maxSeq + 1).padStart(2, '0')}`;
      }

      let nextRowNumber = 2;
      const maxRowCase = maxRowRes.data;
      if (maxRowCase && maxRowCase.row_number) {
        nextRowNumber = Number(maxRowCase.row_number) + 1;
      }

      const newRecord = {
        form_number: formNumber,
        row_number: nextRowNumber,
        name: String(payload['姓名'] || '').trim(),
        gender: String(payload['性別'] || '').trim(),
        service_type: meta.serviceType,
        occupation: String(payload['職業'] || '').trim(),
        age_group: String(payload['年齡'] || '').trim(),
        contacted_church_before: String(payload['是否曾接觸教會'] || '').trim(),
        visit_reason: String(payload['來訪原因'] || '').trim(),
        assigned_staff: String(payload['關懷同工'] || '').trim(),
        address: String(payload['地址'] || '').trim(),
        tel: String(payload['市話'] || '').trim(),
        phone: String(payload['手機'] || '').trim(),
        first_visit_date: meta.firstVisitDate,
        settlement_status: String(payload['落戶狀態'] || '').trim(),
        inviter: String(payload['邀約人'] || '').trim(),
        notes: String(payload['備註'] || '').trim(),
        member_status: String(payload['會友狀態'] || '').trim(),
        member_code: String(payload['點名編號'] || '').trim(),
        current_group: String(payload['現行小組'] || '').trim(),
        status: 'tracking',
        updated_at: new Date().toISOString()
      };

      const { error } = await admin
        .from('new_family_cases')
        .upsert(newRecord, { onConflict: 'form_number' });
      if (error) throw error;
      return { formNumber, rowNumber: nextRowNumber };
    },

    async updateCase(
      match: { id: string | null; formNumber: string; name: string; rowNumber: number },
      updateData: Record<string, unknown>
    ) {
      let query = admin.from('new_family_cases').update(updateData);
      if (match.id) query = query.eq('id', match.id);
      else if (match.formNumber) query = query.eq('form_number', match.formNumber);
      else if (match.name) query = query.eq('name', match.name);
      else query = query.eq('row_number', match.rowNumber);
      const { error } = await query;
      if (error) throw error;

      if (match.rowNumber) return match.rowNumber;
      let q = admin.from('new_family_cases').select('row_number');
      if (match.id) q = q.eq('id', match.id);
      else if (match.formNumber) q = q.eq('form_number', match.formNumber);
      else q = q.eq('name', match.name);
      const { data: found } = await q.limit(1).maybeSingle();
      return found?.row_number || 0;
    },

    async deleteCase(match: { id: string | null; formNumber: string; name: string; rowNumber: number }) {
      let query = admin.from('new_family_cases').delete();
      if (match.id) query = query.eq('id', match.id);
      else if (match.formNumber) query = query.eq('form_number', match.formNumber);
      else if (match.name) query = query.eq('name', match.name);
      else query = query.eq('row_number', match.rowNumber);
      const { error } = await query;
      if (error) throw error;
    },

    async markMemberStatuses(items: Array<Record<string, unknown>>) {
      let updated = 0;
      for (const item of items) {
        const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() };
        if (item.memberCode) updateData.member_code = String(item.memberCode).trim();
        if (item.sundayGroup) updateData.current_group = String(item.sundayGroup).trim();
        if (item.status) updateData.member_status = String(item.status).trim();

        let query = admin.from('new_family_cases').update(updateData);
        if (item.id) query = query.eq('id', String(item.id));
        else if (item.formNumber) query = query.eq('form_number', String(item.formNumber));
        else if (item.name) query = query.eq('name', String(item.name));
        else continue;
        const { error } = await query;
        if (error) throw error;
        updated += 1;
      }
      return updated;
    },

    async closeCases(payload: Record<string, unknown>, closedDate: string) {
      const rowNumbers = Array.isArray(payload.rowNumbers) ? payload.rowNumbers : [];
      const formNumbers = Array.isArray(payload.formNumbers) ? payload.formNumbers.map(String) : [];
      const ids = Array.isArray(payload.ids) ? payload.ids.map(String) : [];
      const items = Array.isArray(payload.items) ? payload.items : [];
      items.forEach((it: Record<string, unknown>) => {
        if (it.formNumber || it['表單號']) formNumbers.push(String(it.formNumber || it['表單號']));
        if (it.id) ids.push(String(it.id));
      });

      let query = admin.from('new_family_cases').update({
        status: 'closed',
        closed_date: closedDate,
        updated_at: new Date().toISOString()
      });

      if (ids.length > 0) query = query.in('id', ids);
      else if (formNumbers.length > 0) query = query.in('form_number', formNumbers);
      else if (rowNumbers.length > 0) query = query.in('row_number', rowNumbers);
      else throw new Error('Missing case identifiers');

      const { error } = await query;
      if (error) throw error;
      return Math.max(ids.length, formNumbers.length, rowNumbers.length);
    }
  };
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get('Origin') || '';
  const allowed = isAllowedOrigin(origin);
  const cors = {
    'Access-Control-Allow-Origin': allowed ? origin : 'https://jirehwang.github.io',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-staff-session',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin'
  };

  if (!allowed) {
    return new Response(JSON.stringify({ success: false, message: 'Forbidden' }), {
      status: 403,
      headers: { ...cors, 'Content-Type': 'application/json' }
    });
  }
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const staffCode = Deno.env.get('NEW_FAMILY_STAFF_CODE') || '';
  const sessionSecret = Deno.env.get('NEW_FAMILY_SESSION_SECRET') || '';
  const gasUrl = Deno.env.get('NEW_FAMILY_GAS_URL') || DEFAULT_NEW_FAMILY_GAS_URL;
  const gasToken = Deno.env.get('GAS_SHARED_TOKEN') || '';

  if (!supabaseUrl || !serviceRoleKey) {
    return new Response(JSON.stringify({ success: false, message: 'Unavailable' }), {
      status: 503,
      headers: { ...cors, 'Content-Type': 'application/json' }
    });
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  const backupToGas = gasToken
    ? async (action: string, data: Record<string, unknown>) => {
        const res = await fetch(gasUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ action, token: gasToken, data })
        });
        return await res.json();
      }
    : null;

  const edgeRuntime = (globalThis as { EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void } }).EdgeRuntime;
  const deferTask = typeof edgeRuntime?.waitUntil === 'function'
    ? (task: Promise<unknown>) => {
        edgeRuntime.waitUntil!(task);
      }
    : null;

  const handler = createNewFamilyApiHandler({
    staffCode,
    sessionSecret,
    db: createDbOperations(admin),
    backupToGas,
    deferTask,
    limiter: loginLimiter
  });

  const response = await handler(request);
  const headers = new Headers(response.headers);
  for (const [k, v] of Object.entries(cors)) headers.set(k, v);
  return new Response(response.body, { status: response.status, headers });
});
