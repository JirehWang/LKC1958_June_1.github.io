// 各小組／團契固定聚會時間設定檔（不含地點；地點維持各週排班表動態填寫）
// 資料來源：2027 年信徒手冊「聚會時間」（僅收錄小組與團契，不含主日禮拜／禱告會等非小組聚會）
(function(root) {
  const GROUPS = [
    {
      id: 'vine-ab',
      name: '葡萄樹 A+B 小組',
      type: 'group',
      day: '日',
      dayLabel: '星期日',
      dayOrder: 0,
      timeText: '下午 1:30-3:30',
      frequencyNote: '',
      matchNames: ['葡萄樹A組', '葡萄樹B組', '葡萄樹聯合', '葡萄樹A+B小組', '葡萄樹 A+B 小組']
    },
    {
      id: 'esther',
      name: '以斯帖小組',
      type: 'group',
      day: '二',
      dayLabel: '星期二',
      dayOrder: 2,
      timeText: '上午 9:30-11:30',
      frequencyNote: '',
      matchNames: ['以斯帖小組']
    },
    {
      id: 'senior',
      name: '松年團契',
      type: 'fellowship',
      day: '四',
      dayLabel: '星期四',
      dayOrder: 4,
      timeText: '上午 9:30-12:00',
      frequencyNote: '第二、四個主日後的星期四',
      matchNames: ['松年團契']
    },
    {
      id: 'palm-a',
      name: '棕樹小組 A',
      type: 'group',
      day: '四',
      dayLabel: '星期四',
      dayOrder: 4,
      timeText: '上午 9:30',
      frequencyNote: '第一、三個主日後的星期四',
      matchNames: ['棕樹A組', '棕樹小組A', '棕樹小組 A']
    },
    {
      id: 'mustard-a',
      name: '芥菜種 A 小組',
      type: 'group',
      day: '五',
      dayLabel: '星期五',
      dayOrder: 5,
      timeText: '晚上 8:00-10:00',
      frequencyNote: '',
      matchNames: ['芥菜種A組', '芥菜種A小組', '芥菜種 A 小組']
    },
    {
      id: 'mustard-b',
      name: '芥菜種 B 小組',
      type: 'group',
      day: '六',
      dayLabel: '星期六',
      dayOrder: 6,
      timeText: '下午 1:00-3:00',
      frequencyNote: '',
      matchNames: ['芥菜種B組', '芥菜種B小組', '芥菜種 B 小組']
    },
    {
      id: 'palm-b',
      name: '棕樹小組 B',
      type: 'group',
      day: '六',
      dayLabel: '星期六',
      dayOrder: 6,
      timeText: '下午 2:00-4:00',
      frequencyNote: '',
      matchNames: ['棕樹B組', '棕樹小組B', '棕樹小組 B']
    },
    {
      id: 'cedar',
      name: '香柏樹小組',
      type: 'group',
      day: '六',
      dayLabel: '星期六',
      dayOrder: 6,
      timeText: '下午 3:00-5:00',
      frequencyNote: '',
      matchNames: ['香柏樹小組']
    },
    {
      id: 'olive',
      name: '橄欖樹小組',
      type: 'group',
      day: '六',
      dayLabel: '星期六',
      dayOrder: 6,
      timeText: '晚上 7:00-9:00',
      frequencyNote: '',
      matchNames: ['橄欖樹小組']
    },
    {
      id: 'grace',
      name: '恩典團契',
      type: 'fellowship',
      day: '六',
      dayLabel: '星期六',
      dayOrder: 6,
      timeText: '晚上 7:00-9:00',
      frequencyNote: '',
      matchNames: ['恩典團契']
    },
    {
      id: 'abundant',
      name: '豐盛小組',
      type: 'group',
      day: '六',
      dayLabel: '星期六',
      dayOrder: 6,
      timeText: '晚上 7:00-8:45',
      frequencyNote: '',
      matchNames: ['豐盛小組']
    },
    {
      id: 'youth',
      name: '學青小組',
      type: 'group',
      day: '六',
      dayLabel: '星期六',
      dayOrder: 6,
      timeText: '晚上 7:30-9:00',
      frequencyNote: '',
      matchNames: ['學青小組']
    },
    {
      id: 'timothy',
      name: '提摩太小組',
      type: 'group',
      day: '六',
      dayLabel: '星期六',
      dayOrder: 6,
      timeText: '晚上 7:30-9:30',
      frequencyNote: '',
      matchNames: ['提摩太小組']
    },
    {
      id: 'seed',
      name: '種子小組',
      type: 'group',
      day: '六',
      dayLabel: '星期六',
      dayOrder: 6,
      timeText: '晚上 7:30-9:30',
      frequencyNote: '',
      matchNames: ['種子小組']
    }
  ];

  function normalizeName(name) {
    return String(name || '').replace(/\s+/g, '').trim();
  }

  const NAME_MAP = new Map();
  GROUPS.forEach(entry => {
    NAME_MAP.set(normalizeName(entry.name), entry);
    (entry.matchNames || []).forEach(alias => {
      NAME_MAP.set(normalizeName(alias), entry);
    });
  });

  function lookup(groupName) {
    const key = normalizeName(groupName);
    if (!key) return null;
    if (NAME_MAP.has(key)) return NAME_MAP.get(key);
    return null;
  }

  function resolveEventTime(event) {
    const override = event && event['聚會時間'] ? String(event['聚會時間']).trim() : '';
    if (override && override !== '-') {
      return {
        text: override,
        copyText: override,
        isOverride: true
      };
    }
    const entry = lookup(event && event['分頁名稱']);
    if (!entry) return null;
    const copyText = entry.frequencyNote
      ? `${entry.frequencyNote} ${entry.timeText}`
      : `${entry.dayLabel} ${entry.timeText}`;
    return {
      text: entry.timeText,
      copyText,
      frequencyNote: entry.frequencyNote,
      dayLabel: entry.dayLabel,
      isOverride: false
    };
  }

  function groupByWeekday() {
    const dayBuckets = new Map();
    GROUPS.forEach(entry => {
      if (!dayBuckets.has(entry.dayOrder)) {
        dayBuckets.set(entry.dayOrder, {
          dayOrder: entry.dayOrder,
          day: entry.day,
          dayLabel: entry.dayLabel,
          items: []
        });
      }
      dayBuckets.get(entry.dayOrder).items.push(entry);
    });
    return Array.from(dayBuckets.values()).sort((a, b) => a.dayOrder - b.dayOrder);
  }

  const api = {
    GROUPS,
    lookup,
    resolveEventTime,
    groupByWeekday
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.GROUP_MEETING_TIMES = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
