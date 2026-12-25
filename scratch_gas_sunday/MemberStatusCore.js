/**
 * MemberStatusCore.js — 會友狀態系統只讀聚合層
 *
 * v1 原則：
 * - 只讀監控，不寫回任何系統。
 * - UID 是主鍵；姓名只作顯示與 fallback。
 * - 小組/團契模板讀名單 + 近一年班表。
 * - 非小組聚會模板只讀名單，不讀班表。
 * - 敬拜團讀近一年服事表。
 * - 門訓狀態先保留入口，回 unknown。
 */

const MEMBER_STATUS_CACHE_PREFIX = 'MEMBER_STATUS_V1_';
const MEMBER_STATUS_CACHE_TTL = 300; // 5 minutes; monitoring data should not stay stale for long.
const MEMBER_STATUS_GROUP_TEMPLATES = ['小組聚會表模板', '團契聚會表模板'];
const MEMBER_STATUS_WORSHIP_EXCLUDED_FIELDS = {
  '年度': true,
  '季度': true,
  '日期': true,
  '聚會類別': true,
  '聚會名稱': true,
  '敬拜曲目': true,
  '講道經文': true,
  '講道題目': true,
  '講員': true,
  'leaves': true
};

function memberStatus_getMembers(data) {
  const aggregate = _memberStatusGetAggregate(data || {});
  const query = String((data && data.query) || '').trim().toLowerCase();
  const group = String((data && data.group) || '').trim();
  const ministry = String((data && data.ministry) || '').trim();

  let members = _memberStatusApplyMemberFilters(aggregate.members, {
    query: query,
    group: group,
    ministry: ministry,
    attendanceSunday: data && data.attendanceSunday,
    attendanceSundaySchool: data && data.attendanceSundaySchool,
    attendanceGroup: data && data.attendanceGroup,
    participation: data && data.participation
  });

  return {
    success: true,
    generatedAt: aggregate.generatedAt,
    serviceRange: aggregate.serviceRange,
    members: members.map(_memberStatusSummarizeProfile),
    filters: aggregate.filters,
    unresolvedParticipants: aggregate.unresolvedParticipants
  };
}

function memberStatus_getProfile(data) {
  const uid = String((data && data.uid) || '').trim();
  const name = String((data && data.name) || '').trim();
  const aggregate = _memberStatusGetAggregate(data || {});
  const profile = aggregate.members.find(m => (uid && m.uid === uid) || (name && m.name === name));
  if (!profile) {
    return {
      success: false,
      message: '找不到會友狀態資料',
      uid: uid,
      name: name
    };
  }
  return {
    success: true,
    generatedAt: aggregate.generatedAt,
    serviceRange: aggregate.serviceRange,
    profile: profile,
    unresolvedParticipants: aggregate.unresolvedParticipants.filter(p => p.name === profile.name || p.uid === profile.uid)
  };
}

function memberStatus_getServiceIndex(data) {
  const aggregate = _memberStatusGetAggregate(data || {});
  return {
    success: true,
    generatedAt: aggregate.generatedAt,
    serviceRange: aggregate.serviceRange,
    ministryConfigs: aggregate.ministryConfigs,
    unresolvedParticipants: aggregate.unresolvedParticipants
  };
}

function memberStatus_getDiscipleshipStatus(data) {
  return _memberStatusGetDiscipleshipStatus(data);
}

function memberStatus_refreshCaches() {
  try {
    const cache = CacheService.getScriptCache();
    cache.remove(MEMBER_STATUS_CACHE_PREFIX + 'aggregate');
  } catch (e) {}
  const aggregate = _memberStatusBuildAggregate({});
  try {
    CacheService.getScriptCache().put(MEMBER_STATUS_CACHE_PREFIX + 'aggregate', JSON.stringify(aggregate), MEMBER_STATUS_CACHE_TTL);
  } catch (e) {}
  return {
    success: true,
    message: 'Member status caches refreshed',
    memberCount: aggregate.members.length,
    unresolvedCount: aggregate.unresolvedParticipants.length,
    generatedAt: aggregate.generatedAt
  };
}

