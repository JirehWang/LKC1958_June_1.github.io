// ⚡ apps/LKC_NewFamily/new-family-supabase.js
// 新家人管理系統已驗證 Edge Function API 客戶端（lkc-new-family-api）
// 所有讀寫皆須通過同工驗證碼核發的 12 小時 HMAC Session Token（存於 sessionStorage）
// 原始資料表 new_family_cases 對匿名與一般瀏覽器完全封閉。

(function(root) {
  const SESSION_TOKEN_KEY = 'lkc_nf_staff_session';
  const SESSION_EXP_KEY = 'lkc_nf_staff_session_exp';
  const PROTECTED_ACTIONS = new Set([
    'getTrackingCases',
    'getClosedCases',
    'submitNewFamily',
    'updateTrackingCase',
    'updateClosedCase',
    'deleteTrackingCase',
    'markTrackingMemberStatuses',
    'closeCases',
    'syncExistingMemberCodes'
  ]);

  function getConfig() {
    return (typeof window !== 'undefined' && (window._SUPABASE_CONFIG || window.SUPABASE_CONFIG)) || {};
  }

  function getEndpointUrl() {
    const cfg = getConfig();
    if (!cfg.url) return '';
    return `${cfg.url.replace(/\/+$/, '')}/functions/v1/lkc-new-family-api`;
  }

  function getSessionToken() {
    try {
      const token = window.sessionStorage.getItem(SESSION_TOKEN_KEY) || '';
      const exp = Number(window.sessionStorage.getItem(SESSION_EXP_KEY) || 0);
      if (!token || !exp || exp <= Date.now()) {
        clearSession();
        return '';
      }
      return token;
    } catch {
      return '';
    }
  }

  function saveSession(token, expiresAt) {
    try {
      window.sessionStorage.setItem(SESSION_TOKEN_KEY, String(token || ''));
      window.sessionStorage.setItem(SESSION_EXP_KEY, String(expiresAt || 0));
    } catch {}
  }

  function clearSession() {
    try {
      window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
      window.sessionStorage.removeItem(SESSION_EXP_KEY);
    } catch {}
  }

  function emitSessionExpired(message) {
    clearSession();
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent('lkc-newfamily-auth-required', { detail: { message } }));
    }
  }

  async function postApi(action, data = {}, extra = {}) {
    const url = getEndpointUrl();
    const cfg = getConfig();
    if (!url || !cfg.anonKey) {
      throw new Error('尚未設定 Supabase API 連線資訊');
    }

    const headers = {
      'Content-Type': 'application/json',
      apikey: cfg.anonKey,
      Authorization: `Bearer ${cfg.anonKey}`
    };

    if (action !== 'login') {
      const token = getSessionToken();
      if (!token) {
        emitSessionExpired('請先輸入同工驗證碼');
        const err = new Error('請先輸入同工驗證碼');
        err.code = 'SESSION_INVALID';
        throw err;
      }
      headers['x-staff-session'] = token;
    }

    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ action, data, ...extra })
    });

    let json = null;
    try {
      json = await response.json();
    } catch {
      json = null;
    }

    if (response.status === 401 || (json && json.code === 'SESSION_INVALID')) {
      emitSessionExpired((json && json.message) || '登入已逾時，請重新輸入驗證碼');
      const err = new Error((json && json.message) || '登入已逾時，請重新輸入驗證碼');
      err.code = 'SESSION_INVALID';
      err.status = 401;
      throw err;
    }

    if (!response.ok || (json && json.success === false)) {
      const err = new Error((json && json.message) || `請求失敗 (${response.status})`);
      err.status = response.status;
      throw err;
    }

    return json;
  }

  const NewFamilyAuth = {
    hasValidSession() {
      return Boolean(getSessionToken());
    },
    async login(code) {
      const res = await postApi('login', {}, { code });
      saveSession(res.token, res.expiresAt);
      return res;
    },
    async verifySession() {
      if (!getSessionToken()) return false;
      try {
        await postApi('verifySession', {});
        return true;
      } catch {
        clearSession();
        return false;
      }
    },
    logout() {
      clearSession();
    }
  };

  const NewFamilySupabaseService = {};
  PROTECTED_ACTIONS.forEach(action => {
    NewFamilySupabaseService[action] = async (payload = {}) => {
      return await postApi(action, payload);
    };
  });

  // 攔截 window.churchAPI，確保所有新家人動作一律經過驗證的 Edge Function
  function setupNewFamilyRouter() {
    if (typeof window.churchAPI === 'function' && !window.churchAPI_original_nf) {
      window.churchAPI_original_nf = window.churchAPI;
      window.churchAPI = async function(action, data = {}) {
        if (PROTECTED_ACTIONS.has(action)) {
          return await postApi(action, data);
        }
        return await window.churchAPI_original_nf(action, data);
      };
    }
  }

  if (typeof window !== 'undefined') {
    window.NewFamilyAuth = NewFamilyAuth;
    window.NewFamilySupabaseService = NewFamilySupabaseService;
    setupNewFamilyRouter();
    window.addEventListener('DOMContentLoaded', setupNewFamilyRouter);
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { NewFamilySupabaseService, NewFamilyAuth };
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
