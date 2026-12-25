  var localPendingActions = {}; 
  var attUserId = localStorage.getItem('att_uid') || ('User_' + Math.floor(Math.random() * 1000000));
  localStorage.setItem('att_uid', attUserId);
  
  var attSyncTimer = null;
  var attIsRendering = false; 
  var currentAttType = '';
  var currentFormalRevision = 0;
  var html5QrCode = null; 
  var lastClickTime = 0; 
  var DOUBLE_CLICK_DELAY = 350; 
  var lastActiveTime = Date.now(); 
  var isSleeping = false; 
  
  let globalGroupConfig = {};

  function updateBadgeUI(sleepMode) {
    var badge = document.getElementById('presentCountBadge');
    var pCountEl = document.getElementById('presentCount');
    var count = pCountEl ? pCountEl.innerText : '0';
    if (!badge) return;
    if (sleepMode) {
      badge.className = "badge bg-secondary text-white p-2 small shadow-sm d-flex align-items-center flex-grow-1 justify-content-center";
      badge.innerHTML = "💤 休眠中(點擊) | 已出席：<span id='presentCount' class='mx-1'>" + count + "</span> 人";
    } else {
      badge.className = "badge bg-success text-white p-2 small shadow-sm d-flex align-items-center flex-grow-1 justify-content-center";
      badge.innerHTML = "✅ 已出席：<span id='presentCount' class='mx-1'>" + count + "</span> 人";
    }
  }

  function wakeUp() {
    var wasSleeping = isSleeping;
    lastActiveTime = Date.now();
    if (wasSleeping) { isSleeping = false; updateBadgeUI(false); fetchRemoteStatus(); }
  }
  
  document.addEventListener('touchstart', wakeUp, { passive: true });
  document.addEventListener('mousemove', wakeUp, { passive: true });
  document.addEventListener('click', wakeUp, { passive: true });
  document.addEventListener('keydown', wakeUp, { passive: true });

  var today = new Date();
  var dateDisplay = document.getElementById('todayDateDisplay');
  if (dateDisplay) dateDisplay.innerText = "📅 " + today.getFullYear() + "/" + (today.getMonth()+1) + "/" + today.getDate();

  function getCurrentAttendanceDateText() {
    return today.getFullYear() + '/' + (today.getMonth() + 1) + '/' + today.getDate();
  }

  function showAttendanceLoadError(message, retryFn) {
    var listBody = document.getElementById('attendanceListBody');
    if (!listBody) {
      (globalThis.ModernDialog ? globalThis.ModernDialog.alert(message) : globalThis.alert?.(message));
      return;
    }
    listBody.innerHTML = '';
    var wrapper = document.createElement('div');
    wrapper.className = 'full-width-msg';
    var text = document.createElement('div');
    text.className = 'h6';
    text.textContent = message;
    var retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'btn btn-primary btn-sm mt-2';
    retry.textContent = '重新載入';
    retry.addEventListener('click', function() {
      retry.disabled = true;
      retry.textContent = '重新載入中...';
      retryFn();
    });
    wrapper.appendChild(text);
    wrapper.appendChild(retry);
    listBody.appendChild(wrapper);
  }

  function loadGroupConfig(targetCategory = null, targetGroup = null) {
    google.script.run.withSuccessHandler(config => {
      globalGroupConfig = config;
      renderCategorySelect(targetCategory);
      updateGroupSelect(targetGroup);
      startAutoSync();
    }).withFailureHandler(function(err) {
      console.warn('場次設定讀取失敗，等待使用者重試', err);
      showAttendanceLoadError('目前無法讀取場次，請確認網路後重試。', function() {
        loadGroupConfig(targetCategory, targetGroup);
      });
    }).getGroupConfig();
  }

  function renderCategorySelect(targetCategory) {
    const catSelect = document.getElementById('categorySelect');
    const modalCatSelect = document.getElementById('newGroupCategory');
    if (!catSelect) return;
    catSelect.innerHTML = '';
    if (modalCatSelect) modalCatSelect.innerHTML = '';
    for (let cat in globalGroupConfig) {
      let opt = document.createElement('option');
      opt.value = cat;
      opt.text = (cat === '禮拜' ? '⛪ ' : (cat === '主日學' ? '📖 ' : (cat === '禱告會' ? '🛐' : '📂 '))) + cat;
      if (cat === targetCategory) opt.selected = true;
      catSelect.add(opt);
      if (modalCatSelect) {
        let modalOpt = document.createElement('option');
        modalOpt.value = cat; modalOpt.text = opt.text;
        modalCatSelect.add(modalOpt);
      }
    }
  }

  function updateGroupSelect(targetGroup = null) {
    const catSelect = document.getElementById('categorySelect');
    const grpSelect = document.getElementById('groupSelect');
    if (!catSelect || !grpSelect) return;
    const currentCat = catSelect.value;
    grpSelect.innerHTML = '';
    if (globalGroupConfig[currentCat]) {
      globalGroupConfig[currentCat].forEach(grp => {
        let cleanGrp = grp.replace('點名紀錄', '').trim(); 
        let opt = document.createElement('option');
        opt.value = cleanGrp;
        opt.text = cleanGrp;
        if (cleanGrp === targetGroup || grp === targetGroup) opt.selected = true;
        grpSelect.add(opt);
      });
    }
    handleGroupSelect();
  }

  function handleGroupSelect() {
    const grpSelect = document.getElementById('groupSelect');
    if (grpSelect && grpSelect.value) switchType(grpSelect.value);
  }

  function switchType(type) {
    if (currentAttType === type && attIsRendering) return; 
    currentAttType = type;
    attIsRendering = true; 
    google.script.run.withFailureHandler(function(e){console.log("裝置綁定失敗",e)}).updateDeviceMode(attUserId, type);
    var listBody = document.getElementById('attendanceListBody');
    if (listBody) listBody.innerHTML = '<div class="full-width-msg"><div class="spinner-border text-primary mb-3"></div><div class="h6">讀取 [' + type + '] 名單中...</div></div>';
    var requestedType = type;
    google.script.run
      .withSuccessHandler(function(result) {
        if (requestedType !== currentAttType) return;
        var list = result.activeList || result;
        var nfMale = result.nfMale || 0;
        var nfFemale = result.nfFemale || 0;
        currentFormalRevision = Number(result.formalRevision || 0);
        renderAttendanceList(list, nfMale, nfFemale);
        setTimeout(function() { attIsRendering = false; }, 500);
      })
      .withFailureHandler(function(err){
        if (requestedType !== currentAttType) return; 
        attIsRendering = false;
        showAttendanceLoadError('目前無法讀取名單，請確認網路後重試。', function() {
          switchType(requestedType);
        });
      })
      .getSmartAttendanceList(requestedType, attUserId, getCurrentAttendanceDateText());
  }

  function openGroupAddModal() {
    const modal = document.getElementById('groupAddModal');
    if (modal) modal.style.display = 'block';
    document.getElementById('newGroupName').value = '';
    const currentCat = document.getElementById('categorySelect').value;
    const modalCatSelect = document.getElementById('newGroupCategory');
    if (currentCat && modalCatSelect) modalCatSelect.value = currentCat;
  }

  function closeGroupAddModal() {
    const modal = document.getElementById('groupAddModal');
    if (modal) modal.style.display = 'none';
  }

  function saveNewGroup() {
    let category = document.getElementById('newGroupCategoryCustom').value.trim();
    if (!category) {
      category = document.getElementById('newGroupCategory').value;
    }
    if (!category) return (globalThis.ModernDialog ? globalThis.ModernDialog.alert("請選擇或輸入類別名稱！") : globalThis.alert?.("請選擇或輸入類別名稱！"));
    const groupName = document.getElementById('newGroupName').value.trim();
    const btn = document.getElementById('saveNewGroupBtn');
    if (!groupName) return (globalThis.ModernDialog ? globalThis.ModernDialog.alert("請輸入群組名稱！") : globalThis.alert?.("請輸入群組名稱！"));
    if (btn) { btn.disabled = true; btn.innerText = "⏳ 建立中..."; }
    google.script.run
      .withFailureHandler(err => { (globalThis.ModernDialog ? globalThis.ModernDialog.alert(err.message) : globalThis.alert?.(err.message)); if (btn) { btn.disabled = false; btn.innerText = "確認新增"; } })
      .withSuccessHandler(config => {
        (globalThis.ModernDialog ? globalThis.ModernDialog.alert(`✅ 成功在 [${category}] 建立「${groupName}」！`) : globalThis.alert?.(`✅ 成功在 [${category}] 建立「${groupName}」！`));
        if (btn) { btn.disabled = false; btn.innerText = "確認新增"; }
        closeGroupAddModal();
        document.getElementById('newGroupCategoryCustom').value = '';
        globalGroupConfig = config;
        renderCategorySelect(category);
        updateGroupSelect(groupName);
      })
      .createAttendanceGroup(category, groupName);
  }

  function renderAttendanceList(data, nfMale, nfFemale) {
    if (nfMale === undefined) nfMale = 0;
    if (nfFemale === undefined) nfFemale = 0;
    var container = document.getElementById('attendanceListBody');
    if (!container) return;
    container.innerHTML = ''; 
    if (!data || data.length === 0) {
      container.innerHTML = '<div class="full-width-msg p-5 h6">⚠️ 查無名單</div>';
      var pCount = document.getElementById('presentCount');
      if (pCount) pCount.innerText = '0';
      return;
    }
    var submittedCount = data.filter(function(m) { return m.isSubmitted; }).length;
    var presentCountEl = document.getElementById('presentCount');
    if (presentCountEl) presentCountEl.innerText = submittedCount + Number(nfMale) + Number(nfFemale);
    var maleEl = document.getElementById('newFriendsMale');
    var femaleEl = document.getElementById('newFriendsFemale');
    if (maleEl) maleEl.value = nfMale;
    if (femaleEl) femaleEl.value = nfFemale;
    var now = Date.now();
    data.forEach(function(m) {
      var label = document.createElement('label');
      label.className = "att-item shadow-sm";
      var lockedId = m.operatorId || m.userId || m.operator || m.uid;
      var isChecked = m.isChecked;
      var isLocked = (m.isChecked && lockedId && lockedId !== attUserId);
      var isSubmitted = m.isSubmitted;
      var memberKey = m.id || m.name;
      if (localPendingActions[memberKey] && (now - localPendingActions[memberKey].time < 5000)) {
        isChecked = localPendingActions[memberKey].state;
        isLocked = false;
      }
      var checkState = isChecked ? "checked" : "";
      var isDisabled = (isSubmitted || isLocked) ? "disabled" : "";
      var statusColor = m.gender === '男' ? '#007bff' : (m.gender === '女' ? '#e64980' : '#6c757d');
      var lockIcon = ""; 
      if (isSubmitted) {
        label.classList.add('submitted');
        statusColor = '#198754';
        label.onclick = (function(memUid, memName) {
          return function(e) {
            e.preventDefault();
            var n = new Date().getTime();
            if (n - lastClickTime < DOUBLE_CLICK_DELAY) { confirmRevoke(memUid, memName); lastClickTime = 0; } else { lastClickTime = n; }
          };
        })(m.id, m.name);
      } else if (isLocked) {
        label.classList.add('locked');
        label.style.opacity = "0.5";
        label.style.pointerEvents = "none";
        lockIcon = ' <span style="font-size:12px;">🔒</span>'; 
      } else if (isChecked) {
        label.classList.add('selected');
        statusColor = '#e9ecef';
      } 
      if (!isSubmitted && !isLocked) {
        label.onclick = function(e) {
          e.preventDefault();
          var cb = this.querySelector('input');
          if (cb) { cb.checked = !cb.checked; toggleCardStyle(cb); }
        };
      }
      var uidString = m.id ? m.id : '';
      var genderString = m.gender ? m.gender : '未知';
      label.innerHTML = 
        '<input type="checkbox" value="' + m.name + '" data-uid="' + uidString + '" ' + checkState + ' ' + isDisabled + '>' +
        '<div class="att-name">' + m.name + lockIcon + '</div>' +
        '<div class="att-info"><b class="gender-text" style="color: ' + statusColor + ';">' + genderString + '</b></div>';
      container.appendChild(label);
    });
  }

  function toggleCardStyle(checkbox) {
    var isChecked = checkbox.checked;
    var uid = checkbox.dataset.uid || checkbox.value;  // 優先用 UID
    if (isChecked) checkbox.parentElement.classList.add('selected');
    else checkbox.parentElement.classList.remove('selected');
    localPendingActions[uid] = { time: Date.now(), state: isChecked };
    google.script.run.withFailureHandler(function(err) {
        checkbox.checked = !isChecked;
        checkbox.parentElement.classList.toggle('selected');
        delete localPendingActions[uid];
    }).syncClickToServer(uid, isChecked, currentAttType, attUserId);
  }

  function openAttendanceAddModal() {
    var modal = document.getElementById('attendanceAddModal');
    if (modal) modal.style.display = 'block';
    document.getElementById('editName_Att').value = "";
    document.getElementById('editGender_Att').value = "男";
    document.getElementById('editNote_Att').value = "";
    document.getElementById('editIsExcluded_Att').checked = false;
  }
  
  function closeAttendanceAddModal() { 
    var modal = document.getElementById('attendanceAddModal');
    if (modal) modal.style.display = 'none'; 
  }

  function saveNewMemberFromAttendance() {
    var btn = document.getElementById('saveNewMemberBtn_Att');
    var newData = {
      name: document.getElementById('editName_Att').value.trim(),
      gender: document.getElementById('editGender_Att').value,
      note: document.getElementById('editNote_Att').value.trim(),
      isExcluded: document.getElementById('editIsExcluded_Att').checked
    };
    if (!newData.name) return (globalThis.ModernDialog ? globalThis.ModernDialog.alert("請輸入姓名！") : globalThis.alert?.("請輸入姓名！"));
    if (btn) { btn.disabled = true; btn.innerText = "儲存中..."; }
    google.script.run.withSuccessHandler(function(msg) {
          if (btn) { btn.disabled = false; btn.innerText = "確認儲存"; }
          if (msg.includes("成功")) { closeAttendanceAddModal(); setTimeout(function(){ silentRefreshList(); }, 600); } 
          else { (globalThis.ModernDialog ? globalThis.ModernDialog.alert(msg) : globalThis.alert?.(msg)); }
      }).addMember(newData); 
  }

  function silentRefreshList() {
    if (attIsRendering) return;
    attIsRendering = true;
    google.script.run.withSuccessHandler(function(result) {
        var list = Array.isArray(result) ? result : (result.activeList || []);
        var nfMale = result.nfMale || 0;
        var nfFemale = result.nfFemale || 0;
        currentFormalRevision = Number(result.formalRevision || 0);
        renderAttendanceList(list, nfMale, nfFemale);
        attIsRendering = false;
    }).getSmartAttendanceList(currentAttType, attUserId, getCurrentAttendanceDateText());
  }

  function confirmRevoke(uid, displayName) {
    if (navigator.vibrate) navigator.vibrate(50);
    if (confirm("確定要撤銷 [" + (displayName || uid) + "] 的送出紀錄嗎？")) { executeRevoke(uid, displayName); }
  }