function _memberStatusGetAggregate(options) {
  const force = options && options.forceRefresh;
  if (!force) {
    try {
      const raw = CacheService.getScriptCache().get(MEMBER_STATUS_CACHE_PREFIX + 'aggregate');
      if (raw) return JSON.parse(raw);
    } catch (e) {}
  }

  const aggregate = _memberStatusBuildAggregate(options || {});
  try {
    CacheService.getScriptCache().put(MEMBER_STATUS_CACHE_PREFIX + 'aggregate', JSON.stringify(aggregate), MEMBER_STATUS_CACHE_TTL);
  } catch (e) {}
  return aggregate;
}

function _memberStatusBuildAggregate(options) {
  const now = options.now ? new Date(options.now) : new Date();
  const startDate = options.startDate || _memberStatusFormatDate(_memberStatusAddYears(now, -1));
  const endDate = options.endDate || _memberStatusFormatDate(now);
  const memberRows = (typeof getCachedMembers === 'function') ? getCachedMembers() : (options.memberRows || []);
  const contexts = _memberStatusBuildContexts(memberRows);
  const profilesByUid = {};

  contexts.members.forEach(m => {
    profilesByUid[m.uid] = {
      uid: m.uid,
      name: m.name,
      gender: m.gender,
      memberStatus: {
        excludedFromStats: _memberStatusIsTruthy(m.excludedFromStats),
        note: m.note,
        updatedAt: m.updatedAt
      },
      groups: m.groups.map(g => ({
        name: g,
        type: '',
        role: m.rolesByGroup[g] || '小羊',
        nickname: ''
      })),
      groupMinistries: [],
      churchMinistries: [],
      worship: {
        serviceRange: startDate + ' ~ ' + endDate,
        positions: [],
        serviceHistory: []
      },
      attendance: _memberStatusEmptyAttendance(startDate, endDate),
      participation: {
        ministryCount: 0,
        serviceCount: 0,
        level: 'none',
        dots: 0
      },
      discipleship: _memberStatusGetDiscipleshipStatus({ uid: m.uid, name: m.name }),
      unresolvedParticipants: []
    };
  });

  const unresolved = [];
  const ministryConfigs = _memberStatusGetMinistryConfigs();
  _memberStatusAttachMinistryData(profilesByUid, contexts, ministryConfigs, startDate, endDate, unresolved);
  _memberStatusAttachWorshipData(profilesByUid, contexts, startDate, endDate, unresolved);
  _memberStatusAttachAttendanceData(profilesByUid, contexts, startDate, endDate);

  const members = Object.keys(profilesByUid)
    .map(uid => profilesByUid[uid])
    .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'zh-Hant'));
  _memberStatusAttachParticipationData(members);
  members.forEach(member => {
    member.attendance = _memberStatusPublicAttendance(member.attendance);
  });

  const ministryFilters = _memberStatusUnique([].concat.apply([], members.map(m =>
    m.groupMinistries.map(x => x.groupName || x.ministryName).concat(m.churchMinistries.map(x => x.ministryName))
  )));
  if (members.some(m => m.worship && (m.worship.serviceHistory || []).length > 0)) {
    ministryFilters.push('敬拜團');
  }

  const filters = {
    groups: _memberStatusUnique([].concat.apply([], members.map(m => m.groups.map(g => g.name)))).sort(),
    ministries: _memberStatusUnique(ministryFilters).sort(),
    roles: (typeof MEMBER_ROLES !== 'undefined') ? MEMBER_ROLES.slice() : ['核心同工', '一般同工', '小羊', '陪伴同工'],
    attendanceOptions: [
      { value: '', label: '全部' },
      { value: 'present', label: '有出席' },
      { value: 'absent', label: '未出席' },
      { value: 'high', label: '高出席率' },
      { value: 'low', label: '低出席率' }
    ],
    participationOptions: [
      { value: '', label: '全部' },
      { value: 'high', label: '參與較高' },
      { value: 'medium', label: '參與中等' },
      { value: 'low', label: '參與較低' },
      { value: 'none', label: '尚無參與' }
    ]
  };

  return {
    generatedAt: _memberStatusFormatDateTime(now),
    serviceRange: { startDate: startDate, endDate: endDate },
    members: members,
    ministryConfigs: ministryConfigs.map(c => ({
      id: c.id,
      name: c.name,
      template: c.template,
      status: c.status,
      readMode: _memberStatusIsGroupMinistryTemplate(c.template) ? 'membership+schedule' : 'membership-only'
    })),
    unresolvedParticipants: unresolved,
    filters: filters
  };
}

