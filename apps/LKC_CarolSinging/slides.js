(() => {
  const SUPABASE_URL = 'https://ioxlptzwpmczsxboggct.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_By6SrH7lHFwdOCgw8srvUg_swLAM3cz';
  const CHANNEL_NAME = 'lkc-carol-sync-2026';

  const SONGS = [
    { id: 'song-1', num: '01', orderLabel: '第一首', title: '普世歡騰', badge: '頌樂樂 94', isEnglish: false },
    { id: 'song-2', num: '02', orderLabel: '第二首', title: '平安夜', badge: '生命聖詩 93', isEnglish: false },
    { id: 'song-3', num: '03', orderLabel: '第三首', title: 'We Wish You a Merry Christmas', badge: '歡慶壓軸', isEnglish: true }
  ];

  const SLIDES = [
    // 第一首：普世歡騰
    {
      index: 0,
      songIndex: 0,
      partLabel: '第 1 / 4 段',
      isChorus: false,
      lines: [
        '普世歡騰！救主下降：大地接她君王；',
        '惟願眾心預備地方，諸天萬物歌唱，',
        '諸天萬物歌唱，諸天，諸天萬物歌唱。'
      ]
    },
    {
      index: 1,
      songIndex: 0,
      partLabel: '第 2 / 4 段',
      isChorus: false,
      lines: [
        '普世歡騰！主治萬方：民眾首當歌唱；',
        '沃野洪濤，山石，平原，響應歌聲嘹亮，',
        '響應歌聲嘹亮，響應，響應歌聲嘹亮。'
      ]
    },
    {
      index: 2,
      songIndex: 0,
      partLabel: '第 3 / 4 段',
      isChorus: false,
      lines: [
        '罪惡憂愁，不容再長，世途荊棘消亡；',
        '化詛為恩，無遠弗屆，到處主澤流長，',
        '到處主澤流長，到處，到處主澤流長。'
      ]
    },
    {
      index: 3,
      songIndex: 0,
      partLabel: '第 4 / 4 段',
      isChorus: true,
      lines: [
        '主藉真理，恩治萬方，要使萬邦證明，',
        '上主公義，無限榮光，主愛奇妙莫名，',
        '主愛奇妙莫名，主愛，主愛奇妙莫名。'
      ]
    },

    // 第二首：平安夜
    {
      index: 4,
      songIndex: 1,
      partLabel: '第 1 / 3 段',
      isChorus: false,
      lines: [
        '平安夜，聖善夜，真寧靜。真光明，',
        '光輝環照聖母聖嬰，聖潔嬰孩純真可愛，',
        '靜享天賜安眠，靜享天賜安眠。'
      ]
    },
    {
      index: 5,
      songIndex: 1,
      partLabel: '第 2 / 3 段',
      isChorus: false,
      lines: [
        '平安夜，聖善夜。牧羊人。在曠野，',
        '看見天上榮光照下，天軍齊唱哈利路亞，',
        '救主今夜降生，救主今夜降生。'
      ]
    },
    {
      index: 6,
      songIndex: 1,
      partLabel: '第 3 / 3 段',
      isChorus: true,
      lines: [
        '平安夜，聖善夜，神子愛，光皎潔，',
        '這是救恩黎明光芒，救贖恩典降臨四方，',
        '主耶穌今降生，主耶穌今降生。'
      ]
    },

    // 第三首：We Wish You a Merry Christmas
    {
      index: 7,
      songIndex: 2,
      partLabel: '第 1 / 5 段',
      isChorus: true,
      lines: [
        'We wish you a merry Christmas',
        'We wish you a merry Christmas',
        'We wish you a merry Christmas',
        'And a happy new year'
      ]
    },
    {
      index: 8,
      songIndex: 2,
      partLabel: '第 2 / 5 段',
      isChorus: true,
      lines: [
        'We wish you a merry Christmas (very merry Christmas)',
        'We wish you a merry Christmas (bright and happy days)',
        'Wish you a merry Christmas',
        'And a happy new year'
      ]
    },
    {
      index: 9,
      songIndex: 2,
      partLabel: '第 3 / 5 段',
      isChorus: false,
      lines: [
        'Soon the snow will come (wish you a merry Christmas)',
        'We stand in the silence',
        'Holding hand in hand (wish you so many bright days)',
        'We\'re laughing, singing',
        'Praying for you'
      ]
    },
    {
      index: 10,
      songIndex: 2,
      partLabel: '第 4 / 5 段',
      isChorus: false,
      lines: [
        'Good tidings, we bring',
        'To you and your kin',
        'Good tidings for a Christmas',
        'And a happy new year'
      ]
    },
    {
      index: 11,
      songIndex: 2,
      partLabel: '第 5 / 5 段',
      isChorus: true,
      lines: [
        'We wish you a merry Christmas (many happy days)',
        'Wish you a merry Christmas',
        'Wish you a merry Christmas',
        'We\'re wishing, hoping',
        'Praying for you',
        'A merry, happy Christmas for you'
      ]
    }
  ];

  function createSyncClient({ role, onSlide, onPresence, onStatus }) {
    if (!window.supabase || typeof window.supabase.createClient !== 'function') {
      if (onStatus) onStatus('offline');
      return {
        sendSlide() {},
        destroy() {}
      };
    }

    const clientId = role + '-' + Math.random().toString(36).slice(2, 10);
    const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
      realtime: { params: { eventsPerSecond: 10 } }
    });

    let currentHostSlide = 0;
    let lastUpdatedAt = 0;
    let isSubscribed = false;
    let isDestroyed = false;
    let channel = null;
    let reconnectTimer = null;

    function readPresence() {
      if (!channel) return;
      const state = channel.presenceState();
      let hostCount = 0;
      let viewerCount = 0;

      Object.keys(state).forEach((key) => {
        const metas = state[key] || [];
        metas.forEach((meta) => {
          if (meta.role === 'host') hostCount += 1;
          else if (meta.role === 'viewer') viewerCount += 1;
        });
      });

      if (onPresence) {
        onPresence({
          hasHost: hostCount > 0,
          hostCount,
          viewerCount
        });
      }
    }

    function scheduleReconnect() {
      if (isDestroyed || reconnectTimer) return;
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        if (!isDestroyed && !isSubscribed) {
          connect();
        }
      }, 1800);
    }

    function broadcastSlide(slideIndex, ts) {
      if (!channel || !isSubscribed) return;
      channel.send({
        type: 'broadcast',
        event: 'slide',
        payload: { slideIndex, updatedAt: ts }
      });
    }

    function connect() {
      if (isDestroyed) return;
      if (channel) {
        try { sb.removeChannel(channel); } catch (_) {}
        channel = null;
      }

      isSubscribed = false;
      channel = sb.channel(CHANNEL_NAME, {
        config: {
          broadcast: { self: false },
          presence: { key: clientId }
        }
      });

      channel
        .on('broadcast', { event: 'slide' }, ({ payload }) => {
          if (!payload || !Number.isInteger(payload.slideIndex)) return;
          const ts = payload.updatedAt || Date.now();
          if (ts >= lastUpdatedAt) {
            lastUpdatedAt = ts;
            if (role === 'host') currentHostSlide = payload.slideIndex;
            if (onSlide) onSlide(payload.slideIndex, ts);
          }
        })
        .on('broadcast', { event: 'request_state' }, () => {
          if (role === 'host' && isSubscribed) {
            broadcastSlide(currentHostSlide, lastUpdatedAt || Date.now());
          }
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

            // Track presence ONCE per connection (never on slide clicks!) to avoid rate limits.
            try {
              await channel.track({ role });
            } catch (_) {}

            if (role === 'host') {
              lastUpdatedAt = Date.now();
              broadcastSlide(currentHostSlide, lastUpdatedAt);
            } else {
              channel.send({ type: 'broadcast', event: 'request_state', payload: {} });
            }
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            isSubscribed = false;
            if (onStatus) onStatus('reconnecting');
            scheduleReconnect();
          }
        });
    }

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && !isDestroyed) {
        if (!isSubscribed) {
          connect();
        } else if (role === 'viewer' && channel) {
          channel.send({ type: 'broadcast', event: 'request_state', payload: {} });
        }
      }
    });

    window.addEventListener('online', () => {
      if (!isDestroyed && !isSubscribed) connect();
    });

    connect();

    return {
      sendSlide(slideIndex) {
        if (!Number.isInteger(slideIndex) || slideIndex < 0 || slideIndex >= SLIDES.length) return;
        currentHostSlide = slideIndex;
        lastUpdatedAt = Date.now();
        broadcastSlide(slideIndex, lastUpdatedAt);
      },
      destroy() {
        isDestroyed = true;
        if (reconnectTimer) clearTimeout(reconnectTimer);
        if (channel) sb.removeChannel(channel);
      }
    };
  }

  window.LKC_CAROL = {
    SONGS,
    SLIDES,
    createSyncClient
  };
})();
