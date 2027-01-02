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
  let receipts = [], previewUrl = '';
  function renderReceipts() {
    const list=byId('receipt-list'); list.replaceChildren();
    receipts.forEach((file,index)=>{
      const row=document.createElement('li'), name=document.createElement('span'), remove=document.createElement('button');
      name.textContent=file.name; remove.type='button'; remove.textContent='移除'; remove.setAttribute('aria-label',`移除 ${file.name}`);
      remove.addEventListener('click',()=>{receipts.splice(index,1); invalidatePdf(); renderReceipts();});
      row.append(name,remove); list.append(row);
    });
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl=''; const preview=byId('receipt-preview');
    if (receipts.length && window.ExpenseReceipts.kind(receipts[0])==='image') {
      previewUrl=URL.createObjectURL(receipts[0]); preview.src=previewUrl; preview.hidden=false;
    } else { preview.removeAttribute('src'); preview.hidden=true; }
    byId('paste').classList.toggle('has-receipt',receipts.length>0);
    byId('paste-label').textContent=receipts.length ? (previewUrl ? '第一張電子發票／收據預覽' : 'PDF 電子發票／收據將放入此處並附於後頁') : '憑證黏貼處';
    byId('receipt-status').textContent=receipts.length ? `已選取 ${receipts.length} 個檔案；產生 PDF 後請檢查每頁。` : '';
  }
  byId('receipt-preview').addEventListener('error', () => {
    if (!previewUrl) return;
    const preview=byId('receipt-preview');
    preview.hidden=true;
    byId('paste-label').textContent='無法預覽此圖片，請改用 JPG 或 PNG';
    if (receipts.length) byId('receipt-status').textContent=`無法預覽「${receipts[0].name}」，請確認是否為 JPG 或 PNG。`;
  });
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
      if (!data.noReceipt && selectedReceipts.length) blob = await window.ExpenseReceipts.merge(blob, selectedReceipts);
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