function _memberStatusBuildContexts(memberRows) {
  const members = [];
  const uidMap = {};
  const names = {};

  (memberRows || []).forEach(row => {
    const name = _memberStatusClean(row[0]);
    const uid = _memberStatusClean(row[7]);
    if (!name || !uid) return;
    if (_memberStatusIsTruthy(row[4])) return;
    const groups = (typeof parseGroupString === 'function')
      ? parseGroupString(row[8])
      : _memberStatusSplitNames(row[8]);
    const rolesByGroup = (typeof parseGroupRoles === 'function')
      ? parseGroupRoles(row[8], row[9])
      : {};
    const member = {
      name: name,
      gender: _memberStatusClean(row[1]),
      createdAt: row[2],
      note: _memberStatusClean(row[3]),
      excludedFromStats: row[4],
      updatedAt: row[5],
      changeLog: _memberStatusClean(row[6]),
      uid: uid,
      groups: groups,
      rolesByGroup: rolesByGroup
    };
    members.push(member);
    uidMap[uid] = member;
    if (!names[name]) names[name] = [];
    names[name].push(member);
  });

  return { members: members, uidMap: uidMap, names: names };
}

function _memberStatusGetMinistryConfigs() {
  if (typeof getMinistrySS !== 'function') return [];
  try {
    if (typeof ensureConfigSchemaV3 === 'function') ensureConfigSchemaV3();
    const data = (typeof _getConfigData === 'function')
      ? _getConfigData()
      : (getMinistrySS().getSheetByName('Config').getDataRange().getValues());
    const configs = [];
    for (let i = 1; i < data.length; i++) {
      const row = data[i] || [];
      const name = _memberStatusClean(row[2]);
      if (!name) continue;
      configs.push({
        uuid: _memberStatusClean(row[0]),
        id: _memberStatusClean(row[1]),
        name: name,
        template: _memberStatusClean(row[3]) || '其他',
        status: _memberStatusClean(row[4]) || '啟用',
        customMembers: _memberStatusParseJsonArray(row[6]),
        pageFieldConfig: _memberStatusParseJsonObject(row[8])
      });
    }
    return configs.filter(c => c.status !== '停用');
  } catch (e) {
    return [];
  }
}

