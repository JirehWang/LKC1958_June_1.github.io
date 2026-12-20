// Staged only: do not enable until credential visibility, legacy write bypasses,
// rate limiting, all callers, and a security review have been addressed.
import {createClient} from 'npm:@supabase/supabase-js@2.112.4';
import {createGroupWriteHandler} from './handler.mjs';
import {createGroupWriteOperations} from './rpc.mjs';

const allowedOrigins = new Set(['https://jirehwang.github.io', 'http://localhost', 'http://127.0.0.1']);

Deno.serve(async (request: Request) => {
  const origin = request.headers.get('Origin') || '';
  let allowed = allowedOrigins.has(origin);
  try {
    const parsed = new URL(origin);
    if (parsed.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(parsed.hostname)) allowed = true;
  } catch (_) { /* origin remains disallowed */ }
  const cors = {
    'Access-Control-Allow-Origin': allowed ? origin : 'https://jirehwang.github.io',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin'
  };
  if (!allowed) return new Response('Forbidden', {status:403, headers:cors});
  if (request.method === 'OPTIONS') return new Response(null, {status:204, headers:cors});
  if (Deno.env.get('LKC_GROUP_WRITE_ENABLED') !== 'true') {
    return new Response('Unavailable', {status:503, headers:cors});
  }
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return new Response('Unavailable', {status:503, headers:cors});
  const admin = createClient(url, key, {auth:{persistSession:false, autoRefreshToken:false}});
  const response = await createGroupWriteHandler(createGroupWriteOperations(admin))(request);
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(cors)) headers.set(name, value);
  return new Response(response.body, {status:response.status, headers});
});
