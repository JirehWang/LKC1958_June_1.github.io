// ⚡ Supabase 前端設定檔 (供 GitHub Pages 前端使用)
// Project URL 與公開 anon public key 是安全公開於前端的

const SUPABASE_URL = "https://ioxlptzwpmczsxboggct.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_By6SrH7lHFwdOCgw8srvUg_swLAM3cz";

// Phase 3 endpoint observability bootstrap. This file is synchronous, while
// the browser collector is an async module on some pages. Keep a small
// compatibility wrapper here so the first Supabase client is observed too.
(function installSupabaseObservabilityBridge(root) {
  if (!root || typeof root !== 'object') return;

  const marker = '__lkcObservabilityDelegatedSource';
  const optionsCache = Object.create(null);

  function text(value, maxLength) {
    if (value === null || value === undefined) return '';
    return String(value).trim().slice(0, maxLength || 800);
  }

  function redact(value) {
    return text(value)
      .replace(/Bearer\s+[^\s]+/gi, 'Bearer [redacted]')
      .replace(/([?&](?:access_token|token|api[_-]?key|password|secret|authorization)=)[^&#\s]*/gi, '$1[redacted]')
      .replace(/((?:token|password|secret|api[_-]?key|authorization)\s*[:=]\s*)[^\s,;]+/gi, '$1[redacted]');
  }

  function sanitizeEndpoint(value) {
    const raw = text(value, 1200);
    if (!raw) return '';
    if (/^(?:data|blob|javascript):/i.test(raw)) {
      return raw.split(':', 1)[0] + ':[redacted]';
    }
    try {
      const base = root.location && root.location.href ? root.location.href : 'http://localhost/';
      const url = new URL(raw, base);
      return (url.origin + url.pathname).slice(0, 400);
    } catch (error) {
      return redact(raw.split(/[?#]/)[0]).slice(0, 400);
    }
  }

  function requestDetails(input, init) {
    const url = typeof input === 'string'
      ? input
      : input && typeof input.url === 'string' ? input.url : '';
    const method = (init && init.method) || (input && input.method) || 'GET';
    return {
      url,
      method: text(method, 20).toUpperCase() || 'GET'
    };
  }

  function detectSystem() {
    const configured = root.__LKC_OBSERVABILITY_CONFIG__ && root.__LKC_OBSERVABILITY_CONFIG__.system;
    if (configured) return configured;
    const pathname = root.location && root.location.pathname ? root.location.pathname : '';
    const match = pathname.match(/\/apps\/([^/]+)/i);
    if (!match) return 'unknown';
    try {
      return decodeURIComponent(match[1]);
    } catch (error) {
      return match[1];
    }
  }

  function failureLevel(status) {
    return status === 404 || status === 408 || status === 429 ? 'warn' : 'error';
  }

  function publish(event) {
    const observer = root.LKCObservability && typeof root.LKCObservability.reportError === 'function'
      ? root.LKCObservability.reportError
      : typeof root.churchLog === 'function' ? root.churchLog : null;
    if (observer) {
      try {
        const result = observer(event);
        if (result && typeof result.catch === 'function') result.catch(() => {});
        return;
      } catch (error) {
        // The host request must continue even if logging is unavailable.
      }
    }
    const pending = Array.isArray(root.__LKC_OBSERVABILITY_PENDING__)
      ? root.__LKC_OBSERVABILITY_PENDING__
      : (root.__LKC_OBSERVABILITY_PENDING__ = []);
    if (pending.length < 50) pending.push(event);
  }

  function createFallbackFetch(system) {
    if (typeof root.fetch !== 'function') return null;
    const baseFetch = root.fetch.bind(root);
    const observedFetch = async function(input, init) {
      const details = requestDetails(input, init);
      const delegatedSource = init && init[marker];
      const nextInit = Object.assign({}, init || {});
      nextInit[marker] = 'supabase';
      try {
        const response = await baseFetch(input, nextInit);
        if (response && response.ok === false && !delegatedSource) {
          const status = Number(response.status) || null;
          publish({
            system,
            source: 'supabase',
            level: failureLevel(status),
            action: 'supabase.fetch.' + details.method.toLowerCase(),
            errorType: status ? 'HTTP_' + status : 'HTTP_REQUEST_FAILED',
            message: 'HTTP request returned ' + (status || 'an unsuccessful response'),
            endpoint: sanitizeEndpoint(details.url),
            meta: { method: details.method, status, ok: Boolean(response.ok) }
          });
        }
        return response;
      } catch (error) {
        if (!delegatedSource) {
          const name = text(error && error.name ? error.name : 'Error', 120) || 'Error';
          const message = redact(error && error.message ? error.message : String(error));
          publish({
            system,
            source: 'supabase',
            level: 'error',
            action: 'supabase.fetch.' + details.method.toLowerCase(),
            errorType: name,
            message: message || 'Supabase request failed',
            endpoint: sanitizeEndpoint(details.url),
            meta: { method: details.method }
          });
        }
        throw error;
      }
    };
    observedFetch.__lkcObservabilitySupabaseWrapped = true;
    observedFetch.__lkcOriginalFetch = baseFetch;
    return observedFetch;
  }

  root.__LKC_OBSERVABILITY_SUPABASE_OPTIONS__ = function(options) {
    const settings = options || {};
    const system = settings.system || detectSystem();
    if (root.LKCObservability && typeof root.LKCObservability.createSupabaseClientOptions === 'function') {
      return root.LKCObservability.createSupabaseClientOptions({ system });
    }
    if (!optionsCache[system]) {
      const fetchImpl = createFallbackFetch(system);
      optionsCache[system] = fetchImpl ? { global: { fetch: fetchImpl } } : {};
    }
    return optionsCache[system];
  };
})(typeof window !== 'undefined' ? window : null);

function wrapSupabaseWriteProxy(client, config) {
  if (!client || typeof client.from !== 'function' || client.__lkcWriteProxyClient) {
    return client;
  }

  const settings = config || {};
  const proxyUrl = settings.writeProxyUrl || (SUPABASE_URL + '/functions/v1/lkc-write-proxy');
  const anonKey = settings.anonKey || SUPABASE_ANON_KEY;
  const fallbackOn404 = settings.fallbackOn404 !== false;
  const fetchFn = settings.fetch || (typeof globalThis !== 'undefined' && typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null);

  function executeOriginal(table, state) {
    let q = client.from(table);
    if (state.op === 'insert') q = q.insert(state.payload);
    else if (state.op === 'update') q = q.update(state.payload);
    else if (state.op === 'upsert') q = q.upsert(state.payload, state.upsertOptions);
    else if (state.op === 'delete') q = q.delete();

    for (const f of state.filters) {
      if (f.type === 'eq') q = q.eq(f.column, f.value);
      else if (f.type === 'neq') q = q.neq(f.column, f.value);
      else if (f.type === 'gte') q = q.gte(f.column, f.value);
      else if (f.type === 'lte') q = q.lte(f.column, f.value);
      else if (f.type === 'is') q = q.is(f.column, f.value);
      else if (f.type === 'in') q = q.in(f.column, f.values);
      else if (f.type === 'or') q = q.or(f.expr);
    }
    if (state.selectAfter !== null) {
      q = state.selectAfter === '' ? q.select() : q.select(state.selectAfter);
    }
    if (state.singleMode === 'single') q = q.single();
    else if (state.singleMode === 'maybeSingle') q = q.maybeSingle();
    return q;
  }

  function createWriteBuilder(table, op, payload, upsertOptions) {
    const state = {
      op,
      payload,
      upsertOptions: upsertOptions || null,
      filters: [],
      selectAfter: null,
      singleMode: null
    };

    let execPromise = null;
    function run() {
      if (execPromise) return execPromise;
      execPromise = (async () => {
        if (!fetchFn) {
          return await executeOriginal(table, state);
        }
        const res = await fetchFn(proxyUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'apikey': anonKey,
            'Authorization': 'Bearer ' + anonKey
          },
          body: JSON.stringify({
            table,
            op: state.op,
            payload: state.payload,
            upsertOptions: state.upsertOptions,
            filters: state.filters,
            selectAfter: state.selectAfter,
            singleMode: state.singleMode
          })
        });

        if (res.status === 404 && fallbackOn404) {
          return await executeOriginal(table, state);
        }

        let body = null;
        try {
          body = await res.json();
        } catch (err) {
          return { data: null, error: { message: 'Write proxy invalid JSON response (HTTP ' + res.status + ')' } };
        }
        if (!res.ok) {
          return {
            data: null,
            error: (body && body.error) || { message: 'Write proxy failed (HTTP ' + res.status + ')' }
          };
        }
        return {
          data: body && body.data !== undefined ? body.data : null,
          error: (body && body.error) || null,
          count: body && body.count !== undefined ? body.count : null
        };
      })();
      return execPromise;
    }

    const builder = {
      eq(column, value) { state.filters.push({ type: 'eq', column, value }); return builder; },
      neq(column, value) { state.filters.push({ type: 'neq', column, value }); return builder; },
      gte(column, value) { state.filters.push({ type: 'gte', column, value }); return builder; },
      lte(column, value) { state.filters.push({ type: 'lte', column, value }); return builder; },
      is(column, value) { state.filters.push({ type: 'is', column, value }); return builder; },
      in(column, values) { state.filters.push({ type: 'in', column, values }); return builder; },
      or(expr) { state.filters.push({ type: 'or', expr }); return builder; },
      select(cols) { state.selectAfter = cols === undefined ? '' : String(cols); return builder; },
      single() { state.singleMode = 'single'; return builder; },
      maybeSingle() { state.singleMode = 'maybeSingle'; return builder; },
      then(onFulfilled, onRejected) { return run().then(onFulfilled, onRejected); },
      catch(onRejected) { return run().catch(onRejected); },
      finally(onFinally) { return run().finally(onFinally); }
    };
    return builder;
  }

  return new Proxy(client, {
    get(target, prop, receiver) {
      if (prop === '__lkcWriteProxyClient') return true;
      if (prop === 'from') {
        return function(table) {
          const tableBuilder = target.from(table);
          return new Proxy(tableBuilder, {
            get(tbTarget, tbProp) {
              if (tbProp === 'insert') return (payload) => createWriteBuilder(table, 'insert', payload);
              if (tbProp === 'update') return (payload) => createWriteBuilder(table, 'update', payload);
              if (tbProp === 'upsert') return (payload, opts) => createWriteBuilder(table, 'upsert', payload, opts);
              if (tbProp === 'delete') return () => createWriteBuilder(table, 'delete', null);
              const val = Reflect.get(tbTarget, tbProp, tbTarget);
              return typeof val === 'function' ? val.bind(tbTarget) : val;
            }
          });
        };
      }
      const value = Reflect.get(target, prop, receiver);
      return typeof value === 'function' ? value.bind(target) : value;
    }
  });
}

if (typeof window !== 'undefined') {
  window._SUPABASE_CONFIG = {
    url: SUPABASE_URL,
    anonKey: SUPABASE_ANON_KEY,
    writeProxyUrl: SUPABASE_URL + '/functions/v1/lkc-write-proxy'
  };
  window.SUPABASE_CONFIG = window._SUPABASE_CONFIG;
  window.wrapSupabaseWriteProxy = wrapSupabaseWriteProxy;
  if (window.supabase && typeof window.supabase.createClient === 'function') {
    if (!window.supabase.createClient.__lkcWriteProxyWrapped) {
      const originalCreateClient = window.supabase.createClient.bind(window.supabase);
      const wrappedCreateClient = function(url, key, options) {
        const rawClient = originalCreateClient(url, key, options);
        return wrapSupabaseWriteProxy(rawClient, window._SUPABASE_CONFIG);
      };
      wrappedCreateClient.__lkcWriteProxyWrapped = true;
      window.supabase.createClient = wrappedCreateClient;
    }
    const options = typeof window.__LKC_OBSERVABILITY_SUPABASE_OPTIONS__ === 'function'
      ? window.__LKC_OBSERVABILITY_SUPABASE_OPTIONS__({})
      : undefined;
    window._supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, options);
  }
}

if (typeof exports !== 'undefined') {
  exports.SUPABASE_URL = SUPABASE_URL;
  exports.SUPABASE_ANON_KEY = SUPABASE_ANON_KEY;
  exports.wrapSupabaseWriteProxy = wrapSupabaseWriteProxy;
}