function _memberStatusAttachMinistryData(profilesByUid, contexts, configs, startDate, endDate, unresolved) {
  configs.forEach(config => {
    const isGroup = _memberStatusIsGroupMinistryTemplate(config.template);
    const sheet = _memberStatusGetMinistrySheet(config.name);
    const rows = sheet ? _memberStatusSheetToObjects(sheet) : [];
    const members = _memberStatusResolveMinistryMembers(config, rows, isGroup);

    members.forEach(memberName => {
      const resolved = _memberStatusResolvePerson(memberName, contexts);
      if (!resolved.uid) {
        unresolved.push(_memberStatusUnresolved('ministry-membership', memberName, config.name, config.template, resolved.reason));
        return;
      }
      const profile = profilesByUid[resolved.uid];
      if (!profile) return;
      if (isGroup) {
        _memberStatusEnsureGroupMinistry(profile, config, startDate, endDate);
      } else {
        _memberStatusEnsureChurchMinistry(profile, config);
      }
    });

    if (!isGroup) return;

    rows.forEach(row => {
      const date = _memberStatusNormalizeDate(row['日期']);
      if (!date || date < startDate || date > endDate) return;
      Object.keys(row).forEach(field => {
        if (_memberStatusIsMetaField(field)) return;
        _memberStatusSplitNames(row[field]).forEach(personName => {
          const resolved = _memberStatusResolvePerson(personName, contexts);
          if (!resolved.uid) {
            unresolved.push(_memberStatusUnresolved('group-ministry-schedule', personName, config.name, field, resolved.reason, date));
            return;
          }
          const profile = profilesByUid[resolved.uid];
          if (!profile) return;
          const item = _memberStatusEnsureGroupMinistry(profile, config, startDate, endDate);
          if (item.duties.indexOf(field) === -1) item.duties.push(field);
          item.serviceHistory.push({
            date: date,
            duty: field,
            ministryName: config.name,
            template: config.template,
            topic: row['主題'] || '',
            source: 'ministry'
          });
        });
      });
    });
  });
}

function _memberStatusAttachWorshipData(profilesByUid, contexts, startDate, endDate, unresolved) {
  if (typeof getScheduleByDateRange !== 'function') return;
  let result;
  try {
    result = getScheduleByDateRange({ startDate: startDate, endDate: endDate });
  } catch (e) {
    return;
  }
  const rows = (result && result.data) || [];
  rows.forEach(row => {
    const date = _memberStatusNormalizeDate(row['日期']);
    if (!date || date < startDate || date > endDate) return;
    Object.keys(row).forEach(field => {
      if (MEMBER_STATUS_WORSHIP_EXCLUDED_FIELDS[field]) return;
      _memberStatusSplitNames(row[field]).forEach(personName => {
        const resolved = _memberStatusResolvePerson(personName, contexts);
        if (!resolved.uid) {
          unresolved.push(_memberStatusUnresolved('worship-schedule', personName, '敬拜團', field, resolved.reason, date));
          return;
        }
        const profile = profilesByUid[resolved.uid];
        if (!profile) return;
        if (profile.worship.positions.indexOf(field) === -1) profile.worship.positions.push(field);
        profile.worship.serviceHistory.push({
          date: date,
          position: field,
          meetingName: row['聚會名稱'] || '',
          meetingType: row['聚會類別'] || '',
          source: 'worship'
        });
      });
    });
  });
}

function _memberStatusAttachAttendanceData(profilesByUid, contexts, startDate, endDate) {
  _memberStatusAttachSundayAttendance(profilesByUid, contexts, startDate, endDate);
  _memberStatusAttachGroupAttendance(profilesByUid, contexts, startDate, endDate);
}

function _memberStatusAttachSundayAttendance(profilesByUid, contexts, startDate, endDate) {
  if (typeof getSS !== 'function') return;
  let sheets = [];
  try {
    const ss = getSS();
    sheets = (ss && typeof ss.getSheets === 'function') ? ss.getSheets() : [];
  } catch (e) {
    return;
  }

  sheets.forEach(sheet => {
    const sheetName = (sheet && typeof sheet.getName === 'function') ? sheet.getName() : '';
    const bucketName = _memberStatusGetSundayAttendanceBucket(sheetName);
    if (!bucketName) return;

    const rows = _memberStatusSheetRows(sheet);
    rows.forEach(row => {
      const date = _memberStatusNormalizeDate(row[0]);
      if (!date || date < startDate || date > endDate) return;
      const presentUids = _memberStatusParseAttendanceUids(row[1], contexts);
      Object.keys(profilesByUid).forEach(uid => {
        _memberStatusAddAttendanceSession(profilesByUid[uid].attendance[bucketName], date, presentUids.indexOf(uid) !== -1);
      });
    });
  });
}

