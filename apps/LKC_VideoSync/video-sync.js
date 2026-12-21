(() => {
  const SUPABASE_URL = 'https://ioxlptzwpmczsxboggct.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_By6SrH7lHFwdOCgw8srvUg_swLAM3cz';
  const DEFAULT_CHANNEL_NAME = 'lkc-video-sync';
  const SLIDE_CHUNK_SIZE = 32 * 1024;
  const SLIDE_CHUNK_INTERVAL_MS = 110;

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

  function getChannelName() {
    try {
      const params = new URLSearchParams(window.location.search);
      const room = (params.get('room') || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
      if (room) return DEFAULT_CHANNEL_NAME + '-' + room.slice(0, 32);
    } catch (_) {}
    return DEFAULT_CHANNEL_NAME;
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
      return out.toDataURL('image/jpeg', q);
    }

    let dataUrl = encode(preset.maxWidth, preset.quality);
    // Keep slide images reasonably compact for reliable Realtime broadcast delivery.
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
    onState,
    onPresence,
    onStatus,
    onSignal,
    onViewerJoin,
    onViewerLeave,
    onSlideChunk,
    onSlideRequest
  }) {
    const channelName = getChannelName();
    const clientId = role + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);

    if (!window.supabase || typeof window.supabase.createClient !== 'function') {
      if (onStatus) onStatus('offline');
      return {
        clientId,
        channelName,
        sendState() {},
        sendSignal() {},
        sendSlideDataUrl() {},
        requestSlide() {},
        requestState() {},
        isConnected: () => false,
        destroy() {}
      };
    }

    const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
      realtime: { params: { eventsPerSecond: 10 } }
    });

    let lastUpdatedAt = 0;
    let isSubscribed = false;
    let isDestroyed = false;
    let channel = null;
    let reconnectTimer = null;
    let knownViewerIds = new Set();
    const activeSlideSends = new Set();

    function readPresence() {
      if (!channel) return;
      const state = channel.presenceState();
      let hostCount = 0;
      let viewerCount = 0;
      const nextViewerIds = new Set();

      Object.keys(state).forEach((key) => {
        const metas = state[key] || [];
        metas.forEach((meta) => {
          if (meta.role === 'host') {
            hostCount += 1;
          } else if (meta.role === 'viewer') {
            viewerCount += 1;
            nextViewerIds.add(key);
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
          viewerIds: Array.from(nextViewerIds)
        });
      }
    }

    function scheduleReconnect() {
      if (isDestroyed || reconnectTimer) return;
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        if (!isDestroyed && !isSubscribed) connect();
      }, 1800);
    }

    function rawSend(event, payload) {
      if (!channel || !isSubscribed) return false;
      channel.send({ type: 'broadcast', event, payload });
      return true;
    }

    function requestState() {
      rawSend('request_video_state', { viewerId: clientId });
    }

    function requestSlide(deckId, slideIndex) {
      if (!deckId || !Number.isInteger(slideIndex)) return;
      rawSend('request_slide', { deckId, slideIndex, viewerId: clientId });
    }

    function sendSlideDataUrl({ deckId, slideIndex, totalSlides, label, dataUrl }) {
      if (!channel || !isSubscribed || !deckId || !dataUrl) return;
      const key = deckId + ':' + slideIndex;
      if (activeSlideSends.has(key)) return;
      activeSlideSends.add(key);

      const totalChunks = Math.ceil(dataUrl.length / SLIDE_CHUNK_SIZE);
      const sendId = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
      let idx = 0;

      function sendNext() {
        if (isDestroyed || !channel || !isSubscribed || idx >= totalChunks) {
          activeSlideSends.delete(key);
          return;
        }
        const chunk = dataUrl.slice(idx * SLIDE_CHUNK_SIZE, (idx + 1) * SLIDE_CHUNK_SIZE);
        rawSend('slide_chunk', {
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
          activeSlideSends.delete(key);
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
        .on('broadcast', { event: 'video_state' }, ({ payload }) => {
          if (!payload || typeof payload !== 'object') return;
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
        .on('broadcast', { event: 'slide_chunk' }, ({ payload }) => {
          if (onSlideChunk && payload && typeof payload === 'object') {
            onSlideChunk(payload);
          }
        })
        .on('broadcast', { event: 'request_slide' }, ({ payload }) => {
          if (role === 'host' && isSubscribed && onSlideRequest && payload) {
            onSlideRequest(payload);
          }
        })
        .on('broadcast', { event: 'rtc_signal' }, ({ payload }) => {
          if (!payload || payload.to !== clientId) return;
          if (onSignal) onSignal(payload);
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
              await channel.track({ role });
            } catch (_) {}

            if (role === 'viewer') {
              requestState();
            }
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            isSubscribed = false;
            if (onStatus) onStatus('reconnecting');
            scheduleReconnect();
          }
        });
    }

    function handleVisibility() {
      if (document.visibilityState === 'visible' && !isDestroyed) {
        if (!isSubscribed) connect();
        else if (role === 'viewer') requestState();
      }
    }

    function handleOnline() {
      if (!isDestroyed && !isSubscribed) connect();
    }

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', handleOnline);

    connect();

    return {
      clientId,
      channelName,
      isConnected: () => isSubscribed,
      sendState(state) {
        const ts = Date.now();
        lastUpdatedAt = Math.max(lastUpdatedAt + 1, ts);
        return rawSend('video_state', { ...state, hostId: clientId, updatedAt: lastUpdatedAt });
      },
      sendSignal(to, kind, data) {
        if (!to) return;
        rawSend('rtc_signal', { to, from: clientId, kind, data });
      },
      sendSlideDataUrl,
      requestSlide,
      requestState,
      destroy() {
        isDestroyed = true;
        document.removeEventListener('visibilitychange', handleVisibility);
        window.removeEventListener('online', handleOnline);
        if (reconnectTimer) clearTimeout(reconnectTimer);
        if (channel) sb.removeChannel(channel);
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

    function stop() {
      isActive = false;
      Array.from(peers.keys()).forEach((id) => closePeer(id, true));
      if (videoTrack) {
        try { videoTrack.stop(); } catch (_) {}
        videoTrack = null;
      }
      combinedStream = null;
      notifyPeerCount();
    }

    async function start(viewerIds = []) {
      if (isActive) {
        const nextStream = prepareStream();
        const nextV = nextStream.getVideoTracks()[0];
        const nextA = nextStream.getAudioTracks()[0];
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
        return;
      }

      prepareStream();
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
      isActive: () => isActive,
      start,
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
        if (!currentHostId || from === currentHostId) reset();
        return;
      }

      if (kind === 'offer' && data) {
        reset();
        currentHostId = from;
        pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });

        pc.ontrack = (event) => {
          const stream = event.streams && event.streams[0]
            ? event.streams[0]
            : new MediaStream([event.track]);
          if (videoEl.srcObject !== stream) {
            videoEl.srcObject = stream;
          }
          if (onStreamReady) onStreamReady(stream);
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
      } else if (kind === 'ice' && data && pc && from === currentHostId) {
        try {
          if (pc.remoteDescription && pc.remoteDescription.type) {
            await pc.addIceCandidate(new RTCIceCandidate(data));
          } else {
            iceQueue.push(data);
          }
        } catch (_) {}
      }
    }

    function destroy() {
      if (currentHostId) {
        syncClient.sendSignal(currentHostId, 'bye', null);
      }
      reset();
    }

    return {
      handleSignal,
      reset,
      destroy
    };
  }

  window.LKC_VIDEO_SYNC = {
    BITRATE_PRESETS,
    SLIDE_QUALITY_PRESETS,
    getChannelName,
    parseYouTubeId,
    formatTime,
    naturalCompare,
    compressCanvasToDataUrl,
    createVideoSyncClient,
    createLocalBroadcaster,
    createStreamReceiver
  };
})();
