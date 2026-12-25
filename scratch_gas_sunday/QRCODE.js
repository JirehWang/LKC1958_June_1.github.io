/**
 * 取得會友編號→姓名對照表（有快取，速度很快）
 */
function getMemberMap() {
  const cache = CacheService.getScriptCache();
  const cacheKey = "MEMBER_DATA_MAP";
  const cached = cache.get(cacheKey);
  if (cached) {
    try { return JSON.parse(cached); } catch (e) {}
  }
  const ss = getSS();
  const memberSheet = ss.getSheetByName('會友名單');
  const data = memberSheet.getDataRange().getValues();
  const map = {};
  for (let i = 1; i < data.length; i++) {
    const name = data[i][0];   // A 欄：姓名
    const qrCode = data[i][7]; // H 欄：系統編號
    if (qrCode) map[qrCode.toString().trim()] = name;
  }

  // 會員大會使用獨立「會員名單」作為正式會員來源；若 UID 尚未出現在主日名單，
  // 仍允許 QR 掃描器先解析出姓名，後續由 AGM 流程以 UID 直接寫入 SYNC_TEMP。
  const officialSheet = ss.getSheetByName('會員名單');
  if (officialSheet) {
    const officialData = officialSheet.getDataRange().getValues();
    for (let i = 1; i < officialData.length; i++) {
      const officialName = String(officialData[i][0] || '').trim();
      const officialUid = String(officialData[i][3] || '').trim(); // D 欄：會友編號
      if (officialName && officialUid && !map[officialUid]) map[officialUid] = officialName;
    }
  }
  cache.put(cacheKey, JSON.stringify(map), 600); // 快取 10 分鐘
  return map;
}

/**
 * 處理 QR 掃描請求
 */
function handleQrScanRequest(e) {
  const qrContent = (e.parameter.name || "").toString().trim();
  const userId = e.parameter.userId;

  const memberMap = getMemberMap();
  const foundName = memberMap[qrContent];

  if (!foundName) {
    return { status: "error", message: "找不到編號 " + qrContent + " 對應的姓名" };
  }

  const props = PropertiesService.getScriptProperties();
  const activeMode = e.parameter.mode || props.getProperty('MODE_' + userId) || '台語';
  const scanValue = /^LK\d+$/i.test(qrContent) && String(activeMode).indexOf('AGM:') === 0
    ? qrContent.toUpperCase()
    : foundName;

  try {
    syncClickToServer(scanValue, true, activeMode, userId);
    return { status: "success", name: foundName, mode: activeMode };
  } catch (err) {
    return { status: "error", message: "勾選失敗：" + err.toString() };
  }
}

/**
 * 更新裝置的點名模式
 */
function updateDeviceMode(userId, mode) {
  PropertiesService.getScriptProperties().setProperty('MODE_' + userId, mode);
}