function _memberStatusGetSundayAttendanceBucket(sheetName) {
  const name = String(sheetName || '');
  if (['台語點名紀錄', '華語點名紀錄', '聯合點名紀錄'].indexOf(name) !== -1) return 'sunday';
  if (name.indexOf('主日學') !== -1 && name.indexOf('點名紀錄') !== -1) return 'sundaySchool';
  return '';
}

function _memberStatusAttachGroupAttendance(profilesByUid, contexts, startDate, endDate) {
  if (typeof getGroupSS !== 'function') return;
  let sheets = [];
  try {
    const ss = getGroupSS();
    sheets = (ss && typeof ss.getSheets === 'function') ? ss.getSheets() : [];
  } catch (e) {
    return;
  }

  const groupMembers = {};
  contexts.members.forEach(member => {
    (member.groups || []).forEach(groupName => {
      if (!groupMembers[groupName]) groupMembers[groupName] = [];
      groupMembers[groupName].push(member.uid);
    });
  });

  sheets.forEach(sheet => {
    const sheetName = (sheet && typeof sheet.getName === 'function') ? sheet.getName() : '';
    if (sheetName.indexOf('_點名紀錄') === -1) return;
    const groupName = sheetName.replace(/_點名紀錄$/, '');
    const targetUids = groupMembers[groupName] || [];
    if (!targetUids.length) return;

    const rows = _memberStatusSheetRows(sheet);
    rows.forEach(row => {
      const date = _memberStatusNormalizeDate(row[0]);
      if (!date || date < startDate || date > endDate) return;
      const presentUids = _memberStatusParseAttendanceUids(row[1], contexts);
      targetUids.forEach(uid => {
        if (profilesByUid[uid]) {
          _memberStatusAddAttendanceSession(profilesByUid[uid].attendance.group, date, presentUids.indexOf(uid) !== -1, groupName);
        }
      });
    });
  });
}

function _memberStatusSheetRows(sheet) {
  if (!sheet || typeof sheet.getDataRange !== 'function') return [];
  try {
    const values = sheet.getDataRange().getValues();
    return values.slice(1);
  } catch (e) {
    return [];
  }
}

function _memberStatusParseAttendanceUids(value, contexts) {
  if (!value) return [];
  const seen = {};
  const out = [];
  _memberStatusSplitNames(value).forEach(item => {
    let uid = '';
    const cleaned = _memberStatusCleanPersonName(item);
    if (/^LK\d+$/i.test(cleaned)) {
      uid = cleaned.toUpperCase();
    } else {
      const resolved = _memberStatusResolvePerson(cleaned, contexts);
      uid = resolved.uid || '';
    }
    if (uid && !seen[uid]) {
      seen[uid] = true;
      out.push(uid);
    }
  });
  return out;
}

function _memberStatusAddAttendanceSession(bucket, date, attended, groupName) {
  if (!bucket) return;
  if (!bucket._sessionDates) bucket._sessionDates = {};
  if (!bucket._attendedDates) bucket._attendedDates = {};
  const sessionKey = groupName ? groupName + '|' + date : date;
  if (!bucket._sessionDates[sessionKey]) {
    bucket._sessionDates[sessionKey] = true;
    bucket.total += 1;
  }
  if (attended && !bucket._attendedDates[sessionKey]) {
    bucket._attendedDates[sessionKey] = true;
    bucket.count += 1;
    bucket.lastDate = (!bucket.lastDate || date > bucket.lastDate) ? date : bucket.lastDate;
  }
  bucket.rate = bucket.total > 0 ? Math.round((bucket.count / bucket.total) * 100) : 0;
}

function _memberStatusEmptyAttendance(startDate, endDate) {
  return {
    serviceRange: startDate + ' ~ ' + endDate,
    sunday: _memberStatusEmptyAttendanceBucket(),
    sundaySchool: _memberStatusEmptyAttendanceBucket(),
    group: _memberStatusEmptyAttendanceBucket()
  };
}

