// 設定檔 - 教會週報管理系統

// 🐛 debug — 受 ?debug=1 或 window.DEBUG 控制的條件式 log
(function() {
  const enabled = /[?&]debug=1\b/.test(window.location.search) || window.DEBUG === true;
  window.debug = enabled
    ? console.log.bind(console, '%c[debug]', 'color:#888')
    : function() {};
})();

// 🗓️ 格式化為 YYYY-MM-DD（本地時區）
window.formatYMD = function(date) {
  const d = (date instanceof Date) ? date : new Date(date);
  if (isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const GAS_GATEWAY_BASE_URL = window.GAS_GATEWAY_BASE_URL || 'https://script.google.com/macros/s/AKfycbySKQ7JF7b1S_H7L2oPZJKOttGnEO_ZeAc8uTSd7xCCyRPa5SbL1e791BM0T0lJg33q/exec';
const gasProxyUrl = (target) => `${GAS_GATEWAY_BASE_URL}?target=${encodeURIComponent(target)}`;

const CONFIG = {

  GAS_SYNC_URL: gasProxyUrl('LKC_SundayBulletin'),

  LKC1958_GAS_URL:       gasProxyUrl('LKC_SundayBulletin_Ministry'),
  LKWORSHIP_GAS_URL:     gasProxyUrl('LKC_worship'),
  LKCSCHEDULE_GAS_URL:   gasProxyUrl('LKC_MasterSchedule'),
  LKGROUP_GAS_URL:       gasProxyUrl('LKC_Group'),
  LKC_ATTENDANCE_GAS_URL:gasProxyUrl('LKC_SundayserviceAttendance'),

  CHURCH_NAME: '台灣基督長老教會林口教會',
  CHURCH_NAME_EN: 'Linkou Presbyterian Church',

  BANK_ACCOUNT: `教會奉獻帳戶：彰化銀行林口分行
戶名：台灣基督長老教會林口教會
銀行代碼：009　帳號：9689-51-29395500
若有匯款請通知教會辦公室，謝謝！`,

  AUTO_SAVE_INTERVAL: 60000,
  MAX_DRAFTS: 10,
  DRAFT_KEY_PREFIX: 'bulletin_draft_',
  VERSION: '1.0.0',

  // LKGroup API 動態取得小組列表；此為網路失敗時的鈴援列表
  TW_GROUPS: [
    '牧養組總聚', '葡萄樹A組', '葡萄樹B組', '葡萄樹聯合',
    '芥菜種A組', '芥菜種B組', '芥菜種C組', '芥菜種聯合',
    '棕樹A組', '棕樹B組', '稭子小組', '提摩太小組',
    '橄欖樹小組', '恩典團契', '學青小組',
    '以斯帖小組', '松年團契', '香柏樹小組'
  ],

  SUNDAY_SCHOOL_CLASSES: [
    '幼小班', '初小班', '中小班', '高小班',
    '青少年班', '成人A班', '成人B班'
  ]
};
