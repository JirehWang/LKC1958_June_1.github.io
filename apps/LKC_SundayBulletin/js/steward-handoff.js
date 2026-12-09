(function(root) {
  'use strict';

  const STORAGE_KEY = 'lkc_sunday_bulletin_steward_handoff_v1';
  const MAX_AGE_MS = 30 * 60 * 1000;
  const VALID_TARGETS = ['praise', 'reports'];

  function getStorage() {
    try {
      return root.sessionStorage || null;
    } catch (_) {
      return null;
    }
  }

  function save(payload) {
    const storage = getStorage();
    if (!storage) throw new Error('瀏覽器工作階段暫存無法使用，請重新載入後再試');
    if (!payload || !VALID_TARGETS.includes(payload.target)) throw new Error('上傳草稿的目標頁面無效');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(payload.date || ''))) throw new Error('請先選擇有效的主日日期');
    if (!payload.data || typeof payload.data !== 'object' || Array.isArray(payload.data)) {
      throw new Error('上傳草稿內容無效');
    }

    const record = {
      version: 1,
      target: payload.target,
      date: String(payload.date),
      data: payload.data,
      createdAt: Date.now()
    };
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(record));
    } catch (_) {
      throw new Error('草稿暫存失敗，請重新整理頁面後再試');
    }
  }

  function take(target) {
    const storage = getStorage();
    if (!storage) return null;
    let raw = '';
    try {
      raw = storage.getItem(STORAGE_KEY) || '';
    } catch (_) {
      return null;
    }
    if (!raw) return null;

    let record;
    try {
      record = JSON.parse(raw);
    } catch (_) {
      storage.removeItem(STORAGE_KEY);
      return null;
    }
    if (!record || record.version !== 1 || !VALID_TARGETS.includes(record.target)) {
      storage.removeItem(STORAGE_KEY);
      return null;
    }
    if (record.target !== target) return null;

    storage.removeItem(STORAGE_KEY);
    notifyOpener();
    const age = Date.now() - Number(record.createdAt || 0);
    if (age < 0 || age > MAX_AGE_MS) return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(record.date || ''))) return null;
    if (!record.data || typeof record.data !== 'object' || Array.isArray(record.data)) return null;

    return {
      target: record.target,
      date: String(record.date),
      data: record.data
    };
  }

  function notifyOpener() {
    try {
      if (root.opener && !root.opener.closed) {
        root.opener.postMessage({ type: 'lkc-sunday-bulletin-steward-consumed', version: 1 }, root.location.origin);
      }
    } catch (_) {
      // The form still works when the opener is unavailable.
    }
  }

  function clear() {
    const storage = getStorage();
    if (!storage) return false;
    try {
      storage.removeItem(STORAGE_KEY);
      return true;
    } catch (_) {
      return false;
    }
  }

  const api = { save, take, clear };
  root.SundayBulletinStewardHandoff = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