function executeRevoke(uid, displayName) {
    var btn = document.getElementById('submitBtn');
    var originalText = "確認送出";
    if (btn) { btn.disabled = true; btn.innerHTML = '正在撤銷...'; }
    google.script.run.withSuccessHandler(function(msg) {
        if (msg === "STALE_REVISION") {
            (globalThis.ModernDialog ? globalThis.ModernDialog.alert('已被其他裝置更新，畫面將重新整理') : globalThis.alert?.('已被其他裝置更新，畫面將重新整理'));
        } else if (msg === "OK") {
            var container = document.getElementById('attendanceListBody');
            var checkbox = container.querySelector('input[data-uid="' + uid + '"]');
            if (checkbox) {
                var card = checkbox.parentElement;
                card.className = "att-item shadow-sm";
                card.style.opacity = "1";
                card.style.pointerEvents = "auto";
                checkbox.checked = false;
                checkbox.disabled = false;
                var nameDiv = card.querySelector('.att-name');
                if (nameDiv) nameDiv.innerHTML = displayName || uid;
                card.onclick = function(e) {
                    e.preventDefault();
                    var cb = this.querySelector('input');
                    cb.checked = !cb.checked;
                    toggleCardStyle(cb);
                };
            }
            localPendingActions[uid] = { time: Date.now(), state: false };
            (globalThis.ModernDialog ? globalThis.ModernDialog.alert("✅ 撤銷成功！") : globalThis.alert?.("✅ 撤銷成功！"));
            var submittedCards = container.querySelectorAll('.att-item.submitted').length;
            var maleEl = document.getElementById('newFriendsMale');
            var femaleEl = document.getElementById('newFriendsFemale');
            var nfMale = maleEl ? parseInt(maleEl.value) || 0 : 0;
            var nfFemale = femaleEl ? parseInt(femaleEl.value) || 0 : 0;
            var presentEl = document.getElementById('presentCount');
            if (presentEl) presentEl.innerText = submittedCards + nfMale + nfFemale;
        } else {
            (globalThis.ModernDialog ? globalThis.ModernDialog.alert(msg) : globalThis.alert?.(msg));
        }
        if (btn) { btn.disabled = false; btn.innerHTML = originalText; }
    }).revokeAttendance(uid, currentAttType, attUserId, getCurrentAttendanceDateText(), currentFormalRevision);
}

  function fetchRemoteStatus() {
    var searchInput = document.getElementById('attSearchInput');
    if (attIsRendering || (searchInput && searchInput.value)) return;
    google.script.run.withSuccessHandler(function(data) {
        if (!data || attIsRendering) return;
        var activeList = Array.isArray(data) ? data : (data.activeList || []);
        var nfMale = Array.isArray(data) ? 0 : (data.nfMale || 0);
        var nfFemale = Array.isArray(data) ? 0 : (data.nfFemale || 0);
        var now = Date.now();
        var container = document.getElementById('attendanceListBody');
        if (!container) return;
        activeList.forEach(function(m) {
           var checkbox = container.querySelector('input[data-uid="' + m.id + '"]');
           if (!checkbox) return;
           var card = checkbox.parentElement;
           var memKey = m.id || m.name;
           if (localPendingActions[memKey] && (now - localPendingActions[memKey].time < 5000)) return;
           var lockedId = m.operatorId || m.userId || m.operator || m.uid;
           if (m.isSubmitted) {
             if (!card.classList.contains('submitted')) {
                card.className = "att-item shadow-sm submitted";
                checkbox.checked = true; checkbox.disabled = true;
                card.style.opacity = "1"; card.style.pointerEvents = "auto";
                var nameDiv = card.querySelector('.att-name');
                if (nameDiv) nameDiv.innerHTML = m.name;
                card.onclick = (function(memUid, memName) {
                  return function(e) { e.preventDefault();
                    var n = new Date().getTime();
                    if (n - lastClickTime < DOUBLE_CLICK_DELAY) { confirmRevoke(memUid, memName); lastClickTime = 0; } else { lastClickTime = n; }
                  };
                })(m.id, m.name);
             }
           } else if (m.isChecked) {
             checkbox.checked = true;
             if (lockedId && lockedId !== attUserId) {
               card.className = "att-item shadow-sm locked"; 
               checkbox.disabled = true; card.onclick = null;
               card.style.opacity = "0.5"; card.style.pointerEvents = "none";
               var nameDiv = card.querySelector('.att-name');
               if (nameDiv && nameDiv.innerHTML.indexOf('🔒') === -1) nameDiv.innerHTML += ' <span style="font-size:12px;">🔒</span>';
             } else {
               card.className = "att-item shadow-sm selected"; 
               checkbox.disabled = false;
               card.style.opacity = "1"; card.style.pointerEvents = "auto";
               var nameDiv = card.querySelector('.att-name');
               if (nameDiv) nameDiv.innerHTML = m.name;
               card.onclick = function(e) { e.preventDefault(); var cb=this.querySelector('input'); cb.checked=!cb.checked; toggleCardStyle(cb); };
             }
           } else {
             card.className = "att-item shadow-sm"; 
             checkbox.checked = false; checkbox.disabled = false;
             card.style.opacity = "1"; card.style.pointerEvents = "auto";
             var nameDiv = card.querySelector('.att-name');
             if (nameDiv) nameDiv.innerHTML = m.name;
             card.onclick = function(e) { e.preventDefault(); var cb = this.querySelector('input'); cb.checked = !cb.checked; toggleCardStyle(cb); };
           }
        });
        var submittedCards = container.querySelectorAll('.att-item.submitted').length;
        var presentEl = document.getElementById('presentCount');
        if (presentEl) presentEl.innerText = submittedCards + Number(nfMale) + Number(nfFemale);
    }).getQuickSyncData(currentAttType, attUserId);
  }
  
  function handleAutoSyncVisibilityChange() {
    if (typeof document !== 'undefined' && !document.hidden && attSyncTimer && !isSleeping) {
      fetchRemoteStatus();
    }
  }

  function startAutoSync() { 
    stopAutoSync(); 
    attSyncTimer = setInterval(function() {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (Date.now() - lastActiveTime > 20000) {
        if (!isSleeping) { isSleeping = true; updateBadgeUI(true); }
        return; 
      }
      fetchRemoteStatus();
    }, 10000);
    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', handleAutoSyncVisibilityChange);
    }
  }
  
  function stopAutoSync() {
    if (attSyncTimer) clearInterval(attSyncTimer);
    attSyncTimer = null;
    if (typeof document !== 'undefined' && document.removeEventListener) {
      document.removeEventListener('visibilitychange', handleAutoSyncVisibilityChange);
    }
  }

  function submitAttendance() {
    var checked = document.querySelectorAll('.att-item.selected input:checked:not([disabled])');
    var memberCount = checked.length;
    var maleEl = document.getElementById('newFriendsMale');
    var femaleEl = document.getElementById('newFriendsFemale');
    var maleCount = maleEl ? parseInt(maleEl.value) || 0 : 0;
    var femaleCount = femaleEl ? parseInt(femaleEl.value) || 0 : 0;
    var totalNf = maleCount + femaleCount;
    var grandTotal = memberCount + totalNf;
    if (grandTotal === 0) {
        if (!confirm("⚠️ 目前沒有勾選任何名單，新朋友也是 0 人。\n確定要執行送出嗎？(這將會把新朋友數量歸零)")) return;
    } else {
        var confirmMsg = "📊 本次點名總計：" + grandTotal + " 人\n" +
                         "------------------------\n" +
                         "✅ 正式會友：" + memberCount + " 人\n" +
                         "✨ 新朋友：" + totalNf + " 人 (男:" + maleCount + " / 女:" + femaleCount + ")\n" +
                         "------------------------\n" +
                         "確定要正式送出紀錄嗎？";
        if (!confirm(confirmMsg)) return;
    }
    // 送出 UID 列表（後端會用主日 cache 反查姓名/性別，前端不再傳遞 (男)/(女) 後綴）
    var presentList = Array.from(checked).map(function(cb) {
       return cb.dataset.uid || cb.value;
    });
    var btn = document.getElementById('submitBtn');
    var originalText = "確認送出";
    if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spinner-border spinner-border-sm"></span> 處理中...'; }
    attIsRendering = true; 
    var dateDisplay = document.getElementById('todayDateDisplay');
    var dateText = getCurrentAttendanceDateText();
    google.script.run.withSuccessHandler(function(msg) {
        (globalThis.ModernDialog ? globalThis.ModernDialog.alert(msg === 'STALE_REVISION' ? '已被其他裝置更新，畫面將重新整理' : msg) : globalThis.alert?.(msg === 'STALE_REVISION' ? '已被其他裝置更新，畫面將重新整理' : msg));
        if (btn) { btn.disabled = false; btn.innerHTML = originalText; }
        attIsRendering = false; 
        switchType(currentAttType); 
      }).withFailureHandler(function(err) {
        (globalThis.ModernDialog ? globalThis.ModernDialog.alert("送出失敗：" + err.message) : globalThis.alert?.("送出失敗：" + err.message));
        if (btn) { btn.disabled = false; btn.innerHTML = originalText; }
        attIsRendering = false;
      }).saveAttendance(dateText, presentList, currentAttType, maleCount, femaleCount, currentFormalRevision);
  }

  function filterAttList() {
    var searchInput = document.getElementById('attSearchInput');
    if (!searchInput) return;
    var kw = searchInput.value.trim().toLowerCase();
    document.querySelectorAll('label.att-item').forEach(function(item) {
      var nameEl = item.querySelector('.att-name');
      if (nameEl) {
          var name = nameEl.innerText.trim().toLowerCase();
          item.style.display = (kw === "" || name.includes(kw)) ? 'flex' : 'none';
      }
    });
  }

  var scannerHtml5QrCode = null;
  var scannerCameraList = [];
  var scannerCurrentCamIndex = 0;
  var scannerIsProcessing = false;
  var scannerLastScanned = '';
  var scannerLastScannedTime = 0;
  var scannerSoundEnabled = true;

  function toggleScanner() {
    openScannerModal();
  }

  function openScannerModal() {
    if (!attUserId) attUserId = localStorage.getItem('att_uid');
    localStorage.setItem('attendance_scope', currentAttType || '');
    var modal = document.getElementById('qrScannerModal');
    if (modal) {
      modal.style.display = 'flex';
      if (window.syncModalScrollLock) window.syncModalScrollLock();
      else document.body.classList.add('modal-open');
    }
    startModalScanner();
    startAutoSync();
  }

  function closeScannerModal() {
    stopModalScanner();
    var modal = document.getElementById('qrScannerModal');
    if (modal) {
      modal.style.display = 'none';
      if (window.syncModalScrollLock) window.syncModalScrollLock();
      else document.body.classList.remove('modal-open');
    }
  }

  function toggleScannerSound() {
    scannerSoundEnabled = !scannerSoundEnabled;
    var btn = document.getElementById('scannerSoundBtn');
    if (btn) btn.innerText = scannerSoundEnabled ? '🔔' : '🔕';
  }

  function switchScannerCamera() {
    if (scannerCameraList.length < 2) return;
    if (scannerHtml5QrCode && scannerHtml5QrCode.isScanning) {
      scannerHtml5QrCode.stop().then(function() {
        scannerCurrentCamIndex = (scannerCurrentCamIndex + 1) % scannerCameraList.length;
        startScannerWithCurrentCamera();
      }).catch(function(err) {
        console.warn('Switch camera stop failed', err);
      });
    } else {
      scannerCurrentCamIndex = (scannerCurrentCamIndex + 1) % scannerCameraList.length;
      startScannerWithCurrentCamera();
    }
  }

  function playScanBeep() {
    if (!scannerSoundEnabled) return;
    try {
      var ctx = new (window.AudioContext || window.webkitAudioContext)();
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.15);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.15);
    } catch (e) {}
  }

  function extractUidFromScannedText(text) {
    if (!text) return '';
    text = String(text).trim();
    if (text.includes('http://') || text.includes('https://')) {
      try {
        var url = new URL(text);
        if (url.searchParams.has('uid')) return url.searchParams.get('uid').trim().toUpperCase();
        if (url.searchParams.has('id')) return url.searchParams.get('id').trim().toUpperCase();
        if (url.hash && url.hash.length > 1) return url.hash.substring(1).trim().toUpperCase();
      } catch (e) {}
    }
    var lkMatch = text.match(/\b(LK\d+)\b/i);
    if (lkMatch) return lkMatch[1].toUpperCase();
    return text.toUpperCase();
  }

  function startModalScanner() {
    var tip = document.getElementById('scannerStatusTip');
    if (tip) {
      tip.innerText = '正在啟動相機...';
      tip.style.background = '#f1f5f9';
      tip.style.color = '#475569';
    }
    if (typeof Html5Qrcode === 'undefined') {
      if (tip) {
        tip.innerText = '❌ 相機模組尚未載入，請稍候重試';
        tip.style.background = '#fee2e2';
        tip.style.color = '#dc2626';
      }
      return;
    }
    if (!scannerHtml5QrCode) {
      scannerHtml5QrCode = new Html5Qrcode('modal-qr-reader');
    }
    Html5Qrcode.getCameras().then(function(devices) {
      if (devices && devices.length > 0) {
        scannerCameraList = devices;
        scannerCurrentCamIndex = devices.length > 1 ? devices.length - 1 : 0;
        var switchBtn = document.getElementById('scannerSwitchCamBtn');
        if (switchBtn) switchBtn.style.display = devices.length > 1 ? 'inline-block' : 'none';
        startScannerWithCurrentCamera();
      } else {
        if (tip) {
          tip.innerText = '❌ 找不到相機設備！';
          tip.style.background = '#fee2e2';
          tip.style.color = '#dc2626';
        }
      }
    }).catch(function(err) {
      if (tip) {
        tip.innerText = '❌ 無法取得相機權限：' + (err.message || err);
        tip.style.background = '#fee2e2';
        tip.style.color = '#dc2626';
      }
    });
  }

  function startScannerWithCurrentCamera() {
    if (!scannerCameraList[scannerCurrentCamIndex]) return;
    var cameraId = scannerCameraList[scannerCurrentCamIndex].id;
    var tip = document.getElementById('scannerStatusTip');
    if (tip) {
      tip.innerText = '請將會友 QR Code 對準鏡頭';
      tip.style.background = '#f1f5f9';
      tip.style.color = '#475569';
    }
    var config = {
      fps: 15,
      qrbox: function(w, h) { var s = Math.min(w, h) * 0.75; return { width: s, height: s }; }
    };
    scannerHtml5QrCode.start(cameraId, config, function(decodedText) {
      onModalQrScanned(decodedText.trim());
    }).catch(function(err) {
      console.warn('Fallback scanner config', err);
      scannerHtml5QrCode.start(cameraId, { fps: 10, qrbox: 250 }, function(decodedText) {
        onModalQrScanned(decodedText.trim());
      }).catch(function(err2) {
        if (tip) {
          tip.innerText = '❌ 相機啟動失敗：' + (err2.message || err2);
          tip.style.background = '#fee2e2';
          tip.style.color = '#dc2626';
        }
      });
    });
  }

  function stopModalScanner() {
    if (scannerHtml5QrCode && scannerHtml5QrCode.isScanning) {
      scannerHtml5QrCode.stop().then(function() {
        try { scannerHtml5QrCode.clear(); } catch (e) {}
      }).catch(function(err) { console.warn('stop scanner error', err); });
    }
  }

  function onModalQrScanned(scannedText) {
    var now = Date.now();
    if (scannedText === scannerLastScanned && (now - scannerLastScannedTime) < 3000) return;
    if (scannerIsProcessing) return;
    scannerIsProcessing = true;
    scannerLastScanned = scannedText;
    scannerLastScannedTime = now;

    var flash = document.getElementById('scannerFlash');
    if (flash) {
      flash.style.display = 'block';
      setTimeout(function() { flash.style.display = 'none'; }, 300);
    }
    playScanBeep();
    if (navigator.vibrate) navigator.vibrate(100);

    var tip = document.getElementById('scannerStatusTip');
    var rawUid = extractUidFromScannedText(scannedText);
    wakeUp();

    var found = false;
    var foundName = '';
    try {
      var checkboxes = document.querySelectorAll('#attendanceListBody input[type="checkbox"]');
      for (var i = 0; i < checkboxes.length; i++) {
        var cb = checkboxes[i];
        var cbUid = (cb.dataset.uid || '').toUpperCase();
        var cbVal = (cb.value || '').toUpperCase();
        if ((cbUid === rawUid || cbVal === rawUid || cbUid === scannedText.toUpperCase() || cbVal === scannedText.toUpperCase()) && !cb.disabled) {
          foundName = cb.value;
          if (!cb.checked) {
            cb.checked = true;
            var card = cb.parentElement;
            if (card) {
              card.classList.add('selected');
            }
            if (typeof toggleCardStyle === 'function') {
              toggleCardStyle(cb);
            }
            if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
          found = true;
          break;
        }
      }

      if (found) {
        if (tip) {
          tip.innerHTML = '✅ <b>' + (foundName || rawUid) + '</b> 報到成功！';
          tip.style.background = '#dcfce7';
          tip.style.color = '#166534';
        }
      } else {
        if (tip) {
          tip.innerHTML = '⚠️ 找不到符合名單：<b>' + (rawUid || scannedText) + '</b>';
          tip.style.background = '#fef3c7';
          tip.style.color = '#92400e';
        }
      }
    } catch (err) {
      console.error('QR 掃描處理錯誤', err);
      if (tip) {
        tip.innerHTML = '❌ 掃描處理發生錯誤，請重試';
        tip.style.background = '#fee2e2';
        tip.style.color = '#dc2626';
      }
    } finally {
      setTimeout(function() {
        scannerIsProcessing = false;
        if (tip && (tip.innerText.includes('報到成功') || tip.innerText.includes('請重試') || tip.innerText.includes('找不到符合名單'))) {
          tip.innerText = '請將下一位會友 QR Code 對準鏡頭';
          tip.style.background = '#f1f5f9';
          tip.style.color = '#475569';
        }
      }, 1500);
    }
  }

  function startScanning() { openScannerModal(); }
  function stopScanning() { closeScannerModal(); }
  function handleQrCodeResult(scannedText) { onModalQrScanned(scannedText); }

  function downloadVenueJumpCard(cat, grp) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = 400; canvas.height = 640;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 400, 640);
    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 10;
    ctx.strokeRect(15, 15, 370, 610);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#2c3e50';
    ctx.font = 'bold 30px "Microsoft JhengHei"';
    ctx.fillText('林口長老教會', 200, 80);
    ctx.font = 'bold 36px "Microsoft JhengHei"';
    ctx.fillText(grp + ' 點名處', 200, 130);
  
    // ✅ 加上時間戳記，強制瀏覽器視為全新請求
    const timestamp = Date.now();
    const finalUrl = "https://jirehwang.github.io/LKC1958_June_1.github.io/apps/LKC_ChildrenAttendance/?cat=" + encodeURIComponent(cat) + "&grp=" + encodeURIComponent(grp) + "&v=" + timestamp;
    
    const qr = new QRious({ value: finalUrl, size: 300, level: 'H' });
    ctx.drawImage(qr.canvas, 50, 180, 300, 300);
    ctx.fillStyle = '#7f8c8d';
    ctx.font = '18px "Microsoft JhengHei"';
    ctx.fillText('使用手機相機掃描', 200, 520);
    ctx.fillText('即可直接開啟此場次名單', 200, 550);
    ctx.fillStyle = '#2c3e50';
    ctx.font = 'bold 20px "Consolas"';
    ctx.fillText('AUTO JUMP SYSTEM', 200, 590);
    const link = document.createElement('a');
    link.download = "場次自動跳轉卡_" + grp + ".png";
    link.href = canvas.toDataURL('image/png');
    link.click();
  }

  function triggerVenueDownload() {
    const cat = document.getElementById('categorySelect').value;
    const grp = document.getElementById('groupSelect').value;
    if (!cat || !grp || grp === "載入中...") { (globalThis.ModernDialog ? globalThis.ModernDialog.alert("⚠️ 請先選擇點名類別與群組！") : globalThis.alert?.("⚠️ 請先選擇點名類別與群組！")); return; }
    downloadVenueJumpCard(cat, grp);
  }

  // 頁面載入時初始化分支判斷
  const params = new URLSearchParams(window.location.search);
  const initCat = params.get('cat');
  const initGrp = params.get('grp');

  if (initCat && initGrp) {
    // 啟動鎖定點名模式
    currentAttType = initGrp;
    attIsRendering = true;

    // 1. 顯示鎖定 Banner，隱藏選單列、管理按鈕與回主選單按鈕
    const lockBanner = document.getElementById('lockModeBanner');
    if (lockBanner) lockBanner.style.display = 'block';
    const lockText = document.getElementById('lockModeText');
    if (lockText) lockText.innerText = `${initCat} - ${initGrp}`;

    const groupSelectRow = document.getElementById('groupSelectRow');
    if (groupSelectRow) groupSelectRow.style.display = 'none';

    const btnGroupAdd = document.getElementById('btnGroupAdd');
    if (btnGroupAdd) btnGroupAdd.style.display = 'none';

    // 隱藏下載場次 QR 按鈕
    const btnDownloadVenue = document.querySelector('button[onclick="triggerVenueDownload()"]');
    if (btnDownloadVenue) btnDownloadVenue.style.display = 'none';

    // 隱藏 index.html 中的「← 回主選單」按鈕
    const backBtn = document.querySelector('#content-area > button[onclick="showHome()"]');
    if (backBtn) backBtn.style.display = 'none';

    // 2. 顯示讀取中，立即抓取名單與裝置綁定 (只有 1 個 API 請求)
    google.script.run.withFailureHandler(e => console.log("裝置綁定失敗", e)).updateDeviceMode(attUserId, initGrp);
    
    var listBody = document.getElementById('attendanceListBody');
    if (listBody) {
      listBody.innerHTML = '<div class="full-width-msg"><div class="spinner-border text-primary mb-3"></div><div class="h6">讀取 [' + initGrp + '] 名單中...</div></div>';
    }
    
    google.script.run
      .withSuccessHandler(result => {
        var list = result.activeList || result;
        var nfMale = result.nfMale || 0;
        var nfFemale = result.nfFemale || 0;
        currentFormalRevision = Number(result.formalRevision || 0);
        renderAttendanceList(list, nfMale, nfFemale);
        setTimeout(() => { attIsRendering = false; }, 500);
      })
      .withFailureHandler(err => {
        attIsRendering = false;
        showAttendanceLoadError('目前無法讀取名單，請確認網路後重試。', function() {
          window.location.reload();
        });
      })
      .getSmartAttendanceList(initGrp, attUserId, getCurrentAttendanceDateText());
      
    startAutoSync();
  } else {
    // 正常模式：載入選單與設定
    loadGroupConfig();
  }