function _memberStatusEmptyAttendanceBucket() {
  return {
    count: 0,
    total: 0,
    rate: 0,
    lastDate: ''
  };
}

function _memberStatusPublicAttendance(attendance) {
  const base = attendance || _memberStatusEmptyAttendance('', '');
  return {
    serviceRange: base.serviceRange || '',
    sunday: _memberStatusPublicAttendanceBucket(base.sunday),
    sundaySchool: _memberStatusPublicAttendanceBucket(base.sundaySchool),
    group: _memberStatusPublicAttendanceBucket(base.group)
  };
}

function _memberStatusPublicAttendanceBucket(bucket) {
  const count = bucket && bucket.count ? bucket.count : 0;
  const total = bucket && bucket.total ? bucket.total : 0;
  return {
    count: count,
    total: total,
    rate: total > 0 ? Math.round((count / total) * 100) : 0,
    lastDate: (bucket && bucket.lastDate) || ''
  };
}

function _memberStatusAttachParticipationData(members) {
  members.forEach(member => {
    const groupServiceCount = (member.groupMinistries || []).reduce((sum, item) => sum + ((item.serviceHistory || []).length), 0);
    const worshipServiceCount = member.worship && member.worship.serviceHistory ? member.worship.serviceHistory.length : 0;
    const ministryCount = (member.groupMinistries || []).length +
      (member.churchMinistries || []).length +
      ((member.worship && member.worship.positions) ? member.worship.positions.length : 0);
    const serviceCount = groupServiceCount + worshipServiceCount;
    member.participation = {
      ministryCount: ministryCount,
      serviceCount: serviceCount,
      level: _memberStatusParticipationLevel(ministryCount),
      dots: Math.min(12, ministryCount)
    };
  });
}

function _memberStatusParticipationLevel(count) {
  if (count >= 4) return 'high';
  if (count >= 2) return 'medium';
  if (count >= 1) return 'low';
  return 'none';
}

function _memberStatusResolveMinistryMembers(config, rows, isGroup) {
  const names = [];
  if (Array.isArray(config.customMembers)) {
    config.customMembers.forEach(item => {
      if (typeof item === 'string') names.push(item);
      else if (item && item.name) names.push(item.name);
    });
  }

  if (!isGroup) {
    rows.forEach(row => {
      ['姓名', '名字', '成員', '同工', '人員', '服事人員'].forEach(field => {
        if (row[field]) names.push.apply(names, _memberStatusSplitNames(row[field]));
      });
    });
  }

  return _memberStatusUnique(names.map(_memberStatusClean).filter(Boolean));
}

function _memberStatusEnsureGroupMinistry(profile, config, startDate, endDate) {
  let item = profile.groupMinistries.find(x => x.groupName === config.name);
  if (!item) {
    const group = profile.groups.find(g => g.name === config.name);
    item = {
      groupName: config.name,
      ministryName: config.name,
      template: config.template,
      role: group ? group.role : '',
      serviceRange: startDate + ' ~ ' + endDate,
      duties: [],
      serviceHistory: []
    };
    profile.groupMinistries.push(item);
  }
  return item;
}

function _memberStatusEnsureChurchMinistry(profile, config) {
  let item = profile.churchMinistries.find(x => x.ministryName === config.name);
  if (!item) {
    item = {
      ministryName: config.name,
      template: config.template,
      membership: 'listed',
      duties: [],
      serviceHistory: []
    };
    profile.churchMinistries.push(item);
  }
  return item;
}

function _memberStatusGetMinistrySheet(name) {
  try {
    if (typeof getMinistrySS !== 'function') return null;
    return getMinistrySS().getSheetByName(name);
  } catch (e) {
    return null;
  }
}

