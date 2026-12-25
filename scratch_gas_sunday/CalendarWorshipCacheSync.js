/**
 * 行事曆異動後同步失效敬拜團的相依快取。
 *
 * 行事曆與正式敬拜團是不同的 GAS 專案；Firebase topic 可由本專案直接
 * 刪除，但正式敬拜團的 CacheService 必須透過其 Web App 主動清除。
 */
const _LEGACY_WORSHIP_GAS_URL = 'https://script.google.com/macros/s/AKfycbyk_6tUucVg-U4rRQjYHvk632teZyxufDkNX_X1WRUXPMGgsTaemVXD_mv9kBDjuSwOnA/exec';
const _WORSHIP_CALENDAR_DEPENDENT_TOPICS = [
  'cal_getTypes', 'cal_getFields', 'cal_getEvents', 'cal_getEvent',
  'getSchedule', 'getScheduleByDateRange',
  'worship_getSchedule', 'worship_getScheduleByDateRange'
];

function invalidateWorshipCalendarDependencyCaches() {
  // 此快取由前端 Firebase SDK 直接管理。實測 service-account 路徑可能
  // 回報成功卻未實際刪除，因此行事曆寫入改用同一個 RTDB 公開 cache 路徑。
  let firebaseCacheCleared = false;
  try {
    const updates = {};
    _WORSHIP_CALENDAR_DEPENDENT_TOPICS.forEach(topic => { updates[topic] = null; });
    const response = UrlFetchApp.fetch(FIREBASE_DB_URL + '/cache.json', {
      method: 'patch',
      contentType: 'application/json',
      payload: JSON.stringify(updates),
      muteHttpExceptions: true
    });
    const status = response.getResponseCode();
    firebaseCacheCleared = status >= 200 && status < 300;
    if (!firebaseCacheCleared) {
      Logger.log('[calendar] Firebase 敬拜團快取清除失敗：HTTP ' + status);
    }
  } catch (error) {
    Logger.log('[calendar] Firebase 敬拜團快取清除例外：' + error.message);
  }

  // 合併版敬拜團與行事曆同屬本 GAS，直接移除其跨表讀取快取。
  if (typeof clearCalendarLinkCache === 'function') clearCalendarLinkCache();

  let legacyWorshipCacheCleared = false;
  try {
    const response = UrlFetchApp.fetch(_LEGACY_WORSHIP_GAS_URL, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify({
        action: 'clearCalendarLinkCache',
        token: SECRET_TOKEN,
        data: {}
      }),
      muteHttpExceptions: true
    });
    const status = response.getResponseCode();
    const body = JSON.parse(response.getContentText() || '{}');
    legacyWorshipCacheCleared = status >= 200 && status < 300 && body.status === 'success';
    if (!legacyWorshipCacheCleared) {
      Logger.log('[calendar] 正式敬拜團快取清除失敗：HTTP ' + status + ' ' + (body.message || ''));
    }
  } catch (error) {
    Logger.log('[calendar] 正式敬拜團快取清除例外：' + error.message);
  }

  return {
    firebaseCacheCleared: firebaseCacheCleared,
    legacyWorshipCacheCleared: legacyWorshipCacheCleared
  };
}

function calendarActionMutatesData(action) {
  return [
    'save',
    'cal_setupSchema', 'cal_migrateOldData', 'cal_clearNewData',
    'cal_addType', 'cal_updateType', 'cal_deleteType',
    'cal_addField', 'cal_updateField', 'cal_deleteField', 'cal_reorderFields',
    'cal_addEvent', 'cal_updateEvent', 'cal_deleteEvent', 'cal_addEventsBatch'
  ].indexOf(action) !== -1;
}
