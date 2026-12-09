const newFamilyProxyUrl = (key) => window.getGASProxyUrl
  ? window.getGASProxyUrl(key)
  : `${window.GAS_GATEWAY_BASE_URL}?target=${encodeURIComponent(key)}`;

window.NEW_FAMILY_API_URL = newFamilyProxyUrl('LKC_NewFamily');
window.SUNDAY_ATTENDANCE_API_URL = newFamilyProxyUrl('LKC_SundayserviceAttendance');
window.GROUP_ATTENDANCE_API_URL = newFamilyProxyUrl('LKC_Group');
