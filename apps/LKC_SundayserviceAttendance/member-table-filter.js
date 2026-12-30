(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MemberTableFilter = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var EMPTY_TOKEN = '__EMPTY__';
  var EMPTY_LABEL = '（空白）';
  var UNGROUPED_LABEL = '未分組';

  function normalizeText(value) {
    return String(value == null ? '' : value).trim();
  }

  function parseDateValue(raw) {
    var text = normalizeText(raw);
    if (!text) return null;
    var match = text.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
    if (match) {
      var year = parseInt(match[1], 10);
      var month = parseInt(match[2], 10) - 1;
      var day = parseInt(match[3], 10);
      var ts = Date.UTC(year, month, day);
      if (!isNaN(ts)) return ts;
    }
    var parsed = Date.parse(text);
    return isNaN(parsed) ? null : parsed;
  }

  function compareNatural(a, b) {
    var sa = normalizeText(a);
    var sb = normalizeText(b);
    if (sa === sb) return 0;
    if (!sa) return 1;
    if (!sb) return -1;
    var ma = sa.match(/^([^\d]*)(\d+)(.*)$/);
    var mb = sb.match(/^([^\d]*)(\d+)(.*)$/);
    if (ma && mb && ma[1].toUpperCase() === mb[1].toUpperCase()) {
      var na = parseInt(ma[2], 10);
      var nb = parseInt(mb[2], 10);
      if (na !== nb) return na - nb;
      return ma[3].localeCompare(mb[3], 'zh-Hant', { numeric: true, sensitivity: 'base' });
    }
    return sa.localeCompare(sb, 'zh-Hant', { numeric: true, sensitivity: 'base' });
  }

  function compareText(a, b) {
    var sa = normalizeText(a);
    var sb = normalizeText(b);
    if (sa === sb) return 0;
    if (!sa) return 1;
    if (!sb) return -1;
    return sa.localeCompare(sb, 'zh-Hant', { numeric: true, sensitivity: 'base' });
  }

  function compareDate(a, b) {
    var sa = normalizeText(a);
    var sb = normalizeText(b);
    if (sa === sb) return 0;
    if (!sa) return 1;
    if (!sb) return -1;
    var ta = parseDateValue(sa);
    var tb = parseDateValue(sb);
    if (ta !== null && tb !== null && ta !== tb) return ta - tb;
    return sa.localeCompare(sb, 'zh-Hant', { numeric: true });
  }

  function getGeneralStatusLabel(row, usageByUid) {
    var isExcluded = (row[4] === true || row[4] === 'TRUE');
    var uid = normalizeText(row[7]).toUpperCase();
    var usage = (usageByUid && uid && usageByUid[uid]) || {};
    if (usage.effective && isExcluded) return '有效 / 不統計';
    if (usage.effective) return '有效';
    if (isExcluded) return '不統計';
    return '正常';
  }

  function getGeneralGroupTokens(row) {
    var groupStr = normalizeText(row[8]);
    if (!groupStr) return [UNGROUPED_LABEL];
    var parts = groupStr.split('、').map(function (g) { return g.trim(); }).filter(Boolean);
    return parts.length > 0 ? parts : [UNGROUPED_LABEL];
  }

  function getOfficialLockTokens(member) {
    var activeLabel = member.isActive === false ? '已停用' : '啟用';
    var catCode = member.categoryCode || member.category_code || '';
    var uid = normalizeText(member.uid);
    var lockLabel = '';
    if (catCode === 'CAT_5' || catCode === 'CAT_6') {
      lockLabel = '獨立未陪餐會員';
    } else if (uid) {
      lockLabel = '已對應並鎖定';
    } else {
      lockLabel = '空白未對應';
    }
    return [activeLabel, lockLabel];
  }

  var TABLE_COLUMNS = {
    general: {
      name: {
        label: '姓名',
        sortType: 'text',
        getTokens: function (row) {
          var v = normalizeText(row[0]);
          return [v || EMPTY_TOKEN];
        },
        getSortValue: function (row) { return normalizeText(row[0]); },
        getSearchText: function (row) { return normalizeText(row[0]); }
      },
      uid: {
        label: '會友代碼',
        sortType: 'natural',
        getTokens: function (row) {
          var v = normalizeText(row[7]);
          return [v || EMPTY_TOKEN];
        },
        getSortValue: function (row) { return normalizeText(row[7]); },
        getSearchText: function (row) { return normalizeText(row[7]); }
      },
      gender: {
        label: '性別',
        sortType: 'text',
        getTokens: function (row) {
          var v = normalizeText(row[1]);
          return [v || EMPTY_TOKEN];
        },
        getSortValue: function (row) { return normalizeText(row[1]); },
        getSearchText: function (row) { return normalizeText(row[1]); }
      },
      group: {
        label: '所屬小組',
        sortType: 'text',
        multi: true,
        getTokens: function (row) {
          return getGeneralGroupTokens(row);
        },
        getSortValue: function (row) {
          var v = normalizeText(row[8]);
          return v || '';
        },
        getSearchText: function (row) {
          return getGeneralGroupTokens(row).join('、');
        }
      },
      createdAt: {
        label: '建立日期',
        sortType: 'date',
        getTokens: function (row) {
          var v = normalizeText(row[2]);
          return [v || EMPTY_TOKEN];
        },
        getSortValue: function (row) { return normalizeText(row[2]); },
        getSearchText: function (row) { return normalizeText(row[2]); }
      },
      note: {
        label: '備註',
        sortType: 'text',
        getTokens: function (row) {
          var v = normalizeText(row[3]);
          return [v || EMPTY_TOKEN];
        },
        getSortValue: function (row) { return normalizeText(row[3]); },
        getSearchText: function (row) { return normalizeText(row[3]); }
      },
      status: {
        label: '狀態',
        sortType: 'text',
        getTokens: function (row, ctx) {
          return [getGeneralStatusLabel(row, ctx && ctx.usageByUid)];
        },
        getSortValue: function (row, ctx) {
          return getGeneralStatusLabel(row, ctx && ctx.usageByUid);
        },
        getSearchText: function (row, ctx) {
          return getGeneralStatusLabel(row, ctx && ctx.usageByUid);
        }
      }
    },
    official: {
      officialMemberCode: {
        label: '正式會員編號',
        sortType: 'natural',
        getTokens: function (m) {
          var v = normalizeText(m.officialMemberCode || m.official_member_code);
          return [v || EMPTY_TOKEN];
        },
        getSortValue: function (m) { return normalizeText(m.officialMemberCode || m.official_member_code); },
        getSearchText: function (m) { return normalizeText(m.officialMemberCode || m.official_member_code); }
      },
      name: {
        label: '會員姓名',
        sortType: 'text',
        getTokens: function (m) {
          var v = normalizeText(m.name);
          return [v || EMPTY_TOKEN];
        },
        getSortValue: function (m) { return normalizeText(m.name); },
        getSearchText: function (m) { return normalizeText(m.name); }
      },
      category: {
        label: '會員類別',
        sortType: 'text',
        getTokens: function (m) {
          var v = normalizeText(m.categoryName || m.category_name);
          return [v || EMPTY_TOKEN];
        },
        getSortValue: function (m) { return normalizeText(m.categoryCode || m.category_code || m.categoryName || m.category_name); },
        getSearchText: function (m) { return normalizeText(m.categoryName || m.category_name); }
      },
      uid: {
        label: '對應會友編號',
        sortType: 'natural',
        getTokens: function (m) {
          var v = normalizeText(m.uid);
          return [v || EMPTY_TOKEN];
        },
        getSortValue: function (m) { return normalizeText(m.uid); },
        getSearchText: function (m) { return normalizeText(m.uid); }
      },
      lockStatus: {
        label: '防覆寫與鎖定狀態',
        sortType: 'text',
        multi: true,
        getTokens: function (m) {
          return getOfficialLockTokens(m);
        },
        getSortValue: function (m) {
          return getOfficialLockTokens(m).join(' ');
        },
        getSearchText: function (m) {
          return getOfficialLockTokens(m).join(' ');
        }
      },
      votingRights: {
        label: '和會表決權',
        sortType: 'text',
        getTokens: function (m) {
          var has = m.votingRights !== undefined ? !!m.votingRights : !!m.voting_rights;
          return [has ? '有' : '無'];
        },
        getSortValue: function (m) {
          var has = m.votingRights !== undefined ? !!m.votingRights : !!m.voting_rights;
          return has ? '有' : '無';
        },
        getSearchText: function (m) {
          var has = m.votingRights !== undefined ? !!m.votingRights : !!m.voting_rights;
          return has ? '有' : '無';
        }
      },
      isResident: {
        label: '居住本地',
        sortType: 'text',
        getTokens: function (m) {
          var res = m.isResident !== undefined ? !!m.isResident : !!m.is_resident;
          return [res ? '是' : '否'];
        },
        getSortValue: function (m) {
          var res = m.isResident !== undefined ? !!m.isResident : !!m.is_resident;
          return res ? '是' : '否';
        },
        getSearchText: function (m) {
          var res = m.isResident !== undefined ? !!m.isResident : !!m.is_resident;
          return res ? '是' : '否';
        }
      }
    }
  };

  function createState() {
    return {
      filters: {},
      sort: { col: null, dir: null }
    };
  }

  function getColumnDef(tableType, colKey) {
    var table = TABLE_COLUMNS[tableType];
    return table ? table[colKey] || null : null;
  }

  function formatOptionLabel(token) {
    return token === EMPTY_TOKEN ? EMPTY_LABEL : token;
  }

  function isColumnFilterActive(filterEntry) {
    if (!filterEntry) return false;
    var hasSelected = Array.isArray(filterEntry.selected);
    var hasKeyword = normalizeText(filterEntry.keyword).length > 0;
    return hasSelected || hasKeyword;
  }

  function matchesColumnFilter(row, colDef, filterEntry, ctx) {
    if (!isColumnFilterActive(filterEntry)) return true;
    var tokens = colDef.getTokens(row, ctx);
    if (Array.isArray(filterEntry.selected)) {
      if (filterEntry.selected.length === 0) return false;
      var matchedAny = false;
      for (var i = 0; i < tokens.length; i++) {
        if (filterEntry.selected.indexOf(tokens[i]) !== -1) {
          matchedAny = true;
          break;
        }
      }
      if (!matchedAny) return false;
    }
    var kw = normalizeText(filterEntry.keyword).toLowerCase();
    if (kw) {
      var searchText = colDef.getSearchText(row, ctx).toLowerCase();
      var tokenMatched = tokens.some(function (tok) {
        return formatOptionLabel(tok).toLowerCase().indexOf(kw) !== -1;
      });
      if (searchText.indexOf(kw) === -1 && !tokenMatched) return false;
    }
    return true;
  }

  function filterRowsExceptColumn(rows, state, tableType, excludeColKey, ctx) {
    var list = Array.isArray(rows) ? rows : [];
    var filters = (state && state.filters) || {};
    var keys = Object.keys(filters);
    if (keys.length === 0) return list.slice();

    return list.filter(function (row) {
      for (var i = 0; i < keys.length; i++) {
        var key = keys[i];
        if (key === excludeColKey) continue;
        var entry = filters[key];
        if (!isColumnFilterActive(entry)) continue;
        var colDef = getColumnDef(tableType, key);
        if (!colDef) continue;
        if (!matchesColumnFilter(row, colDef, entry, ctx)) return false;
      }
      return true;
    });
  }

  function getColumnOptions(rows, state, tableType, colKey, ctx) {
    var colDef = getColumnDef(tableType, colKey);
    if (!colDef) return [];
    var scopedRows = filterRowsExceptColumn(rows, state, tableType, colKey, ctx);
    var counts = Object.create(null);

    scopedRows.forEach(function (row) {
      var tokens = colDef.getTokens(row, ctx);
      var seenInRow = Object.create(null);
      tokens.forEach(function (tok) {
        if (seenInRow[tok]) return;
        seenInRow[tok] = true;
        counts[tok] = (counts[tok] || 0) + 1;
      });
    });

    // Preserve currently selected values even if their count in scopedRows is 0
    var currentFilter = state && state.filters && state.filters[colKey];
    if (currentFilter && Array.isArray(currentFilter.selected)) {
      currentFilter.selected.forEach(function (tok) {
        if (counts[tok] === undefined) counts[tok] = 0;
      });
    }

    var options = Object.keys(counts).map(function (tok) {
      return {
        value: tok,
        label: formatOptionLabel(tok),
        count: counts[tok]
      };
    });

    options.sort(function (a, b) {
      if (a.value === EMPTY_TOKEN && b.value !== EMPTY_TOKEN) return 1;
      if (b.value === EMPTY_TOKEN && a.value !== EMPTY_TOKEN) return -1;
      if (a.value === UNGROUPED_LABEL && b.value !== UNGROUPED_LABEL) return 1;
      if (b.value === UNGROUPED_LABEL && a.value !== UNGROUPED_LABEL) return -1;
      if (colDef.sortType === 'natural') return compareNatural(a.value, b.value);
      if (colDef.sortType === 'date') return compareDate(b.value, a.value); // newest dates first in dropdown
      return compareText(a.label, b.label);
    });

    return options;
  }

  function applyFiltersAndSort(rows, state, tableType, ctx) {
    var filtered = filterRowsExceptColumn(rows, state, tableType, null, ctx);
    var sort = state && state.sort;
    if (!sort || !sort.col || (sort.dir !== 'asc' && sort.dir !== 'desc')) {
      return filtered;
    }

    var colDef = getColumnDef(tableType, sort.col);
    if (!colDef) return filtered;

    var dirMult = sort.dir === 'desc' ? -1 : 1;
    var decorated = filtered.map(function (row, idx) {
      return {
        row: row,
        idx: idx,
        val: colDef.getSortValue(row, ctx)
      };
    });

    decorated.sort(function (a, b) {
      var aEmpty = !normalizeText(a.val);
      var bEmpty = !normalizeText(b.val);
      if (aEmpty && bEmpty) return a.idx - b.idx;
      if (aEmpty) return 1; // keep empty values at the bottom regardless of asc/desc
      if (bEmpty) return -1;

      var cmp = 0;
      if (colDef.sortType === 'natural') cmp = compareNatural(a.val, b.val);
      else if (colDef.sortType === 'date') cmp = compareDate(a.val, b.val);
      else cmp = compareText(a.val, b.val);

      if (cmp !== 0) return cmp * dirMult;
      return a.idx - b.idx;
    });

    return decorated.map(function (item) { return item.row; });
  }

  function hasActiveFilters(state) {
    if (!state || !state.filters) return false;
    return Object.keys(state.filters).some(function (k) {
      return isColumnFilterActive(state.filters[k]);
    });
  }

  function hasActiveSort(state) {
    return !!(state && state.sort && state.sort.col && (state.sort.dir === 'asc' || state.sort.dir === 'desc'));
  }

  function hasActiveFiltersOrSort(state) {
    return hasActiveFilters(state) || hasActiveSort(state);
  }

  function getActiveChips(state, tableType) {
    var chips = [];
    if (!state) return chips;
    if (state.filters) {
      Object.keys(state.filters).forEach(function (colKey) {
        var entry = state.filters[colKey];
        if (!isColumnFilterActive(entry)) return;
        var colDef = getColumnDef(tableType, colKey);
        var label = colDef ? colDef.label : colKey;
        var parts = [];
        if (Array.isArray(entry.selected)) {
          if (entry.selected.length === 0) {
            parts.push('未勾選任何項目');
          } else if (entry.selected.length <= 2) {
            parts.push(entry.selected.map(formatOptionLabel).join('、'));
          } else {
            parts.push(formatOptionLabel(entry.selected[0]) + ' 等 ' + entry.selected.length + ' 項');
          }
        }
        if (normalizeText(entry.keyword)) {
          parts.push('含「' + normalizeText(entry.keyword) + '」');
        }
        chips.push({
          type: 'filter',
          colKey: colKey,
          label: label,
          summary: parts.join(' + ')
        });
      });
    }
    if (hasActiveSort(state)) {
      var sortDef = getColumnDef(tableType, state.sort.col);
      chips.push({
        type: 'sort',
        colKey: state.sort.col,
        label: '排序',
        summary: (sortDef ? sortDef.label : state.sort.col) + (state.sort.dir === 'asc' ? ' ↑' : ' ↓')
      });
    }
    return chips;
  }

  return {
    EMPTY_TOKEN: EMPTY_TOKEN,
    EMPTY_LABEL: EMPTY_LABEL,
    UNGROUPED_LABEL: UNGROUPED_LABEL,
    TABLE_COLUMNS: TABLE_COLUMNS,
    createState: createState,
    getColumnDef: getColumnDef,
    formatOptionLabel: formatOptionLabel,
    isColumnFilterActive: isColumnFilterActive,
    getColumnOptions: getColumnOptions,
    applyFiltersAndSort: applyFiltersAndSort,
    hasActiveFilters: hasActiveFilters,
    hasActiveSort: hasActiveSort,
    hasActiveFiltersOrSort: hasActiveFiltersOrSort,
    getActiveChips: getActiveChips
  };
});
