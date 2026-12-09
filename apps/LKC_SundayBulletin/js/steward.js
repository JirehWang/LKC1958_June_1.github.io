(function() {
  'use strict';

  const MAX_SOURCE_LENGTH = 30000;
  const MAX_FILE_BYTES = 8 * 1024 * 1024;
  const WORD_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const TASKS = {
    praise: {
      label: '讚美歌曲上傳',
      scopes: [
        { value: 'profile', label: '歌曲基本資料優先整理' },
        { value: 'full', label: '歌曲基本資料與歌詞' }
      ]
    },
    reports: {
      label: '週報報告上傳',
      scopes: [
        { value: 'announcements', label: '林口教會本會消息' },
        { value: 'churchNews', label: '教界消息' },
        { value: 'prayer', label: '關懷代禱事項' },
        { value: 'mixed', label: '混合消息與代禱／尚不確定' }
      ]
    }
  };

  let selectedTask = '';
  let selectedScope = '';
  let currentResult = null;
  const elements = {};

  document.addEventListener('DOMContentLoaded', () => {
    elements.wizard = document.getElementById('taskWizard');
    elements.domain = document.getElementById('taskDomain');
    elements.detailWrap = document.getElementById('taskDetailWrap');
    elements.detailLabel = document.getElementById('taskDetailLabel');
    elements.detail = document.getElementById('taskDetail');
    elements.detailHelp = document.getElementById('taskDetailHelp');
    elements.lockTask = document.getElementById('btnLockTask');
    elements.changeTask = document.getElementById('btnChangeTask');
    elements.sourcePanel = document.getElementById('sourcePanel');
    elements.lockedSummary = document.getElementById('lockedTaskSummary');
    elements.taskHint = document.getElementById('taskHint');
    elements.date = document.getElementById('bulletinDate');
    elements.source = document.getElementById('sourceText');
    elements.file = document.getElementById('sourceFile');
    elements.fileStatus = document.getElementById('fileStatus');
    elements.status = document.getElementById('sourceStatus');
    elements.analyze = document.getElementById('btnAnalyze');
    elements.review = document.getElementById('reviewPanel');
    elements.summary = document.getElementById('reviewSummary');
    elements.notes = document.getElementById('notesBox');
    elements.transfer = document.getElementById('btnTransfer');
    elements.fallbackLink = document.getElementById('fallbackTargetLink');

    elements.date.value = getNextSunday();
    window.addEventListener('message', (event) => {
      if (event.origin !== window.location.origin) return;
      if (event.data && event.data.type === 'lkc-sunday-bulletin-steward-consumed' && event.data.version === 1) {
        // The new form consumed its session copy; remove the opener's one-use copy too.
        window.SundayBulletinStewardHandoff?.clear();
      }
    });
    elements.domain.addEventListener('change', handleDomainChange);
    elements.detail.addEventListener('change', () => {
      selectedScope = elements.detail.value;
      elements.lockTask.disabled = !selectedScope;
    });
    elements.lockTask.addEventListener('click', lockTask);
    elements.changeTask.addEventListener('click', changeTask);
    elements.analyze.addEventListener('click', analyzeSource);
    elements.transfer.addEventListener('click', transferDraft);
    document.getElementById('btnStartOver').addEventListener('click', startOver);
    elements.source.addEventListener('input', invalidateResult);
    elements.date.addEventListener('change', invalidateResult);
    elements.file.addEventListener('change', handleFileSelection);
  });

  function getNextSunday() {
    const date = new Date();
    const daysUntilSunday = date.getDay() === 0 ? 0 : 7 - date.getDay();
    date.setDate(date.getDate() + daysUntilSunday);
    return [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0')
    ].join('-');
  }

  function handleDomainChange() {
    selectedTask = elements.domain.value;
    selectedScope = '';
    elements.lockTask.disabled = true;
    elements.detail.replaceChildren();

    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = '請選擇一項';
    elements.detail.appendChild(placeholder);

    if (!TASKS[selectedTask]) {
      elements.detailWrap.hidden = true;
      return;
    }

    const task = TASKS[selectedTask];
    elements.detailLabel.textContent = '問題 2｜請選擇這次要整理的內容';
    task.scopes.forEach((scope) => {
      const option = document.createElement('option');
      option.value = scope.value;
      option.textContent = scope.label;
      elements.detail.appendChild(option);
    });
    elements.detailHelp.textContent = selectedTask === 'praise'
      ? '基本資料優先整理仍會保留來源中出現的歌詞，避免歌曲類型判斷錯誤。'
      : '選擇單一類型時只填入該類欄位；混合內容會由 AI 分類到本會消息、教界消息和代禱欄位。';
    elements.detailWrap.hidden = false;
    elements.detail.focus();
  }

  function lockTask() {
    if (!TASKS[selectedTask] || !selectedScope) return;
    const scope = TASKS[selectedTask].scopes.find((item) => item.value === selectedScope);
    if (!scope) return;

    clearPendingHandoff();
    currentResult = null;
    elements.review.hidden = true;
    elements.fallbackLink.hidden = true;
    elements.lockedSummary.textContent = '已確認任務：週報 › ' + TASKS[selectedTask].label + ' › ' + scope.label;
    elements.taskHint.textContent = selectedTask === 'praise'
      ? (selectedScope === 'profile'
        ? '請提供包含歌名、署名或演出者的來源；若來源中有歌詞，也會一併保留。'
          : '請提供歌曲資訊或歌詞；缺少的欄位會保留空白，供你在原表單確認。')
      : '請提供相關消息或代禱來源；AI 只會填入剛才選定的報告類型。';
    elements.wizard.hidden = true;
    elements.sourcePanel.hidden = false;
    showStatus('', '');
    elements.sourcePanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function changeTask() {
    clearPendingHandoff();
    selectedTask = '';
    selectedScope = '';
    currentResult = null;
    elements.domain.value = '';
    elements.detail.replaceChildren();
    elements.detailWrap.hidden = true;
    elements.lockTask.disabled = true;
    elements.source.value = '';
    elements.file.value = '';
    elements.fileStatus.textContent = '尚未選擇文件';
    elements.review.hidden = true;
    elements.sourcePanel.hidden = true;
    elements.wizard.hidden = false;
    showStatus('', '');
    elements.wizard.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function showStatus(message, type) {
    elements.status.textContent = message;
    elements.status.className = 'status' + (type ? ' ' + type : '');
  }

  function invalidateResult() {
    if (!currentResult) return;
    clearPendingHandoff();
    currentResult = null;
    elements.review.hidden = true;
    elements.fallbackLink.hidden = true;
    showStatus('來源或日期已變更，請重新整理草稿。', '');
  }

  function startOver() {
    clearPendingHandoff();
    currentResult = null;
    elements.review.hidden = true;
    elements.fallbackLink.hidden = true;
    elements.source.value = '';
    elements.file.value = '';
    elements.fileStatus.textContent = '尚未選擇文件';
    showStatus('', '');
    elements.source.focus();
  }

  async function handleFileSelection() {
    const file = elements.file.files && elements.file.files[0];
    if (!file) return;
    elements.fileStatus.textContent = '正在讀取文件…';
    showStatus('', '');
    try {
      const text = await extractFileText(file);
      const currentText = elements.source.value.trim();
      elements.source.value = currentText ? currentText + '\n\n' + text : text;
      elements.fileStatus.textContent = '已讀取 ' + file.name + '（' + text.length.toLocaleString() + ' 字）';
      invalidateResult();
      if (elements.source.value.length > MAX_SOURCE_LENGTH) {
        showStatus('合併後文字超過 30,000 字，請刪除不需要的內容。', 'error');
      }
    } catch (error) {
      elements.fileStatus.textContent = '文件讀取失敗';
      showStatus(error.message || '無法讀取這份文件', 'error');
    } finally {
      elements.file.value = '';
    }
  }

  async function extractFileText(file) {
    if (file.size > MAX_FILE_BYTES) throw new Error('文件超過 8 MB，請縮小後再加入');
    const extension = String(file.name || '').split('.').pop().toLowerCase();
    if (['txt', 'md', 'csv'].includes(extension)) {
      return (await file.text()).trim();
    }
    if (extension !== 'docx') throw new Error('目前支援 TXT、Markdown、CSV 和 DOCX 文件');
    if (!window.JSZip || typeof window.JSZip.loadAsync !== 'function') {
      throw new Error('Word 文件讀取元件尚未載入，請重新整理後再試');
    }

    const zip = await window.JSZip.loadAsync(await file.arrayBuffer());
    const documentFile = zip.file('word/document.xml');
    if (!documentFile) throw new Error('這份 Word 文件沒有可讀取的內文');
    const xmlText = await documentFile.async('string');
    const xml = new DOMParser().parseFromString(xmlText, 'application/xml');
    if (xml.getElementsByTagName('parsererror').length) throw new Error('Word 文件內容格式無法讀取');
    const paragraphs = Array.from(xml.getElementsByTagNameNS(WORD_NS, 'p'));
    const text = paragraphs.map((paragraph) => (
      Array.from(paragraph.getElementsByTagNameNS(WORD_NS, 't'))
        .map((node) => node.textContent || '')
        .join('')
    )).join('\n').trim();
    if (!text) throw new Error('這份 Word 文件沒有可讀取的文字');
    return text;
  }

  async function analyzeSource() {
    const task = selectedTask;
    const scope = selectedScope;
    const date = String(elements.date.value || '').trim();
    const sourceText = String(elements.source.value || '').trim();
    if (!TASKS[task] || !scope) {
      showStatus('請先完成任務選擇。', 'error');
      return;
    }
    if (!date) {
      showStatus('請先選擇主日日期。', 'error');
      elements.date.focus();
      return;
    }
    if (!sourceText) {
      showStatus('請先貼上訊息或加入一份文件。', 'error');
      elements.source.focus();
      return;
    }
    if (sourceText.length > MAX_SOURCE_LENGTH) {
      showStatus('來源文字超過 30,000 字，請分段整理後再送出。', 'error');
      return;
    }

    clearPendingHandoff();
    elements.fallbackLink.hidden = true;
    setBusy(true);
    showStatus('正在透過 OpenRouter 整理資料…', '');
    try {
      const response = await window.churchAPI('parseBulletinUpload', {
        task,
        scope,
        date,
        sourceText
      });
      if (!response || response.status !== 'success') {
        throw new Error((response && response.message) || 'AI 服務回傳錯誤');
      }
      currentResult = normalizeResponse(response.data, task, scope, date);
      renderResult(currentResult);
      showStatus('整理完成。請開啟原功能頁核對實際填入的內容。', 'success');
    } catch (error) {
      currentResult = null;
      elements.review.hidden = true;
      elements.fallbackLink.hidden = true;
      showStatus(error.message || '整理失敗，請稍後再試。', 'error');
    } finally {
      setBusy(false);
    }
  }

  function setBusy(busy) {
    elements.analyze.disabled = busy;
    elements.analyze.textContent = busy ? '整理中…' : '✦ 整理成草稿';
    elements.date.disabled = busy;
    elements.source.disabled = busy;
    elements.file.disabled = busy;
    elements.changeTask.disabled = busy;
  }

  function normalizeResponse(data, task, scope, date) {
    if (!data || data.task !== task || data.scope !== scope || !data.draft || typeof data.draft !== 'object') {
      throw new Error('AI 回傳的草稿格式不正確');
    }
    const notes = Array.isArray(data.notes)
      ? data.notes.filter((item) => typeof item === 'string').map((item) => item.trim()).filter(Boolean).slice(0, 10)
      : [];
    if (task === 'praise') {
      return {
        task,
        scope,
        date,
        notes,
        draft: {
          title: asText(data.draft.title),
          composer: asText(data.draft.composer),
          lyricist: asText(data.draft.lyricist),
          taiwaneseTranslator: asText(data.draft.taiwaneseTranslator),
          arrangement: asText(data.draft.arrangement),
          performer: asText(data.draft.performer),
          lyrics: asText(data.draft.lyrics)
        }
      };
    }
    const prayer = data.draft.prayer && typeof data.draft.prayer === 'object' ? data.draft.prayer : {};
    return {
      task,
      scope,
      date,
      notes,
      draft: {
        announcements: asList(data.draft.announcements, 10),
        churchNews: asList(data.draft.churchNews, 10),
        prayer: {
          homeRest: asText(prayer.homeRest),
          hospital: asText(prayer.hospital),
          other: asText(prayer.other)
        }
      }
    };
  }

  function asText(value) {
    return typeof value === 'string' ? value : '';
  }

  function asList(value, limit) {
    if (!Array.isArray(value)) return [];
    return value.filter((item) => typeof item === 'string')
      .map((item) => item.trim()).filter(Boolean).slice(0, limit);
  }

  function renderResult(result) {
    const task = TASKS[result.task];
    const scope = task.scopes.find((item) => item.value === result.scope);
    elements.review.hidden = false;
    elements.summary.textContent = '已整理：週報 › ' + task.label + ' › ' + scope.label + ' · 主日日期 ' + result.date;
    renderNotes(result.notes);
    elements.fallbackLink.hidden = true;
  }

  function renderNotes(notes) {
    const allNotes = notes.slice();
    allNotes.push('請在另開的原功能頁檢查人名、日期、內容與空白欄位；確認後再按原頁的儲存按鈕。');
    elements.notes.replaceChildren();
    elements.notes.hidden = false;
    const heading = document.createElement('strong');
    heading.textContent = '確認提醒';
    elements.notes.appendChild(heading);
    const list = document.createElement('ul');
    allNotes.forEach((message) => {
      const item = document.createElement('li');
      item.textContent = message;
      list.appendChild(item);
    });
    elements.notes.appendChild(list);
  }

  function clearPendingHandoff() {
    window.SundayBulletinStewardHandoff?.clear();
  }

  function transferDraft() {
    if (!currentResult) return;
    const target = currentResult.task;
    const targetUrl = target === 'praise'
      ? 'praise.html?from=steward'
      : 'reports.html?from=steward';
    try {
      if (!window.SundayBulletinStewardHandoff) throw new Error('草稿轉交功能尚未載入，請重新整理頁面');
      window.SundayBulletinStewardHandoff.save({
        target,
        date: currentResult.date,
        data: currentResult.draft
      });
      elements.fallbackLink.href = targetUrl;
      const targetWindow = window.open(targetUrl, '_blank');
      if (!targetWindow) {
        elements.fallbackLink.hidden = false;
        showStatus('瀏覽器未開啟新視窗，請允許彈出視窗或使用下方連結。', 'error');
        return;
      }
      elements.fallbackLink.hidden = true;
      showStatus('已另開原功能頁，請在該頁確認並自行儲存。', 'success');
    } catch (error) {
      elements.fallbackLink.href = targetUrl;
      elements.fallbackLink.hidden = false;
      showStatus(error.message || '無法開啟原功能頁', 'error');
    }
  }
})();