function _memberStatusSheetToObjects(sheet) {
  if (!sheet || sheet.getLastRow() < 2 || sheet.getLastColumn() < 1) return [];
  const values = sheet.getDataRange().getValues();
  const headers = (values[0] || []).map(h => _memberStatusClean(h));
  const rows = [];
  for (let r = 1; r < values.length; r++) {
    const obj = {};
    let empty = true;
    for (let c = 0; c < headers.length; c++) {
      if (!headers[c]) continue;
      let value = values[r][c];
      if (value instanceof Date) value = _memberStatusFormatDate(value);
      if (value !== '' && value !== null && value !== undefined) empty = false;
      obj[headers[c]] = value;
    }
    if (!empty) rows.push(obj);
  }
  return rows;
}

function _memberStatusResolvePerson(name, contexts) {
  const cleaned = _memberStatusCleanPersonName(name);
  if (!cleaned) return { uid: '', reason: 'empty-name' };
  if (/^LK\d{5,}$/i.test(cleaned) && contexts.uidMap[cleaned]) return { uid: cleaned };
  const matches = contexts.names[cleaned] || [];
  if (matches.length === 1) return { uid: matches[0].uid };
  if (matches.length > 1) return { uid: '', reason: 'duplicate-name' };
  return { uid: '', reason: 'not-found' };
}

function _memberStatusApplyMemberFilters(members, filters) {
  const query = String((filters && filters.query) || '').trim().toLowerCase();
  const group = String((filters && filters.group) || '').trim();
  const ministry = String((filters && filters.ministry) || '').trim();
  const attendanceSunday = String((filters && filters.attendanceSunday) || '').trim();
  const attendanceSundaySchool = String((filters && filters.attendanceSundaySchool) || '').trim();
  const attendanceGroup = String((filters && filters.attendanceGroup) || '').trim();
  const participation = String((filters && filters.participation) || '').trim();

  return (members || []).filter(member => {
    const matchesQuery = !query ||
      String(member.uid || '').toLowerCase().indexOf(query) !== -1 ||
      String(member.name || '').toLowerCase().indexOf(query) !== -1;
    const matchesGroup = !group || (member.groups || []).some(g => g.name === group);
    const matchesMinistry = !ministry ||
      (member.groupMinistries || []).some(x => x.groupName === ministry || x.ministryName === ministry) ||
      (member.churchMinistries || []).some(x => x.ministryName === ministry) ||
      (member.worship && (member.worship.serviceHistory || []).length > 0 && ministry === '敬拜團');
    const attendance = member.attendance || _memberStatusEmptyAttendance('', '');
    return matchesQuery &&
      matchesGroup &&
      matchesMinistry &&
      _memberStatusMatchesAttendanceFilter(attendance.sunday, attendanceSunday) &&
      _memberStatusMatchesAttendanceFilter(attendance.sundaySchool, attendanceSundaySchool) &&
      _memberStatusMatchesAttendanceFilter(attendance.group, attendanceGroup) &&
      _memberStatusMatchesParticipationFilter(member.participation, participation);
  });
}

function _memberStatusMatchesAttendanceFilter(bucket, filter) {
  if (!filter) return true;
  const count = bucket && bucket.count ? bucket.count : 0;
  const total = bucket && bucket.total ? bucket.total : 0;
  const rate = total > 0 ? Math.round((count / total) * 100) : 0;
  if (filter === 'present') return count > 0;
  if (filter === 'absent') return count === 0;
  if (filter === 'high') return total > 0 && rate >= 70;
  if (filter === 'low') return total > 0 && rate < 50;
  return true;
}

function _memberStatusMatchesParticipationFilter(participation, filter) {
  if (!filter) return true;
  return participation && participation.level === filter;
}

