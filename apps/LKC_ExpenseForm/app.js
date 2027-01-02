(() => {
  const byId = id => document.getElementById(id);
  const form = byId('form');
  const value = id => byId(id).value.trim();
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
  form.addEventListener('input', update);
  form.addEventListener('change', update);
  form.addEventListener('submit', event => { event.preventDefault(); update(); window.print(); });
  update();
})();

