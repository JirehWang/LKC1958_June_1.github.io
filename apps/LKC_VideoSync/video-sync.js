(() => {
  const SUPABASE_URL = 'https://ioxlptzwpmczsxboggct.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_By6SrH7lHFwdOCgw8srvUg_swLAM3cz';
  const DEFAULT_CHANNEL_NAME = 'lkc-video-sync';
  const LOBBY_CHANNEL_NAME = 'lkc-video-sync-lobby';
  const DEFAULT_ROOMS = Array.from({ length: 10 }, (_, i) => 'room-' + (i + 1));
  const HOST_KEY_STORAGE = 'lkc_video_sync_host_jwk_v1';
  const HOST_SESSION_META_STORAGE = 'lkc_video_sync_session_meta_v1';
  const HOST_SLIDES_DB_NAME = 'lkc_video_sync_cache';
  const HOST_SLIDES_STORE_NAME = 'slides';
  const VIEWER_SLIDES_DB_NAME = 'lkc_video_sync_viewer_cache';
  const VIEWER_SLIDES_STORE_NAME = 'slides';
  const VIEWER_SLIDES_TTL_MS = 30 * 60 * 1000;
  const HOST_KEY_TTL_MS = 30 * 60 * 1000; // Remove cached key & session 30 minutes after page exit.
  const ROOM_HOLD_MS = 3 * 60 * 1000; // Keep empty exited room marked occupied for 3 minutes.
  const ROOM_IDLE_RELEASE_MS = 30 * 60 * 1000; // Full room release TTL (also holds room while viewers remain).
  const SLIDE_CHUNK_SIZE = 48 * 1024;
  const SLIDE_CHUNK_INTERVAL_MS = 80;
  const REALTIME_EVENTS_PER_SECOND = 15;
  const CLOCK_RESYNC_INTERVAL_MS = 5 * 60 * 1000;

  let sharedSupabaseClient = null;
  function getSharedSupabaseClient() {
    if (sharedSupabaseClient) return sharedSupabaseClient;
    if (!window.supabase || typeof window.supabase.createClient !== 'function') return null;
    sharedSupabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
      realtime: { params: { eventsPerSecond: REALTIME_EVENTS_PER_SECOND } }
    });
    return sharedSupabaseClient;
  }

  let webpSupportedCache = null;
  function supportsWebpEncoding() {
    if (webpSupportedCache !== null) return webpSupportedCache;
    try {
      const c = document.createElement('canvas');
      c.width = 2;
      c.height = 2;
      webpSupportedCache = c.toDataURL('image/webp', 0.7).startsWith('data:image/webp');
    } catch (_) {
      webpSupportedCache = false;
    }
    return webpSupportedCache;
  }

  const ICE_SERVERS = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' }
  ];

  const BITRATE_PRESETS = {
    low: { label: '省流 600k', maxBitrate: 600_000 },
    standard: { label: '標準 1.5M', maxBitrate: 1_500_000 },
    high: { label: '高畫質 3M', maxBitrate: 3_000_000 }
  };

  const SLIDE_QUALITY_PRESETS = {
    low: { label: '省流 800px', maxWidth: 800, quality: 0.65 },
    standard: { label: '標準 1024px', maxWidth: 1024, quality: 0.72 },
    high: { label: '高畫質 1280px', maxWidth: 1280, quality: 0.78 }
  };

  function computePkTag(pk) {
    const raw = String(pk || '').trim();
    if (!raw) return '';
    // Deterministic synchronous 64-bit hash (two 32-bit FNV/DJB lanes) -> 16 hex chars
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;
    for (let i = 0; i < raw.length; i += 1) {
      const c = raw.charCodeAt(i);
      h1 ^= c;
      h1 = Math.imul(h1, 0x01000193);
      h2 ^= c + ((i + 1) << 1);
      h2 = Math.imul(h2, 0x85ebca6b);
    }
    return ((h1 >>> 0).toString(16).padStart(8, '0')) + ((h2 >>> 0).toString(16).padStart(8, '0'));
  }

  async function clearAllHostCache() {
    try { localStorage.removeItem(HOST_KEY_STORAGE); } catch (_) {}
    try { localStorage.removeItem(HOST_SESSION_META_STORAGE); } catch (_) {}
    await clearCachedSlidesDeck();
  }

  function hasWebCrypto() {
    return Boolean(window.crypto && window.crypto.subtle);
  }

  function bytesToBase64Url(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  function base64UrlToBytes(str) {
    const padded = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const bin = atob(padded + '='.repeat(padLen));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
    return out;
  }

  function canonicalizeValue(val) {
    if (val === null || val === undefined) return val;
    if (typeof val === 'object') {
      if (typeof val.toJSON === 'function') {
        return canonicalizeValue(val.toJSON());
      }
      if (Array.isArray(val)) {
        return val.map(canonicalizeValue);
      }
      const out = {};
      Object.keys(val).sort().forEach((k) => {
        if (val[k] !== undefined) out[k] = canonicalizeValue(val[k]);
      });
      return out;
    }
    return val;
  }

  function canonicalMessage(event, payload) {
    const copy = {};
    Object.keys(payload || {})
      .filter((k) => k !== 'sig' && payload[k] !== undefined)
      .sort()
      .forEach((k) => { copy[k] = canonicalizeValue(payload[k]); });
    return event + '|' + JSON.stringify(copy);
  }

  function openSlidesDb() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      const req = window.indexedDB.open(HOST_SLIDES_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(HOST_SLIDES_STORE_NAME)) {
          db.createObjectStore(HOST_SLIDES_STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
    });
  }

  async function saveCachedSlidesDeck(deck) {
    try {
      const db = await openSlidesDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(HOST_SLIDES_STORE_NAME, 'readwrite');
        tx.objectStore(HOST_SLIDES_STORE_NAME).put(deck, 'current');
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
      return true;
    } catch (_) {
      return false;
    }
  }

  async function loadCachedSlidesDeck() {
    try {
      const db = await openSlidesDb();
      const data = await new Promise((resolve, reject) => {
        const tx = db.transaction(HOST_SLIDES_STORE_NAME, 'readonly');
        const req = tx.objectStore(HOST_SLIDES_STORE_NAME).get('current');
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
      db.close();
      return data;
    } catch (_) {
      return null;
    }
  }

  function openViewerSlidesDb() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      const req = window.indexedDB.open(VIEWER_SLIDES_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(VIEWER_SLIDES_STORE_NAME)) {
          db.createObjectStore(VIEWER_SLIDES_STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
    });
  }

  async function saveViewerSlideCache(deckId, slideIndex, dataUrl) {
    if (!deckId || !Number.isInteger(slideIndex) || !dataUrl) return false;
    try {
      const db = await openViewerSlidesDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(VIEWER_SLIDES_STORE_NAME, 'readwrite');
        tx.objectStore(VIEWER_SLIDES_STORE_NAME).put(
          { deckId, slideIndex, dataUrl, savedAt: Date.now() },
          deckId + ':' + slideIndex
        );
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
      return true;
    } catch (_) {
      return false;
    }
  }

  async function loadViewerDeckCache(deckId) {
    if (!deckId) return new Map();
    const result = new Map();
    try {
      const db = await openViewerSlidesDb();
      const now = Date.now();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(VIEWER_SLIDES_STORE_NAME, 'readwrite');
        const store = tx.objectStore(VIEWER_SLIDES_STORE_NAME);
        const req = store.openCursor();
        req.onsuccess = (e) => {
          const cursor = e.target.result;
          if (!cursor) return;
          const val = cursor.value;
          const expired = !val || !val.savedAt || (now - val.savedAt) >= VIEWER_SLIDES_TTL_MS;
          if (expired || val.deckId !== deckId) {
            store.delete(cursor.key);
          } else if (Number.isInteger(val.slideIndex) && val.dataUrl) {
            result.set(val.slideIndex, val.dataUrl);
          }
          cursor.continue();
        };
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch (_) {}
    return result;
  }

  async function clearViewerSlidesCache() {
    try {
      const db = await openViewerSlidesDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(VIEWER_SLIDES_STORE_NAME, 'readwrite');
        tx.objectStore(VIEWER_SLIDES_STORE_NAME).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
      return true;
    } catch (_) {
      return false;
    }
  }

  async function clearCachedSlidesDeck() {
    try {
      const db = await openSlidesDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(HOST_SLIDES_STORE_NAME, 'readwrite');
        tx.objectStore(HOST_SLIDES_STORE_NAME).delete('current');
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
      return true;
    } catch (_) {
      return false;
    }
  }

  function isMetaExpired(parsed, now) {
    if (!parsed || typeof parsed !== 'object') return true;
    const lastExitAt = Number(parsed.lastExitAt) || 0;
    const lastActiveAt = Number(parsed.lastActiveAt) || 0;
    const expiredByExit = lastExitAt > 0 && (now - lastExitAt) >= HOST_KEY_TTL_MS;
    const expiredByInactivity = !lastExitAt && lastActiveAt > 0 && (now - lastActiveAt) >= HOST_KEY_TTL_MS;
    return expiredByExit || expiredByInactivity;
  }

  function readHostSessionMeta() {
    try {
      const raw = localStorage.getItem(HOST_SESSION_META_STORAGE);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function writeHostSessionMeta(patch, nowOverride) {
    const now = typeof nowOverride === 'number' ? nowOverride : Date.now();
    try {
      const prev = readHostSessionMeta() || {};
      const next = {
        ...prev,
        ...patch,
        lastActiveAt: now,
        lastExitAt: null
      };
      localStorage.setItem(HOST_SESSION_META_STORAGE, JSON.stringify(next));
      return next;
    } catch (_) {
      return null;
    }
  }

  function markHostSessionExit(nowOverride) {
    const now = typeof nowOverride === 'number' ? nowOverride : Date.now();
    try {
      const prev = readHostSessionMeta();
      if (!prev) return false;
      prev.lastExitAt = now;
      localStorage.setItem(HOST_SESSION_META_STORAGE, JSON.stringify(prev));
      return true;
    } catch (_) {
      return false;
    }
  }

  function clearHostSessionIfExpired(nowOverride) {
    const now = typeof nowOverride === 'number' ? nowOverride : Date.now();
    const meta = readHostSessionMeta();
    if (!meta) return false;
    if (isMetaExpired(meta, now)) {
      try { localStorage.removeItem(HOST_SESSION_META_STORAGE); } catch (_) {}
      clearCachedSlidesDeck();
      return true;
    }
    return false;
  }

  async function restoreHostSession(nowOverride) {
    const now = typeof nowOverride === 'number' ? nowOverride : Date.now();
    const meta = readHostSessionMeta();
    if (!meta) return { meta: null, slidesDeck: null, expired: false };
    if (isMetaExpired(meta, now)) {
      try { localStorage.removeItem(HOST_SESSION_META_STORAGE); } catch (_) {}
      await clearCachedSlidesDeck();
      return { meta: null, slidesDeck: null, expired: true };
    }
    const slidesDeck = await loadCachedSlidesDeck();
    writeHostSessionMeta({}, now);
    return { meta, slidesDeck, expired: false };
  }

  function clearHostKeyIfExpired(nowOverride) {
    const now = typeof nowOverride === 'number' ? nowOverride : Date.now();
    try {
      const raw = localStorage.getItem(HOST_KEY_STORAGE);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      const lastExitAt = Number(parsed && parsed.lastExitAt) || 0;
      const lastActiveAt = Number(parsed && parsed.lastActiveAt) || 0;
      const expiredByExit = lastExitAt > 0 && (now - lastExitAt) >= HOST_KEY_TTL_MS;
      const expiredByInactivity = !lastExitAt && lastActiveAt > 0 && (now - lastActiveAt) >= HOST_KEY_TTL_MS;
      if (expiredByExit || expiredByInactivity || !parsed.priv || !parsed.pub) {
        localStorage.removeItem(HOST_KEY_STORAGE);
        return true;
      }
      return false;
    } catch (_) {
      try { localStorage.removeItem(HOST_KEY_STORAGE); } catch (__) {}
      return true;
    }
  }

  function markHostKeyExit(nowOverride) {
    const now = typeof nowOverride === 'number' ? nowOverride : Date.now();
    try {
      const raw = localStorage.getItem(HOST_KEY_STORAGE);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      parsed.lastExitAt = now;
      localStorage.setItem(HOST_KEY_STORAGE, JSON.stringify(parsed));
      return true;
    } catch (_) {
      return false;
    }
  }

  function touchHostKeyActive(nowOverride) {
    const now = typeof nowOverride === 'number' ? nowOverride : Date.now();
    try {
      const raw = localStorage.getItem(HOST_KEY_STORAGE);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      parsed.lastExitAt = null;
      parsed.lastActiveAt = now;
      localStorage.setItem(HOST_KEY_STORAGE, JSON.stringify(parsed));
      return true;
    } catch (_) {
      return false;
    }
  }

  async function loadOrCreateHostKeyPair(forceReset, nowOverride) {
    if (!hasWebCrypto()) return null;
    const now = typeof nowOverride === 'number' ? nowOverride : Date.now();
    let rotatedReason = forceReset ? 'manual' : null;

    if (!forceReset) {
      const wasExpired = clearHostKeyIfExpired(now);
      if (wasExpired) {
        rotatedReason = 'expired';
      } else {
        try {
          const raw = localStorage.getItem(HOST_KEY_STORAGE);
          if (raw) {
            const parsed = JSON.parse(raw);
            const privateKey = await window.crypto.subtle.importKey(
              'jwk',
              parsed.priv,
              { name: 'ECDSA', namedCurve: 'P-256' },
              true,
              ['sign']
            );
            const publicKey = await window.crypto.subtle.importKey(
              'jwk',
              parsed.pub,
              { name: 'ECDSA', namedCurve: 'P-256' },
              true,
              ['verify']
            );
            const spki = await window.crypto.subtle.exportKey('spki', publicKey);
            touchHostKeyActive(now);
            return {
              privateKey,
              publicKey,
              publicKeyParam: bytesToBase64Url(new Uint8Array(spki)),
              rotatedReason: null
            };
          }
        } catch (_) {
          rotatedReason = 'expired';
        }
      }
    }

    const kp = await window.crypto.subtle.generateKey(
      { name: 'ECDSA', namedCurve: 'P-256' },
      true,
      ['sign', 'verify']
    );
    const privJwk = await window.crypto.subtle.exportKey('jwk', kp.privateKey);
    const pubJwk = await window.crypto.subtle.exportKey('jwk', kp.publicKey);
    const spki = await window.crypto.subtle.exportKey('spki', kp.publicKey);
    try {
      localStorage.setItem(HOST_KEY_STORAGE, JSON.stringify({
        priv: privJwk,
        pub: pubJwk,
        createdAt: now,
        lastActiveAt: now,
        lastExitAt: null
      }));
    } catch (_) {}
    return {
      privateKey: kp.privateKey,
      publicKey: kp.publicKey,
      publicKeyParam: bytesToBase64Url(new Uint8Array(spki)),
      rotatedReason
    };
  }

  async function importPublicKeyFromHash() {
    if (!hasWebCrypto()) return { publicKey: null, hasParam: false };
    try {
      const hash = window.location.hash.replace(/^#/, '');
      const params = new URLSearchParams(hash);
      const pk = params.get('pk');
      if (!pk) return { publicKey: null, hasParam: false };
      const bytes = base64UrlToBytes(pk);
      const publicKey = await window.crypto.subtle.importKey(
        'spki',
        bytes.buffer,
        { name: 'ECDSA', namedCurve: 'P-256' },
        true,
        ['verify']
      );
      return { publicKey, hasParam: true };
    } catch (_) {
      return { publicKey: null, hasParam: true, invalid: true };
    }
  }

  async function signEventPayload(privateKey, event, payload) {
    const enc = new TextEncoder();
    const data = enc.encode(canonicalMessage(event, payload));
    const sigBuf = await window.crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, privateKey, data);
    return bytesToBase64Url(new Uint8Array(sigBuf));
  }

  async function verifyEventPayload(publicKey, event, payload) {
    if (!payload || typeof payload.sig !== 'string' || !payload.sig) return false;
    try {
      const enc = new TextEncoder();
      const data = enc.encode(canonicalMessage(event, payload));
      const sigBytes = base64UrlToBytes(payload.sig);
      return await window.crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, publicKey, sigBytes, data);
    } catch (_) {
      return false;
    }
  }

  function sanitizeRoom(raw) {
    return String(raw || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32);
  }

  function getRoomFromUrl() {
    try {
      const params = new URLSearchParams(window.location.search);
      return sanitizeRoom(params.get('room') || '');
    } catch (_) {
      return '';
    }
  }

  function getChannelName(roomOverride) {
    const room = roomOverride !== undefined ? sanitizeRoom(roomOverride) : getRoomFromUrl();
    return room ? (DEFAULT_CHANNEL_NAME + '-' + room) : DEFAULT_CHANNEL_NAME;
  }

  function parseYouTubeId(input) {
    const raw = String(input || '').trim();
    if (!raw) return null;
    if (/^[A-Za-z0-9_-]{11}$/.test(raw)) return raw;

    try {
      const normalized = /^https?:\/\//i.test(raw) ? raw : 'https://' + raw;
      const url = new URL(normalized);
      const host = url.hostname.replace(/^www\.|^m\./i, '').toLowerCase();

      if (host === 'youtu.be') {
        const seg = url.pathname.split('/').filter(Boolean)[0] || '';
        return /^[A-Za-z0-9_-]{11}$/.test(seg) ? seg : null;
      }

      if (host === 'youtube.com' || host === 'youtube-nocookie.com' || host === 'music.youtube.com') {
        const v = url.searchParams.get('v');
        if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;

        const parts = url.pathname.split('/').filter(Boolean);
        if (parts.length >= 2 && ['embed', 'shorts', 'live', 'v'].includes(parts[0])) {
          const candidate = parts[1];
          return /^[A-Za-z0-9_-]{11}$/.test(candidate) ? candidate : null;
        }
      }
    } catch (_) {
      return null;
    }

    return null;
  }

  function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
    const total = Math.floor(seconds);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return h > 0 ? h + ':' + pad(m) + ':' + pad(s) : m + ':' + pad(s);
  }

  function naturalCompare(a, b) {
    return String(a || '').localeCompare(String(b || ''), undefined, { numeric: true, sensitivity: 'base' });
  }

  function compressCanvasToDataUrl(sourceCanvas, presetKey) {
    const preset = SLIDE_QUALITY_PRESETS[presetKey] || SLIDE_QUALITY_PRESETS.standard;
    const srcW = sourceCanvas.width || 1;
    const srcH = sourceCanvas.height || 1;
    const mime = supportsWebpEncoding() ? 'image/webp' : 'image/jpeg';

    function encode(maxW, q) {
      const scale = Math.min(1, maxW / srcW);
      const w = Math.max(1, Math.round(srcW * scale));
      const h = Math.max(1, Math.round(srcH * scale));
      const out = document.createElement('canvas');
      out.width = w;
      out.height = h;
      const ctx = out.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(sourceCanvas, 0, 0, w, h);
      return out.toDataURL(mime, q);
    }

    let dataUrl = encode(preset.maxWidth, preset.quality);
    if (dataUrl.length > 180 * 1024) {
      dataUrl = encode(Math.min(preset.maxWidth, 960), Math.min(preset.quality, 0.58));
    }
    if (dataUrl.length > 240 * 1024) {
      dataUrl = encode(800, 0.48);
    }
    return dataUrl;
  }

  function createVideoSyncClient({
    role,
    roomName,
    pkTag,
    hostPrivateKey,
    viewerVerifyKey,
    requireSignature,
    onState,
    onPresence,
    onStatus,
    onSignal,
    onViewerJoin,
    onViewerLeave,
    onSlideChunk,
    onSlideRequest,
    shouldSkipSlideChunk,
    onClockSync,
    onLifecycle,
    onSecurityReject
  }) {
    const channelName = getChannelName(roomName);
    const clientId = role + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);

    let privateKey = hostPrivateKey || null;
    let verifyKey = viewerVerifyKey || null;
    let strictSig = Boolean(requireSignature);
    let currentPkTag = String(pkTag || '');
    let isSessionEnded = false;

    const sb = getSharedSupabaseClient();
    if (!sb) {
      if (onStatus) onStatus('offline');
      return {
        clientId,
        channelName,
        sendState: () => false,
        sendLifecycle: () => Promise.resolve(false),
        sendSignal() {},
        sendSlideDataUrl() {},
        cancelSlideSends() {},
        requestSlide() {},
        requestState() {},
        setHostPrivateKey() {},
        setPkTag() {},
        setViewerVerifyKey() {},
        getSyncStats: () => ({ rttMs: null, oneWayMs: 0, hostClockOffsetMs: 0, hasClockSync: false }),
        estimateHostNow: () => Date.now(),
        isConnected: () => false,
        destroy() {}
      };
    }

    let lastUpdatedAt = 0;
    let isSubscribed = false;
    let isDestroyed = false;
    let channel = null;
    let reconnectTimer = null;
    let clockResyncTimer = null;
    let knownViewerIds = new Set();
    const activeSlideSends = new Map(); // key -> { startedAt, cancelled }

    // Clock / RTT sync state (NTP-style best minimum RTT sample)
    const pendingPings = new Map();
    let bestRttMs = null;
    let hostClockOffsetMs = 0;
    let hasClockSync = false;

    function getSyncStats() {
      return {
        rttMs: bestRttMs !== null ? Math.round(bestRttMs) : null,
        oneWayMs: bestRttMs !== null ? Math.round(Math.min(800, bestRttMs / 2)) : 0,
        hostClockOffsetMs: Math.round(hostClockOffsetMs),
        hasClockSync
      };
    }

    function estimateHostNow() {
      return Date.now() + hostClockOffsetMs;
    }

    function readPresence() {
      if (!channel) return;
      const state = channel.presenceState();
      let hostCount = 0;
      let viewerCount = 0;
      const nextViewerIds = new Set();
      const hostPkTags = [];
      const viewerPkTags = [];

      Object.keys(state).forEach((key) => {
        const metas = state[key] || [];
        metas.forEach((meta) => {
          if (meta.role === 'host') {
            hostCount += 1;
            if (meta.pkTag) hostPkTags.push(String(meta.pkTag));
          } else if (meta.role === 'viewer') {
            viewerCount += 1;
            nextViewerIds.add(key);
            if (meta.pkTag) viewerPkTags.push(String(meta.pkTag));
          }
        });
      });

      if (role === 'host' && onViewerLeave) {
        knownViewerIds.forEach((prevId) => {
          if (!nextViewerIds.has(prevId)) onViewerLeave(prevId);
        });
      }
      knownViewerIds = nextViewerIds;

      if (onPresence) {
        onPresence({
          hasHost: hostCount > 0,
          hostCount,
          viewerCount,
          viewerIds: Array.from(nextViewerIds),
          hostPkTags,
          viewerPkTags
        });
      }
    }

    function scheduleReconnect() {
      if (isDestroyed || isSessionEnded || reconnectTimer) return;
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        if (!isDestroyed && !isSessionEnded && !isSubscribed) connect();
      }, 1800);
    }

    function rawSend(event, payload) {
      if (!channel || !isSubscribed) return false;
      channel.send({ type: 'broadcast', event, payload });
      return true;
    }

    async function signedSend(event, payload) {
      if (!channel || !isSubscribed) return false;
      if (role === 'host' && privateKey) {
        try {
          const sig = await signEventPayload(privateKey, event, payload);
          return rawSend(event, { ...payload, sig });
        } catch (_) {
          return false;
        }
      }
      return rawSend(event, payload);
    }

    async function checkIncoming(event, payload) {
      if (role !== 'viewer' || !strictSig) return true;
      if (!verifyKey) return false;
      const valid = await verifyEventPayload(verifyKey, event, payload);
      if (!valid && onSecurityReject) onSecurityReject(event);
      return valid;
    }

    function sendPing() {
      if (role !== 'viewer' || !isSubscribed) return;
      const pingId = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
      pendingPings.set(pingId, { t0Perf: performance.now(), t0Epoch: Date.now() });
      rawSend('sync_ping', { pingId, viewerId: clientId });
      // Cleanup old pings
      if (pendingPings.size > 12) {
        const firstKey = pendingPings.keys().next().value;
        pendingPings.delete(firstKey);
      }
    }

    let lastClockSyncAt = 0;

    function runInitialPings() {
      const now = Date.now();
      if (hasClockSync && now - lastClockSyncAt < 300000) return;
      lastClockSyncAt = now;
      sendPing();
      setTimeout(sendPing, 500);
    }

    function requestState() {
      rawSend('request_video_state', { viewerId: clientId });
    }

    function requestSlide(deckId, slideIndex) {
      if (!deckId || !Number.isInteger(slideIndex)) return;
      rawSend('request_slide', { deckId, slideIndex, viewerId: clientId });
    }

    function cancelSlideSends(keepDeckId, keepSlideIndex) {
      const keepKey = (keepDeckId && Number.isInteger(keepSlideIndex))
        ? (keepDeckId + ':' + keepSlideIndex)
        : '';
      activeSlideSends.forEach((entry, key) => {
        if (key !== keepKey && entry) entry.cancelled = true;
      });
    }

    function sendSlideDataUrl({ deckId, slideIndex, totalSlides, label, dataUrl, onComplete }) {
      if (!channel || !isSubscribed || !deckId || !dataUrl) return;
      const key = deckId + ':' + slideIndex;
      const existing = activeSlideSends.get(key);
      if (existing && !existing.cancelled && (Date.now() - existing.startedAt) < 10000) return;
      const sendToken = { startedAt: Date.now(), cancelled: false };
      activeSlideSends.set(key, sendToken);

      const totalChunks = Math.ceil(dataUrl.length / SLIDE_CHUNK_SIZE);
      const sendId = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
      let idx = 0;

      function sendNext() {
        if (isDestroyed || isSessionEnded || sendToken.cancelled || !channel || !isSubscribed || idx >= totalChunks) {
          if (activeSlideSends.get(key) === sendToken) activeSlideSends.delete(key);
          return;
        }
        const chunk = dataUrl.slice(idx * SLIDE_CHUNK_SIZE, (idx + 1) * SLIDE_CHUNK_SIZE);
        signedSend('slide_chunk', {
          deckId,
          sendId,
          slideIndex,
          totalSlides,
          label: label || '',
          chunkIndex: idx,
          totalChunks,
          data: chunk
        });
        idx += 1;
        if (idx < totalChunks) {
          setTimeout(sendNext, SLIDE_CHUNK_INTERVAL_MS);
        } else {
          if (activeSlideSends.get(key) === sendToken) activeSlideSends.delete(key);
          if (!sendToken.cancelled && typeof onComplete === 'function') {
            onComplete({ deckId, slideIndex, totalChunks });
          }
        }
      }

      sendNext();
    }

    function connect() {
      if (isDestroyed) return;
      if (channel) {
        try { sb.removeChannel(channel); } catch (_) {}
        channel = null;
      }

      isSubscribed = false;
      channel = sb.channel(channelName, {
        config: {
          broadcast: { self: false },
          presence: { key: clientId }
        }
      });

      channel
        .on('broadcast', { event: 'video_state' }, async ({ payload }) => {
          if (!payload || typeof payload !== 'object') return;
          if (!(await checkIncoming('video_state', payload))) return;
          const ts = Number(payload.updatedAt) || Date.now();
          if (ts >= lastUpdatedAt) {
            lastUpdatedAt = ts;
            if (onState) onState(payload, performance.now());
          }
        })
        .on('broadcast', { event: 'request_video_state' }, ({ payload }) => {
          if (role === 'host' && isSubscribed && onViewerJoin) {
            const viewerId = payload && payload.viewerId ? String(payload.viewerId) : null;
            onViewerJoin(viewerId);
          }
        })
        .on('broadcast', { event: 'sync_ping' }, ({ payload }) => {
          if (role === 'host' && isSubscribed && payload && payload.pingId && payload.viewerId) {
            signedSend('sync_pong', {
              to: payload.viewerId,
              pingId: payload.pingId,
              hostNow: Date.now()
            });
          }
        })
        .on('broadcast', { event: 'sync_pong' }, async ({ payload }) => {
          if (role !== 'viewer' || !payload || payload.to !== clientId) return;
          if (!(await checkIncoming('sync_pong', payload))) return;
          const info = pendingPings.get(payload.pingId);
          if (!info) return;
          pendingPings.delete(payload.pingId);
          const rtt = Math.max(0, performance.now() - info.t0Perf);
          const estOffset = Number(payload.hostNow) - (info.t0Epoch + rtt / 2);
          // Favor lower RTT samples for minimal jitter; gently accept slower samples if never synced.
          if (bestRttMs === null || rtt <= bestRttMs * 1.15) {
            bestRttMs = bestRttMs === null ? rtt : Math.min(bestRttMs, rtt);
            hostClockOffsetMs = estOffset;
            hasClockSync = true;
            if (onClockSync) onClockSync(getSyncStats());
          }
        })
        .on('broadcast', { event: 'slide_chunk' }, async ({ payload }) => {
          if (!payload || typeof payload !== 'object') return;
          // Skip expensive ECDSA verification when the viewer already has this exact slide cached.
          if (role === 'viewer' && typeof shouldSkipSlideChunk === 'function' && shouldSkipSlideChunk(payload)) {
            return;
          }
          if (!(await checkIncoming('slide_chunk', payload))) return;
          if (onSlideChunk) onSlideChunk(payload);
        })
        .on('broadcast', { event: 'request_slide' }, ({ payload }) => {
          if (role === 'host' && isSubscribed && onSlideRequest && payload) {
            onSlideRequest(payload);
          }
        })
        .on('broadcast', { event: 'rtc_signal' }, async ({ payload }) => {
          if (!payload || payload.to !== clientId) return;
          if (role === 'viewer' && !(await checkIncoming('rtc_signal', payload))) return;
          if (onSignal) onSignal(payload);
        })
        .on('broadcast', { event: 'room_lifecycle' }, async ({ payload }) => {
          if (!payload || typeof payload !== 'object') return;
          if (role === 'viewer' && !(await checkIncoming('room_lifecycle', payload))) return;
          if (onLifecycle) onLifecycle(payload);
        })
        .on('presence', { event: 'sync' }, readPresence)
        .subscribe(async (status) => {
          if (status === 'SUBSCRIBED') {
            isSubscribed = true;
            if (reconnectTimer) {
              clearTimeout(reconnectTimer);
              reconnectTimer = null;
            }
            if (onStatus) onStatus('connected');

            // Register presence ONCE per connection to avoid rate limits.
            try {
              const meta = { role };
              if (currentPkTag) meta.pkTag = currentPkTag;
              await channel.track(meta);
            } catch (_) {}

            if (role === 'viewer') {
              runInitialPings();
              requestState();
              if (!clockResyncTimer) {
                clockResyncTimer = setInterval(() => {
                  if (!isDestroyed && !isSessionEnded && isSubscribed && document.visibilityState === 'visible') {
                    lastClockSyncAt = Date.now();
                    sendPing();
                  }
                }, CLOCK_RESYNC_INTERVAL_MS);
              }
            }
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            isSubscribed = false;
            if (!isDestroyed && !isSessionEnded) {
              if (onStatus) onStatus('reconnecting');
              scheduleReconnect();
            }
          }
        });
    }

    function handleVisibility() {
      if (document.visibilityState === 'visible' && !isDestroyed && !isSessionEnded) {
        if (!isSubscribed) connect();
        else if (role === 'viewer') {
          runInitialPings();
          requestState();
        }
      }
    }

    function handleOnline() {
      if (!isDestroyed && !isSessionEnded && !isSubscribed) connect();
    }

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', handleOnline);

    connect();

    return {
      clientId,
      channelName,
      isConnected: () => isSubscribed,
      getSyncStats,
      estimateHostNow,
      setHostPrivateKey(key) { privateKey = key || null; },
      setPkTag(nextTag) {
        const tag = String(nextTag || '');
        if (tag === currentPkTag) return;
        currentPkTag = tag;
        if (channel && isSubscribed) {
          try {
            const meta = { role };
            if (currentPkTag) meta.pkTag = currentPkTag;
            channel.track(meta);
          } catch (_) {}
        }
      },
      setViewerVerifyKey(key, require) {
        verifyKey = key || null;
        strictSig = Boolean(require);
      },
      sendState(state) {
        if (!isSubscribed || isSessionEnded) return false;
        const ts = Date.now();
        lastUpdatedAt = Math.max(lastUpdatedAt + 1, ts);
        signedSend('video_state', { ...state, hostId: clientId, sentAt: ts, updatedAt: lastUpdatedAt });
        return true;
      },
      sendLifecycle(payload) {
        if (!isSubscribed) return Promise.resolve(false);
        return signedSend('room_lifecycle', { ...(payload || {}), hostId: clientId, sentAt: Date.now() });
      },
      sendSignal(to, kind, data) {
        if (!to) return;
        const plainData = (data && typeof data.toJSON === 'function') ? data.toJSON() : data;
        const payload = { to, from: clientId, kind, data: plainData };
        if (role === 'host') signedSend('rtc_signal', payload);
        else rawSend('rtc_signal', payload);
      },
      sendSlideDataUrl,
      cancelSlideSends,
      requestSlide,
      requestState,
      destroy(opts) {
        isDestroyed = true;
        if (opts && opts.ended) isSessionEnded = true;
        activeSlideSends.forEach((entry) => { if (entry) entry.cancelled = true; });
        activeSlideSends.clear();
        document.removeEventListener('visibilitychange', handleVisibility);
        window.removeEventListener('online', handleOnline);
        if (reconnectTimer) clearTimeout(reconnectTimer);
        if (clockResyncTimer) { clearInterval(clockResyncTimer); clockResyncTimer = null; }
        if (channel) {
          try { channel.untrack(); } catch (_) {}
          try { sb.removeChannel(channel); } catch (_) {}
        }
      }
    };
  }

  function createLocalBroadcaster({ videoEl, syncClient, onPeerCountChange, onError }) {
    let audioCtx = null;
    let sourceNode = null;
    let hostGainNode = null;
    let mediaDestNode = null;
    let combinedStream = null;
    let videoTrack = null;
    let externalStream = null;
    let externalEndedHandler = null;
    let sourceKind = 'file'; // 'file' | 'screen'
    let isActive = false;
    let currentBitrate = BITRATE_PRESETS.standard.maxBitrate;
    let hostVolume = 1;
    let hostMuted = false;

    const peers = new Map();

    function notifyPeerCount() {
      if (!onPeerCountChange) return;
      let connected = 0;
      peers.forEach(({ pc }) => {
        if (pc.connectionState === 'connected' || pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
          connected += 1;
        }
      });
      onPeerCountChange({ total: peers.size, connected });
    }

    function ensureAudioGraph() {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;

      if (!audioCtx) {
        audioCtx = new AudioCtx();
        sourceNode = audioCtx.createMediaElementSource(videoEl);
        hostGainNode = audioCtx.createGain();
        mediaDestNode = audioCtx.createMediaStreamDestination();

        sourceNode.connect(hostGainNode);
        hostGainNode.connect(audioCtx.destination);
        sourceNode.connect(mediaDestNode);
      }

      applyHostGain();
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      return mediaDestNode.stream;
    }

    function applyHostGain() {
      if (!hostGainNode) return;
      hostGainNode.gain.value = hostMuted ? 0 : hostVolume;
    }

    function getCaptureFn() {
      if (typeof videoEl.captureStream === 'function') return () => videoEl.captureStream();
      if (typeof videoEl.mozCaptureStream === 'function') return () => videoEl.mozCaptureStream();
      return null;
    }

    async function applyBitrateToPc(pc) {
      const sender = pc.getSenders().find((s) => s.track && s.track.kind === 'video');
      if (!sender || typeof sender.getParameters !== 'function') return;
      try {
        const params = sender.getParameters();
        if (!params.encodings || params.encodings.length === 0) params.encodings = [{}];
        params.encodings[0].maxBitrate = currentBitrate;
        await sender.setParameters(params);
      } catch (_) {}
    }

    function prepareStream() {
      const captureFn = getCaptureFn();
      if (!captureFn) {
        throw new Error('此瀏覽器不支援本地影片串流擷取（captureStream）。請使用電腦版 Chrome、Edge 或 Firefox 作為主控端。');
      }

      videoEl.muted = false;
      videoEl.volume = 1;

      const rawStream = captureFn();
      const vTracks = rawStream.getVideoTracks();
      if (!vTracks.length) {
        throw new Error('目前尚未讀取到影片畫面，請先按下播放或確認影片格式（建議 MP4 / H.264）。');
      }
      videoTrack = vTracks[0];

      const audioStream = ensureAudioGraph();
      const aTracks = audioStream && audioStream.getAudioTracks().length
        ? audioStream.getAudioTracks()
        : rawStream.getAudioTracks();

      combinedStream = new MediaStream([...vTracks, ...aTracks]);
      return combinedStream;
    }

    async function connectToViewer(viewerId) {
      if (!isActive || !viewerId || !combinedStream) return;
      closePeer(viewerId, false);

      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      const entry = { pc, iceQueue: [] };
      peers.set(viewerId, entry);

      combinedStream.getTracks().forEach((track) => {
        pc.addTrack(track, combinedStream);
      });

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          syncClient.sendSignal(viewerId, 'ice', event.candidate);
        }
      };

      const onStateChange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed' || pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'closed') {
          closePeer(viewerId, false);
        } else {
          notifyPeerCount();
        }
      };
      pc.onconnectionstatechange = onStateChange;
      pc.oniceconnectionstatechange = onStateChange;

      notifyPeerCount();

      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await applyBitrateToPc(pc);
        syncClient.sendSignal(viewerId, 'offer', pc.localDescription);
      } catch (err) {
        if (onError) onError('建立連線失敗：' + (err && err.message ? err.message : err));
        closePeer(viewerId, false);
      }
    }

    async function handleSignal(payload) {
      const { from, kind, data } = payload;
      if (kind === 'bye') {
        closePeer(from, false);
        return;
      }
      const entry = peers.get(from);
      if (!entry) return;
      const { pc, iceQueue } = entry;

      try {
        if (kind === 'answer' && data) {
          await pc.setRemoteDescription(new RTCSessionDescription(data));
          while (iceQueue.length) {
            const c = iceQueue.shift();
            await pc.addIceCandidate(new RTCIceCandidate(c));
          }
          await applyBitrateToPc(pc);
        } else if (kind === 'ice' && data) {
          if (pc.remoteDescription && pc.remoteDescription.type) {
            await pc.addIceCandidate(new RTCIceCandidate(data));
          } else {
            iceQueue.push(data);
          }
        }
      } catch (_) {}
    }

    function closePeer(viewerId, notify) {
      const entry = peers.get(viewerId);
      if (!entry) return;
      peers.delete(viewerId);
      if (notify) syncClient.sendSignal(viewerId, 'bye', null);
      try { entry.pc.close(); } catch (_) {}
      notifyPeerCount();
    }

    function cleanupExternalStream() {
      if (externalStream) {
        externalStream.getTracks().forEach((t) => {
          if (externalEndedHandler && t.kind === 'video') {
            try { t.removeEventListener('ended', externalEndedHandler); } catch (_) {}
          }
          try { t.stop(); } catch (_) {}
        });
        externalStream = null;
      }
      externalEndedHandler = null;
    }

    function stop() {
      isActive = false;
      Array.from(peers.keys()).forEach((id) => closePeer(id, true));
      cleanupExternalStream();
      if (videoTrack) {
        try { videoTrack.stop(); } catch (_) {}
        videoTrack = null;
      }
      combinedStream = null;
      sourceKind = 'file';
      notifyPeerCount();
    }

    async function applyStreamToActivePeers(prevAudioCount, nextStream, viewerIds) {
      const nextV = nextStream.getVideoTracks()[0];
      const nextA = nextStream.getAudioTracks()[0];
      const nextAudioCount = nextStream.getAudioTracks().length;
      const needsReconnect = (prevAudioCount > 0) !== (nextAudioCount > 0);

      if (needsReconnect) {
        const allIds = Array.from(new Set([...Array.from(peers.keys()), ...viewerIds]));
        for (const id of allIds) {
          await connectToViewer(id);
        }
        return;
      }

      peers.forEach(({ pc }) => {
        pc.getSenders().forEach((sender) => {
          if (sender.track && sender.track.kind === 'video' && nextV) {
            sender.replaceTrack(nextV).catch(() => {});
          } else if (sender.track && sender.track.kind === 'audio' && nextA) {
            sender.replaceTrack(nextA).catch(() => {});
          }
        });
      });
      viewerIds.forEach((id) => {
        if (!peers.has(id)) connectToViewer(id);
      });
    }

    async function start(viewerIds = []) {
      const prevAudioCount = combinedStream ? combinedStream.getAudioTracks().length : 0;
      cleanupExternalStream();
      sourceKind = 'file';

      if (isActive) {
        const nextStream = prepareStream();
        await applyStreamToActivePeers(prevAudioCount, nextStream, viewerIds);
        return;
      }

      prepareStream();
      isActive = true;
      for (const id of viewerIds) {
        await connectToViewer(id);
      }
    }

    async function startStream(stream, viewerIds = [], { onEnded } = {}) {
      if (!stream || !stream.getVideoTracks().length) {
        throw new Error('未取得可分享的畫面串流。');
      }
      const prevAudioCount = combinedStream ? combinedStream.getAudioTracks().length : 0;
      const wasActive = isActive;
      cleanupExternalStream();
      if (videoTrack) {
        try { videoTrack.stop(); } catch (_) {}
        videoTrack = null;
      }

      externalStream = stream;
      sourceKind = 'screen';
      const vTracks = stream.getVideoTracks();
      const aTracks = stream.getAudioTracks();
      videoTrack = vTracks[0];
      combinedStream = new MediaStream([...vTracks, ...aTracks]);

      externalEndedHandler = () => {
        if (onEnded) onEnded();
      };
      videoTrack.addEventListener('ended', externalEndedHandler, { once: true });

      if (wasActive) {
        await applyStreamToActivePeers(prevAudioCount, combinedStream, viewerIds);
        return;
      }

      isActive = true;
      for (const id of viewerIds) {
        await connectToViewer(id);
      }
    }

    function setBitrate(presetKey) {
      const preset = BITRATE_PRESETS[presetKey] || BITRATE_PRESETS.standard;
      currentBitrate = preset.maxBitrate;
      peers.forEach(({ pc }) => applyBitrateToPc(pc));
    }

    function setHostAudio({ muted, volume }) {
      if (typeof muted === 'boolean') hostMuted = muted;
      if (typeof volume === 'number' && Number.isFinite(volume)) hostVolume = Math.max(0, Math.min(1, volume));
      applyHostGain();
    }

    function resumeAudio() {
      if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
    }

    return {
      isSupported: () => Boolean(getCaptureFn()),
      isDisplaySupported: () => Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === 'function'),
      isActive: () => isActive,
      getSourceKind: () => sourceKind,
      hasAudioTrack: () => Boolean(combinedStream && combinedStream.getAudioTracks().length > 0),
      start,
      startStream,
      stop,
      connectToViewer,
      handleSignal,
      removeViewer: (id) => closePeer(id, false),
      setBitrate,
      setHostAudio,
      resumeAudio
    };
  }

  function createStreamReceiver({ videoEl, syncClient, onConnectionState, onStreamReady }) {
    let pc = null;
    let currentHostId = null;
    let iceQueue = [];
    const pendingByHost = new Map(); // hostId -> candidate[] arrived before offer

    function reset() {
      if (pc) {
        try { pc.close(); } catch (_) {}
        pc = null;
      }
      currentHostId = null;
      iceQueue = [];
      if (videoEl.srcObject) {
        videoEl.srcObject = null;
      }
      if (onConnectionState) onConnectionState('idle');
    }

    async function handleSignal(payload) {
      const { from, kind, data } = payload;

      if (kind === 'bye') {
        pendingByHost.delete(from);
        if (!currentHostId || from === currentHostId) reset();
        return;
      }

      if (kind === 'offer' && data) {
        reset();
        currentHostId = from;
        const earlyCandidates = pendingByHost.get(from);
        if (earlyCandidates) {
          iceQueue = earlyCandidates.slice();
          pendingByHost.delete(from);
        }
        pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });

        pc.ontrack = (event) => {
          const stream = event.streams && event.streams[0]
            ? event.streams[0]
            : new MediaStream([event.track]);
          if (videoEl.srcObject !== stream) {
            videoEl.srcObject = stream;
          }
          if (onStreamReady) onStreamReady(stream, event.track);
        };

        pc.onicecandidate = (event) => {
          if (event.candidate && currentHostId) {
            syncClient.sendSignal(currentHostId, 'ice', event.candidate);
          }
        };

        const reportState = () => {
          if (!pc || !onConnectionState) return;
          const st = pc.connectionState || pc.iceConnectionState || 'connecting';
          onConnectionState(st);
        };
        pc.onconnectionstatechange = reportState;
        pc.oniceconnectionstatechange = reportState;

        if (onConnectionState) onConnectionState('connecting');

        try {
          await pc.setRemoteDescription(new RTCSessionDescription(data));
          while (iceQueue.length) {
            const c = iceQueue.shift();
            await pc.addIceCandidate(new RTCIceCandidate(c));
          }
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          syncClient.sendSignal(from, 'answer', pc.localDescription);
        } catch (_) {
          if (onConnectionState) onConnectionState('failed');
        }
      } else if (kind === 'ice' && data) {
        if (pc && from === currentHostId) {
          try {
            if (pc.remoteDescription && pc.remoteDescription.type) {
              await pc.addIceCandidate(new RTCIceCandidate(data));
            } else {
              iceQueue.push(data);
            }
          } catch (_) {}
        } else {
          // Buffer candidates that raced ahead of the offer.
          let list = pendingByHost.get(from);
          if (!list) {
            list = [];
            pendingByHost.set(from, list);
          }
          if (list.length < 40) list.push(data);
        }
      }
    }

    function destroy() {
      if (currentHostId) {
        syncClient.sendSignal(currentHostId, 'bye', null);
      }
      pendingByHost.clear();
      reset();
    }

    return {
      handleSignal,
      reset,
      destroy
    };
  }

  /**
   * Passively inspects a single room channel's presence (without calling track())
   * to detect whether another host OR viewers waiting on another host's pkTag remain attached.
   * Works even when no other host was online in the lobby when the previous host exited.
   */
  function probeRoomOccupancy(roomName, myPkTag, timeoutMs = 550) {
    return new Promise((resolve) => {
      const fallback = {
        occupied: false,
        hostCount: 0,
        viewerCount: 0,
        matchingViewerCount: 0,
        foreignViewerCount: 0,
        foreignHostCount: 0
      };
      const sb = getSharedSupabaseClient();
      if (!sb) {
        resolve(fallback);
        return;
      }
      let done = false;
      let ch = null;
      const myTag = String(myPkTag || '');

      const finish = (result) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        if (ch) {
          try { sb.removeChannel(ch); } catch (_) {}
          ch = null;
        }
        resolve(result);
      };

      const evaluate = () => {
        if (!ch) return fallback;
        const state = ch.presenceState() || {};
        let hostCount = 0;
        let viewerCount = 0;
        let matchingViewerCount = 0;
        let foreignViewerCount = 0;
        let foreignHostCount = 0;

        Object.keys(state).forEach((key) => {
          const metas = state[key] || [];
          metas.forEach((meta) => {
            if (!meta) return;
            const tag = String(meta.pkTag || '');
            if (meta.role === 'host') {
              hostCount += 1;
              if (!myTag || !tag || tag !== myTag) foreignHostCount += 1;
            } else if (meta.role === 'viewer') {
              viewerCount += 1;
              if (myTag && tag && tag === myTag) matchingViewerCount += 1;
              else foreignViewerCount += 1;
            }
          });
        });

        const occupied = foreignHostCount > 0 || foreignViewerCount > 0;
        return {
          occupied,
          hostCount,
          viewerCount,
          matchingViewerCount,
          foreignViewerCount,
          foreignHostCount
        };
      };

      const timer = setTimeout(() => finish(evaluate()), timeoutMs);
      const chName = getChannelName(roomName);

      try {
        ch = sb.channel(chName, {
          config: {
            broadcast: { self: false },
            presence: { key: 'probe-' + Math.random().toString(36).slice(2, 8) }
          }
        });
        ch
          .on('presence', { event: 'sync' }, () => {
            // Wait briefly for initial presence payload batch to settle.
            setTimeout(() => finish(evaluate()), 120);
          })
          .subscribe((status) => {
            if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
              finish(fallback);
            }
          });
      } catch (_) {
        finish(fallback);
      }
    });
  }

  /**
   * Lightweight host-only Presence lobby for auto-assigning DEFAULT_ROOMS (room-1..room-10)
   * with zero database. Viewers never connect to this channel.
   */
  function createRoomLobbyClient({ ownerKeyParam, onUpdate, onConflict } = {}) {
    const hostId = 'lobby-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
    let myOwnerKey = ownerKeyParam || hostId;
    let joinedAt = Date.now();
    let liveSince = 0;
    let currentRoom = '';
    let currentStatus = 'standby';
    let lastTrackedSig = '';
    let isSubscribed = false;
    let isDestroyed = false;
    let channel = null;
    let syncResolvers = [];
    const heldRooms = new Map(); // room -> { ownerKeyParam, holdUntil }

    const sb = getSharedSupabaseClient();
    if (!sb) {
      return {
        hostId,
        waitForInitialSync: () => Promise.resolve(new Map()),
        getRoomMap: () => new Map(),
        pickNextFreeRoom: () => DEFAULT_ROOMS[0],
        hasConflict: () => false,
        setOwnerKeyParam() {},
        holdCurrentRoom() {},
        releaseRoom() {},
        claimRoom() {},
        setStatus() {},
        destroy() {}
      };
    }

    function pruneHolds(nowOverride) {
      const now = typeof nowOverride === 'number' ? nowOverride : Date.now();
      heldRooms.forEach((entry, room) => {
        if (!entry || entry.holdUntil <= now) heldRooms.delete(room);
      });
    }

    function sendLobbyBroadcast(event, payload) {
      if (!channel || !isSubscribed) return;
      try {
        channel.send({ type: 'broadcast', event, payload });
      } catch (_) {}
    }

    function isBetterWinner(candidate, current) {
      // A host already actively syncing ('live') beats a 'standby' host.
      const cLive = candidate.status === 'live';
      const curLive = current.status === 'live';
      if (cLive !== curLive) return cLive;
      // If both are live, earlier liveSince wins; tie-break by hostId.
      if (cLive && curLive) {
        if (candidate.liveSince !== current.liveSince) return candidate.liveSince < current.liveSince;
        return candidate.key < current.key;
      }
      // If both are standby, earlier joinedAt wins; tie-break by hostId.
      if (candidate.joinedAt !== current.joinedAt) return candidate.joinedAt < current.joinedAt;
      return candidate.key < current.key;
    }

    function buildRoomMap(nowOverride) {
      const now = typeof nowOverride === 'number' ? nowOverride : Date.now();
      pruneHolds(now);
      const map = new Map();
      if (!channel) return map;
      const state = channel.presenceState();
      Object.keys(state).forEach((key) => {
        const metas = state[key] || [];
        metas.forEach((meta) => {
          if (!meta || meta.role !== 'host' || !meta.room) return;
          const r = sanitizeRoom(meta.room);
          if (!r) return;
          const isMe = key === hostId;
          const cand = {
            key,
            status: meta.status === 'live' ? 'live' : 'standby',
            joinedAt: Number(meta.joinedAt) || 0,
            liveSince: Number(meta.liveSince) || Number(meta.joinedAt) || 0
          };
          const prev = map.get(r) || {
            room: r,
            count: 0,
            otherCount: 0,
            isMine: false,
            status: 'standby',
            winnerId: cand.key,
            winnerMeta: cand
          };
          prev.count += 1;
          if (!isMe) prev.otherCount += 1;
          if (isMe) prev.isMine = true;
          if (cand.status === 'live') prev.status = 'live';
          if (isBetterWinner(cand, prev.winnerMeta)) {
            prev.winnerId = cand.key;
            prev.winnerMeta = cand;
          }
          map.set(r, prev);
        });
      });

      // Keep exited rooms marked occupied for 3 minutes (empty) or 30 minutes (viewers still attached) for other hosts.
      heldRooms.forEach((entry, r) => {
        if (!entry || entry.holdUntil <= now) return;
        if (entry.ownerKeyParam && entry.ownerKeyParam === myOwnerKey) return;
        const existing = map.get(r);
        if (!existing) {
          map.set(r, {
            room: r,
            count: 1,
            otherCount: 1,
            isMine: false,
            status: 'held',
            hasViewers: Boolean(entry.hasViewers),
            holdUntil: entry.holdUntil,
            winnerId: 'hold:' + r,
            winnerMeta: { key: 'hold:' + r, status: 'live', joinedAt: 0, liveSince: 0 }
          });
        } else {
          existing.otherCount += 1;
          existing.holdUntil = Math.max(existing.holdUntil || 0, entry.holdUntil);
          if (entry.hasViewers) existing.hasViewers = true;
          if (!existing.isMine && existing.status === 'standby') existing.status = 'held';
        }
      });

      return map;
    }

    let lastConflictSig = '';

    function notify() {
      const map = buildRoomMap();
      if (onUpdate) onUpdate(map);
      if (syncResolvers.length) {
        const list = syncResolvers.splice(0, syncResolvers.length);
        list.forEach((fn) => fn(map));
      }
      if (currentRoom && onConflict) {
        const info = map.get(currentRoom);
        if (info && info.otherCount > 0 && info.winnerId !== hostId) {
          const sig = currentRoom + ':' + info.winnerId;
          if (sig !== lastConflictSig) {
            lastConflictSig = sig;
            onConflict({
              room: currentRoom,
              winnerId: info.winnerId,
              nextFreeRoom: pickNextFreeRoom(map)
            });
          }
        } else {
          lastConflictSig = '';
        }
      }
    }

    async function pushTrack(force) {
      if (!channel || !isSubscribed || !currentRoom) return;
      const sig = currentRoom + ':' + currentStatus + ':' + liveSince;
      if (!force && sig === lastTrackedSig) return;
      lastTrackedSig = sig;
      try {
        await channel.track({
          role: 'host',
          room: currentRoom,
          status: currentStatus,
          joinedAt,
          liveSince
        });
      } catch (_) {}
    }

    channel = sb.channel(LOBBY_CHANNEL_NAME, {
      config: {
        broadcast: { self: false },
        presence: { key: hostId }
      }
    });

    channel
      .on('presence', { event: 'sync' }, notify)
      .on('broadcast', { event: 'room_hold' }, ({ payload }) => {
        if (!payload || !payload.room) return;
        const r = sanitizeRoom(payload.room);
        const holdUntil = Number(payload.holdUntil) || 0;
        if (r && holdUntil > Date.now()) {
          heldRooms.set(r, {
            ownerKeyParam: payload.ownerKeyParam || '',
            holdUntil,
            hasViewers: Boolean(payload.hasViewers)
          });
          notify();
        }
      })
      .on('broadcast', { event: 'room_release' }, ({ payload }) => {
        if (!payload || !payload.room) return;
        const r = sanitizeRoom(payload.room);
        const existing = heldRooms.get(r);
        if (existing && (!payload.ownerKeyParam || existing.ownerKeyParam === payload.ownerKeyParam)) {
          heldRooms.delete(r);
          notify();
        }
      })
      .on('broadcast', { event: 'request_holds' }, ({ payload }) => {
        if (!payload || !payload.requesterId || payload.requesterId === hostId) return;
        pruneHolds();
        if (heldRooms.size === 0) return;
        const holds = [];
        heldRooms.forEach((v, k) => holds.push({
          room: k,
          ownerKeyParam: v.ownerKeyParam,
          holdUntil: v.holdUntil,
          hasViewers: Boolean(v.hasViewers)
        }));
        sendLobbyBroadcast('holds_snapshot', { to: payload.requesterId, holds });
      })
      .on('broadcast', { event: 'holds_snapshot' }, ({ payload }) => {
        if (!payload || payload.to !== hostId || !Array.isArray(payload.holds)) return;
        let changed = false;
        const now = Date.now();
        payload.holds.forEach((h) => {
          const r = sanitizeRoom(h && h.room);
          const holdUntil = Number(h && h.holdUntil) || 0;
          if (!r || holdUntil <= now) return;
          const prev = heldRooms.get(r);
          if (!prev || holdUntil > prev.holdUntil) {
            heldRooms.set(r, {
              ownerKeyParam: h.ownerKeyParam || '',
              holdUntil,
              hasViewers: Boolean(h && h.hasViewers)
            });
            changed = true;
          }
        });
        if (changed) notify();
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          isSubscribed = true;
          sendLobbyBroadcast('request_holds', { requesterId: hostId });
          setTimeout(() => {
            if (!isDestroyed) notify();
          }, 350);
          if (currentRoom) await pushTrack(true);
        }
      });

    function setOwnerKeyParam(pk) {
      myOwnerKey = pk || hostId;
    }

    function holdCurrentRoom(nowOverride, opts) {
      if (!currentRoom) return;
      const now = typeof nowOverride === 'number' ? nowOverride : Date.now();
      const hasViewers = Boolean(opts && opts.hasViewers);
      const ttl = hasViewers ? ROOM_IDLE_RELEASE_MS : ROOM_HOLD_MS;
      const holdUntil = now + ttl;
      sendLobbyBroadcast('room_hold', {
        room: currentRoom,
        ownerKeyParam: myOwnerKey,
        holdUntil,
        hasViewers
      });
    }

    function releaseRoom(roomName) {
      const r = sanitizeRoom(roomName);
      if (!r) return;
      heldRooms.delete(r);
      sendLobbyBroadcast('room_release', {
        room: r,
        ownerKeyParam: myOwnerKey
      });
    }

    function waitForInitialSync(timeoutMs = 1500) {
      return new Promise((resolve) => {
        let done = false;
        const finish = (map) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          resolve(map || buildRoomMap());
        };
        const timer = setTimeout(() => finish(buildRoomMap()), timeoutMs);
        if (isSubscribed) {
          setTimeout(() => finish(buildRoomMap()), 250);
        } else {
          syncResolvers.push(finish);
        }
      });
    }

    function pickNextFreeRoom(mapOverride) {
      const map = mapOverride || buildRoomMap();
      for (const r of DEFAULT_ROOMS) {
        const info = map.get(r);
        if (!info || info.otherCount === 0) return r;
      }
      // Overflow fallback if all 10 default rooms are occupied simultaneously.
      for (let i = 11; i <= 99; i += 1) {
        const candidate = 'room-' + i;
        const info = map.get(candidate);
        if (!info || info.otherCount === 0) return candidate;
      }
      return 'room-' + Math.random().toString(36).slice(2, 7);
    }

    function hasConflict(roomName) {
      const r = sanitizeRoom(roomName);
      const info = buildRoomMap().get(r);
      if (!info || info.otherCount === 0) return false;
      return info.winnerId !== hostId;
    }

    function claimRoom(roomName, status) {
      const nextRoom = sanitizeRoom(roomName);
      const changedRoom = nextRoom !== currentRoom;
      currentRoom = nextRoom;
      heldRooms.delete(nextRoom);
      if (changedRoom) {
        joinedAt = Date.now();
        lastConflictSig = '';
      }
      if (status) {
        const nextStatus = status === 'live' ? 'live' : 'standby';
        if (nextStatus === 'live' && (currentStatus !== 'live' || changedRoom || !liveSince)) {
          liveSince = Date.now();
        } else if (nextStatus === 'standby') {
          liveSince = 0;
        }
        currentStatus = nextStatus;
      }
      releaseRoom(nextRoom);
      pushTrack(true);
    }

    function setStatus(status) {
      const next = status === 'live' ? 'live' : 'standby';
      if (next === currentStatus) return;
      currentStatus = next;
      liveSince = next === 'live' ? Date.now() : 0;
      pushTrack(false);
    }

    return {
      hostId,
      waitForInitialSync,
      getRoomMap: buildRoomMap,
      pickNextFreeRoom,
      hasConflict,
      setOwnerKeyParam,
      holdCurrentRoom,
      releaseRoom,
      claimRoom,
      setStatus,
      destroy() {
        isDestroyed = true;
        if (channel) {
          try { sb.removeChannel(channel); } catch (_) {}
          channel = null;
        }
      }
    };
  }

  window.LKC_VIDEO_SYNC = {
    DEFAULT_ROOMS,
    HOST_KEY_TTL_MS,
    ROOM_HOLD_MS,
    ROOM_IDLE_RELEASE_MS,
    BITRATE_PRESETS,
    SLIDE_QUALITY_PRESETS,
    hasWebCrypto,
    computePkTag,
    clearAllHostCache,
    clearHostKeyIfExpired,
    markHostKeyExit,
    touchHostKeyActive,
    loadOrCreateHostKeyPair,
    saveCachedSlidesDeck,
    loadCachedSlidesDeck,
    clearCachedSlidesDeck,
    saveViewerSlideCache,
    loadViewerDeckCache,
    clearViewerSlidesCache,
    getSharedSupabaseClient,
    writeHostSessionMeta,
    markHostSessionExit,
    clearHostSessionIfExpired,
    restoreHostSession,
    importPublicKeyFromHash,
    signEventPayload,
    verifyEventPayload,
    sanitizeRoom,
    getRoomFromUrl,
    getChannelName,
    parseYouTubeId,
    formatTime,
    naturalCompare,
    compressCanvasToDataUrl,
    createVideoSyncClient,
    probeRoomOccupancy,
    createRoomLobbyClient,
    createLocalBroadcaster,
    createStreamReceiver
  };
})();
