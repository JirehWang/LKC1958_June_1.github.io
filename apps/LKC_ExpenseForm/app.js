(() => {
  const byId = id => document.getElementById(id);
  const form = byId('form');
  const value = id => byId(id).value.trim();
  function pdfName(noReceipt, purpose) {
    const title = noReceipt ? '收據報支單' : '單據報支憑證';
    const safe = Array.from(purpose.replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 60).join('').replace(/[.\s]+$/g, '');
    return `${title}${safe ? '－' + safe : ''}.pdf`;
  }
  let pdfFile = null, revision = 0;
  let receipts = [], previewUrl = '', previewSeq = 0, firstFileRef = null;
  const placement = { scale: 1, x: 0, y: 0 };
  let dragState = null;
  function clamp(v, min, max) { return Math.min(max, Math.max(min, v)); }
  function applyPlacement() {
    const scaleInput = byId('receipt-scale');
    const scaleLabel = byId('receipt-scale-label');
    if (scaleInput) scaleInput.value = String(placement.scale);
    if (scaleLabel) scaleLabel.textContent = `${Math.round(placement.scale * 100)}%`;
    const stage = byId('paste-stage');
    if (!stage) return;
    const rect = typeof stage.getBoundingClientRect === 'function' ? stage.getBoundingClientRect() : { width: 0, height: 0 };
    const tx = rect.width ? placement.x * rect.width : 0;
    const ty = rect.height ? placement.y * rect.height : 0;
    const transform = `translate(calc(-50% + ${tx}px), calc(-50% + ${ty}px)) scale(${placement.scale})`;
    const img = byId('receipt-preview');
    const pdfCanvas = byId('receipt-pdf-preview');
    if (img && img.style) img.style.transform = transform;
    if (pdfCanvas && pdfCanvas.style) pdfCanvas.style.transform = transform;
  }
  function resetPlacement(shouldInvalidate) {
    placement.scale = 1;
    placement.x = 0;
    placement.y = 0;
    applyPlacement();
    if (shouldInvalidate) invalidatePdf();
  }
  function setScale(nextScale) {
    const rounded = Math.round(clamp(Number(nextScale) || 1, 0.5, 3) * 100) / 100;
    if (rounded === placement.scale) return;
    placement.scale = rounded;
    invalidatePdf();
    applyPlacement();
  }
  function clearPdfPreview() {
    const pdfCanvas = byId('receipt-pdf-preview');
    if (!pdfCanvas) return;
    pdfCanvas.hidden = true;
    pdfCanvas.width = 0;
    pdfCanvas.height = 0;
  }
  function renderReceipts() {
    const seq = ++previewSeq;
    const currentFirst = receipts.length ? receipts[0] : null;
    if (currentFirst !== firstFileRef) {
      firstFileRef = currentFirst;
      resetPlacement(false);
    }
    const list=byId('receipt-list'); list.replaceChildren();
    receipts.forEach((file,index)=>{
      const row=document.createElement('li'), name=document.createElement('span'), remove=document.createElement('button');
      name.textContent=file.name; remove.type='button'; remove.textContent='移除'; remove.setAttribute('aria-label',`移除 ${file.name}`);
      remove.addEventListener('click',()=>{receipts.splice(index,1); invalidatePdf(); renderReceipts();});
      row.append(name,remove); list.append(row);
    });
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl=''; const preview=byId('receipt-preview');
    const stage=byId('paste-stage');
    const adjust=byId('receipt-adjust');
    clearPdfPreview();
    const extraCount = Math.max(0, receipts.length - 1);
    const extraText = extraCount ? `；另有 ${extraCount} 個附件將於產生 PDF 後附於後頁` : '';
    const firstKind = receipts.length ? window.ExpenseReceipts.kind(receipts[0]) : '';
    if (adjust) adjust.hidden = !firstKind;
    if (stage) stage.hidden = !firstKind;
    if (firstKind === 'image') {
      previewUrl=URL.createObjectURL(receipts[0]); preview.src=previewUrl; preview.hidden=false;
      byId('paste-label').textContent=`第一張電子發票／收據預覽${extraText}`;
      applyPlacement();
    } else {
      preview.removeAttribute('src'); preview.hidden=true;
      if (firstKind === 'pdf') {
        const pdfCanvas = byId('receipt-pdf-preview');
        byId('paste-label').textContent = 'PDF 電子發票／收據將放入此處並附於後頁';
        if (pdfCanvas && typeof window.ExpenseReceipts.renderFirstPagePreview === 'function') {
          byId('paste-label').textContent = '正在載入 PDF 預覽…';
          window.ExpenseReceipts.renderFirstPagePreview(receipts[0], pdfCanvas).then(info => {
            if (seq !== previewSeq) return;
            pdfCanvas.hidden = false;
            const total = info && info.pageCount ? info.pageCount : 1;
            const pageLabel = total > 1 ? `第 1 / ${total} 頁，產生 PDF 後將附全部原頁` : '產生 PDF 後將附原頁';
            byId('paste-label').textContent = `PDF 電子發票／收據預覽（${pageLabel}${extraText}）`;
            applyPlacement();
          }).catch(() => {
            if (seq !== previewSeq) return;
            clearPdfPreview();
            if (stage) stage.hidden = true;
            if (adjust) adjust.hidden = true;
            byId('paste-label').textContent = 'PDF 已加入，暫時無法於此預覽（產生 PDF 後仍會嘗試合併）';
          });
        } else {
          if (stage) stage.hidden = true;
          if (adjust) adjust.hidden = true;
        }
      } else {
        byId('paste-label').textContent='憑證黏貼處';
      }
    }
    byId('paste').classList.toggle('has-receipt',receipts.length>0);
    byId('receipt-status').textContent=receipts.length ? `已選取 ${receipts.length} 個檔案；產生 PDF 後請檢查每頁。` : '';
  }
  byId('receipt-preview').addEventListener('error', () => {
    if (!previewUrl) return;
    const preview=byId('receipt-preview');
    preview.hidden=true;
    const stage=byId('paste-stage'); if (stage) stage.hidden=true;
    const adjust=byId('receipt-adjust'); if (adjust) adjust.hidden=true;
    byId('paste-label').textContent='無法預覽此圖片，請改用 JPG 或 PNG';
    if (receipts.length) byId('receipt-status').textContent=`無法預覽「${receipts[0].name}」，請確認是否為 JPG 或 PNG。`;
  });
  const scaleInput = byId('receipt-scale');
  if (scaleInput) {
    scaleInput.addEventListener('input', event => { if (event.stopPropagation) event.stopPropagation(); setScale(scaleInput.value); });
    scaleInput.addEventListener('change', event => { if (event.stopPropagation) event.stopPropagation(); setScale(scaleInput.value); });
  }
  const zoomInBtn = byId('receipt-zoom-in');
  if (zoomInBtn) zoomInBtn.addEventListener('click', () => setScale(placement.scale + 0.1));
  const zoomOutBtn = byId('receipt-zoom-out');
  if (zoomOutBtn) zoomOutBtn.addEventListener('click', () => setScale(placement.scale - 0.1));
  const resetBtn = byId('receipt-reset');
  if (resetBtn) resetBtn.addEventListener('click', () => resetPlacement(true));
  const pasteStage = byId('paste-stage');
  if (pasteStage) {
    pasteStage.addEventListener('pointerdown', event => {
      if (!receipts.length || event.button > 0) return;
      const rect = typeof pasteStage.getBoundingClientRect === 'function' ? pasteStage.getBoundingClientRect() : null;
      if (!rect || !rect.width || !rect.height) return;
      dragState = { id: event.pointerId, startX: event.clientX, startY: event.clientY, origX: placement.x, origY: placement.y, rect, moved: false };
      if (pasteStage.classList) pasteStage.classList.add('dragging');
      if (pasteStage.setPointerCapture) pasteStage.setPointerCapture(event.pointerId);
      if (event.preventDefault) event.preventDefault();
    });
    pasteStage.addEventListener('pointermove', event => {
      if (!dragState || event.pointerId !== dragState.id) return;
      const dx = (event.clientX - dragState.startX) / dragState.rect.width;
      const dy = (event.clientY - dragState.startY) / dragState.rect.height;
      if (Math.abs(dx) > 0.001 || Math.abs(dy) > 0.001) dragState.moved = true;
      placement.x = clamp(dragState.origX + dx, -1.5, 1.5);
      placement.y = clamp(dragState.origY + dy, -1.5, 1.5);
      applyPlacement();
    });
    const endDrag = event => {
      if (!dragState || event.pointerId !== dragState.id) return;
      const moved = dragState.moved;
      dragState = null;
      if (pasteStage.classList) pasteStage.classList.remove('dragging');
      if (pasteStage.releasePointerCapture) { try { pasteStage.releasePointerCapture(event.pointerId); } catch (_) {} }
      if (moved) invalidatePdf();
    };
    pasteStage.addEventListener('pointerup', endDrag);
    pasteStage.addEventListener('pointercancel', endDrag);
  }
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('resize', applyPlacement);
  }
  function invalidatePdf() {
    revision++;
    pdfFile = null;
    byId('pdf-actions').hidden = true;
    byId('pdf-status').textContent = '產生 PDF 後，可選擇分享或下載；列印請選擇 A4 並取消頁首及頁尾。資料只在此頁面處理，關閉後不會保存。';
  }
  function uppercaseAmount(raw) {
    if (raw === '') return '';
    const number = Number(raw);
    if (!Number.isInteger(number) || number < 0 || number > 999999999) return '';
    if (number === 0) return '零元整';
    const digits = '零壹貳參肆伍陸柒捌玖';
    const units = ['', '拾', '佰', '仟'];
    function group(n) {
      let result = '', zero = false;
      for (let i = 3; i >= 0; i--) {
        const digit = Math.floor(n / 10 ** i) % 10;
        if (digit) { result += (zero ? '零' : '') + digits[digit] + units[i]; zero = false; }
        else if (result && n % 10 ** i) zero = true;
      }
      return result;
    }
    const parts = [Math.floor(number / 100000000), Math.floor(number / 10000) % 10000, number % 10000];
    const suffix = ['億', '萬', ''];
    let result = '', skipped = false;
    parts.forEach((part, i) => {
      if (!part) { if (result) skipped = true; return; }
      if (result && (skipped || part < 1000)) result += '零';
      result += group(part) + suffix[i];
      skipped = false;
    });
    return result + '元整';
  }
  function update() {
    const noReceipt = value('type') === 'none';
    byId('details').hidden = !noReceipt;
    byId('receipt-section').hidden = noReceipt;
    byId('proof').hidden = !noReceipt;
    byId('paste').hidden = noReceipt;
    byId('title').textContent = noReceipt ? '收據報支單' : '單據報支憑證';
    const amount = value('amount') === '' ? '' : Number(value('amount')).toLocaleString('zh-TW');
    const dateParts = value('date').split('-').map(Number);
    const date = dateParts.length === 3 && dateParts.every(Boolean) ? `${dateParts[0] - 1911} 年 ${dateParts[1]} 月 ${dateParts[2]} 日` : '　　年　月　日';
    const raw = value('amount');
    const n = Number(raw);
    const valid = raw !== '' && Number.isInteger(n) && n >= 0 && n <= 999999999;
    const digits = '零壹貳參肆伍陸柒捌玖';
    const place = divisor => valid ? digits[Math.floor(n / divisor) % 10] : '';
    const tenThousands = Math.floor(n / 10000) % 10000;
    const tenThousandsText = !valid ? '' : tenThousands ? uppercaseAmount(String(tenThousands)).replace(/元整$/, '') : '零';
    const hundredMillions = valid && n >= 100000000 ? uppercaseAmount(String(Math.floor(n / 100000000))).replace(/元整$/, '') + '億' : '';
    const fields = {outDate:date, outProofDate:date, outPurpose:value('purpose'), outAmount:amount, outApplicant:value('applicant'), outItem:value('item'), outUnit:value('unit'), outQuantity:value('quantity'), outPrice:value('price'), outProofAmount:amount, outProofPurpose:value('purpose'), outHundredMillions:hundredMillions, outTotal:tenThousandsText, outThousands:place(1000), outHundreds:place(100), outTens:place(10), outOnes:place(1), outDonation:value('reason') === '奉獻轉入' ? '☑' : '□', outVendor:value('reason') === '無收據攤商' ? '☑' : '□', outReason:value('reason') === '其他' && value('reasonOther') ? `\n${value('reasonOther')}` : ''};
    Object.entries(fields).forEach(([id, text]) => { byId(id).textContent = text; });
  }
  form.addEventListener('input', () => { invalidatePdf(); update(); });
  form.addEventListener('change', () => { invalidatePdf(); update(); });
  form.addEventListener('submit', event => {
    event.preventDefault(); update();
    if (value('type') !== 'none' && receipts.length) { byId('pdf-status').textContent='已附加電子發票／收據，請先產生 PDF，再開啟 PDF 列印，才能包含全部附件。'; return; }
    window.print();
  });
  byId('receipt-files').addEventListener('change', event => {
    if (event.stopPropagation) event.stopPropagation();
    const added=Array.from(event.target.files || []); event.target.value='';
    try { window.ExpenseReceipts.validate([...receipts,...added]); receipts.push(...added); invalidatePdf(); renderReceipts(); }
    catch (error) { byId('receipt-status').textContent=error.message || '無法加入檔案。'; }
  });
  byId('prepare-pdf').addEventListener('click', async () => {
    if (!form.reportValidity()) return;
    update(); const current = revision; const selectedReceipts = [...receipts]; const button = byId('prepare-pdf');
    button.disabled = true; byId('pdf-status').textContent = '正在產生 PDF…';
    try {
      const out = id => byId(id).textContent;
      const data = {noReceipt:value('type') === 'none', date:out('outDate'), purpose:value('purpose'), amount:out('outAmount'), applicant:value('applicant'), item:value('item'), unit:value('unit'), quantity:value('quantity'), price:value('price'), donation:out('outDonation'), vendor:out('outVendor'), other:value('reason') === '其他' ? value('reasonOther') : '', total:`${out('outHundredMillions')} ${out('outTotal')} 萬　${out('outThousands')} 仟　${out('outHundreds')} 佰　${out('outTens')} 拾　${out('outOnes')} 元整`};
      let blob = await window.ExpensePDF.create(data);
      if (current !== revision) return;
      if (!data.noReceipt && selectedReceipts.length) {
        const mergeOpts = { firstPlacement: { scale: placement.scale, x: placement.x, y: placement.y } };
        blob = await window.ExpenseReceipts.merge(blob, selectedReceipts, mergeOpts);
      }
      if (current !== revision) return;
      pdfFile = new File([blob], pdfName(data.noReceipt, data.purpose), {type:'application/pdf'});
      byId('pdf-actions').hidden = false;
      byId('pdf-status').textContent = 'PDF 已產生，請選擇分享或下載。';
    } catch (error) { byId('pdf-status').textContent = error.message || '無法產生 PDF，請稍後再試。'; }
    finally { button.disabled = false; }
  });
  byId('share-pdf').addEventListener('click', async () => {
    if (!pdfFile) return;
    if (!navigator.share || !navigator.canShare || !navigator.canShare({files:[pdfFile]})) {
      byId('pdf-status').textContent = '此瀏覽器不支援分享 PDF，請選擇下載 PDF。'; return;
    }
    try { await navigator.share({files:[pdfFile], title:pdfFile.name}); }
    catch (error) { if (error.name !== 'AbortError') byId('pdf-status').textContent = '無法分享 PDF，請選擇下載 PDF。'; }
  });
  byId('download-pdf').addEventListener('click', () => {
    if (!pdfFile) return;
    const url = URL.createObjectURL(pdfFile); const link = document.createElement('a');
    link.href = url; link.download = pdfFile.name; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  });
  update();
})();