function _memberStatusSummarizeProfile(profile) {
  return {
    uid: profile.uid,
    name: profile.name,
    gender: profile.gender,
    groups: profile.groups,
    groupMinistries: profile.groupMinistries.map(x => x.groupName || x.ministryName).filter(Boolean),
    churchMinistries: profile.churchMinistries.map(x => x.ministryName).filter(Boolean),
    worshipPositions: profile.worship.positions || [],
    groupMinistryCount: profile.groupMinistries.length,
    churchMinistryCount: profile.churchMinistries.length,
    worshipServiceCount: profile.worship.serviceHistory.length,
    attendance: profile.attendance,
    participation: profile.participation,
    discipleship: profile.discipleship
  };
}

function _memberStatusGetDiscipleshipStatus(data) {
  return {
    status: 'unknown',
    stage: null,
    source: 'reserved',
    uid: data && data.uid ? data.uid : '',
    name: data && data.name ? data.name : ''
  };
}

function _memberStatusIsGroupMinistryTemplate(template) {
  return MEMBER_STATUS_GROUP_TEMPLATES.indexOf(String(template || '').trim()) !== -1;
}

function _memberStatusIsMetaField(field) {
  return ['日期', '主題', '經文', '地點', '講員', '備註', '分頁名稱', '模板類型'].indexOf(String(field || '').trim()) !== -1;
}

function _memberStatusSplitNames(value) {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value.map(_memberStatusCleanPersonName).filter(Boolean);
  }
  return String(value)
    .split(/[、,，;；\n\r/]+/)
    .map(_memberStatusCleanPersonName)
    .filter(Boolean);
}

function _memberStatusCleanPersonName(value) {
  return _memberStatusClean(value)
    .replace(/\(.+?\)/g, '')
    .replace(/（.+?）/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function _memberStatusClean(value) {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return _memberStatusFormatDate(value);
  return String(value).trim();
}

function _memberStatusNormalizeDate(value) {
  if (!value) return '';
  if (value instanceof Date) return _memberStatusFormatDate(value);
  const s = String(value).trim();
  const m = s.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
  if (!m) return '';
  return m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0');
}

function _memberStatusFormatDate(date) {
  if (!date || isNaN(date.getTime())) return '';
  if (typeof Utilities !== 'undefined' && typeof Session !== 'undefined') {
    return Utilities.formatDate(date, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + d;
}

function _memberStatusFormatDateTime(date) {
  if (!date || isNaN(date.getTime())) return '';
  if (typeof Utilities !== 'undefined' && typeof Session !== 'undefined') {
    return Utilities.formatDate(date, Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
  }
  return _memberStatusFormatDate(date) + ' ' + String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0') + ':' + String(date.getSeconds()).padStart(2, '0');
}

function _memberStatusAddYears(date, years) {
  const copy = new Date(date.getTime());
  copy.setFullYear(copy.getFullYear() + years);
  return copy;
}

function _memberStatusUnique(values) {
  const seen = {};
  const out = [];
  (values || []).forEach(v => {
    const key = _memberStatusClean(v);
    if (!key || seen[key]) return;
    seen[key] = true;
    out.push(key);
  });
  return out;
}

function _memberStatusParseJsonArray(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(String(value));
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

function _memberStatusParseJsonObject(value) {
  if (!value) return null;
  if (typeof value === 'object') return value;
  try {
    const parsed = JSON.parse(String(value));
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch (e) {
    return null;
  }
}

function _memberStatusIsTruthy(value) {
  const s = String(value || '').trim().toLowerCase();
  return value === true || s === 'true' || s === 'yes' || s === '1' || s === '是';
}

function _memberStatusUnresolved(type, name, source, field, reason, date) {
  return {
    type: type,
    name: _memberStatusCleanPersonName(name),
    source: source || '',
    field: field || '',
    reason: reason || 'unknown',
    date: date || ''
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    _memberStatusBuildContexts,
    _memberStatusAttachMinistryData,
    _memberStatusAttachWorshipData,
    _memberStatusResolvePerson,
    _memberStatusIsGroupMinistryTemplate,
    _memberStatusSplitNames,
    _memberStatusBuildAggregate,
    _memberStatusSummarizeProfile,
    _memberStatusApplyMemberFilters
  };
}
