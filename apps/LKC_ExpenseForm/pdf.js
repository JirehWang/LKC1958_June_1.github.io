/* Generate the form locally as one A4 PDF, using the browser's CJK fonts. */
window.ExpensePDF = {
  async create(data) {
    const canvas = document.createElement('canvas');
    canvas.width = 1240; canvas.height = 1754;
    const c = canvas.getContext('2d');
    if (!c) throw new Error('無法產生 PDF 圖像');
    c.fillStyle = '#fff'; c.fillRect(0, 0, canvas.width, canvas.height);
    c.fillStyle = '#111'; c.strokeStyle = '#111'; c.lineWidth = 2;
    const font = size => { c.font = `${size}px "Microsoft JhengHei", "Noto Sans CJK TC", sans-serif`; };
    function text(s, x, y, size = 25) { font(size); c.fillText(String(s || ''), x, y); }
    function wrapped(s, x, y, maxWidth, maxLines, size = 25) {
      font(size); let line = '', lines = 0;
      for (const char of String(s || '')) {
        if (char === '\n' || c.measureText(line + char).width > maxWidth) {
          c.fillText(line, x, y + lines++ * (size + 7)); line = char === '\n' ? '' : char;
          if (lines >= maxLines) throw new Error('內容太長，請縮短文字後重新產生 PDF。');
        } else line += char;
      }
      if (line) c.fillText(line, x, y + lines * (size + 7));
    }
    function rect(x,y,w,h) { c.strokeRect(x,y,w,h); }
    const left = 190, width = 860, right = left + width;
    text('台灣基督長老教會林口教會', left, 110, 27);
    const title=data.noReceipt ? '收據報支單' : '單據報支憑證';
    text(title, left, 143, 27); c.beginPath(); c.moveTo(left,147); c.lineTo(left+c.measureText(title).width,147); c.stroke();
    text(`日期：${data.date}`, 790, 110, 20);
    rect(left,155,width,140); c.beginPath(); c.moveTo(725,155); c.lineTo(725,295); c.stroke();
    text('用途或支出項目：',left+8,185); wrapped(data.purpose,left+8,220,510,2);
    text('付款金額：',735,185); text(`新台幣 $ ${data.amount} 元整`,735,220,23);
    const labels=['申請人','事工組長','領款人','出納','記帳','會計','財務長老'];
    const cw=width/7; rect(left,312,width,87); c.beginPath(); c.moveTo(left,370); c.lineTo(right,370);
    for(let i=1;i<7;i++){c.moveTo(left+i*cw,312);c.lineTo(left+i*cw,399);} c.stroke();
    labels.forEach((label,i)=>text(label,left+i*cw+12,343,21)); wrapped(data.applicant,left+5,393,cw-10,1,19);
    if (!data.noReceipt) { c.fillStyle='#d6d6d6'; text('憑證黏貼處',345,590,84); }
    else {
      wrapped('註：教會所屬各團契小組支出項目，金額新台幣貳萬元以下，由教會財務長老授權會長或組長逕行支付',left,425,width,2,18);
      text('台灣基督長老教會林口教會',left,545,27); text('支出證明單',left,578,27); c.beginPath();c.moveTo(left,582);c.lineTo(left+c.measureText('支出證明單').width,582);c.stroke(); text(`日期：${data.date}`,790,545,20);
      const y=615, header=75, rows=310, cols=[0,202,325,448,572,716,860];
      rect(left,y,width,header+rows+45); c.beginPath(); c.moveTo(left,y+header); c.lineTo(right,y+header); c.moveTo(left,y+header+rows);c.lineTo(right,y+header+rows);
      for(let i=1;i<6;i++){c.moveTo(left+cols[i],y);c.lineTo(left+cols[i],y+header+rows);} c.stroke();
      ['購物名稱或','單位','數量','單價','金額','用途'].forEach((s,i)=>text(s,left+cols[i]+10,y+30,20)); text('支出項目',left+10,y+57,20);
      [data.item,data.unit,data.quantity,data.price,data.amount,data.purpose].forEach((s,i)=>wrapped(s,left+cols[i]+8,y+header+28,cols[i+1]-cols[i]-16,7,19));
      text(`合計 新台幣 ${data.total}`,left+155,y+header+rows+30,20);
      const bottom=y+header+rows+45; const bottomCols=[0,143,394,490,613,715,860]; rect(left,bottom,width,75); c.beginPath();
      for(let i=1;i<6;i++){c.moveTo(left+bottomCols[i],bottom);c.lineTo(left+bottomCols[i],bottom+75);} c.stroke();
      text('不能取得',left+8,bottom+27,20);text('單據原因',left+8,bottom+55,20);
      function checkbox(x,y,checked) { rect(x,y,14,14); if(checked){c.beginPath();c.moveTo(x+2,y+7);c.lineTo(x+6,y+12);c.lineTo(x+13,y+2);c.stroke();} }
      checkbox(left+150,bottom+9,data.donation==='☑'); checkbox(left+150,bottom+32,data.vendor==='☑');
      text('奉獻轉入',left+170,bottom+23,18);text('無收據攤商',left+170,bottom+46,18);wrapped(data.other,left+150,bottom+68,240,1,16);
      text('證明人',left+402,bottom+42,19);text('經手人',left+621,bottom+42,19);
      wrapped('說明：本單為支付款項，因不能取得領款人收據，而由申請人填據本證明單，經有關人員證明屬實，得做為原始憑證。',left,bottom+105,width,3,18);
    }
    const jpeg = await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob ? resolve(blob) : reject(new Error('無法產生 PDF 圖像')), 'image/jpeg', 0.94));
    const bytes = new Uint8Array(await jpeg.arrayBuffer());
    const enc = new TextEncoder(); const chunks=[]; let length=0; const offsets=[0];
    const add = b => { const part=typeof b==='string' ? enc.encode(b) : b; chunks.push(part); length+=part.length; };
    const obj = (id, contents) => { offsets[id]=length; add(`${id} 0 obj\n${contents}\nendobj\n`); };
    add('%PDF-1.4\n');
    obj(1,'<< /Type /Catalog /Pages 2 0 R >>'); obj(2,'<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
    obj(3,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>');
    offsets[4]=length; add(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n`); add(bytes); add('\nendstream\nendobj\n');
    const stream='q\n595.28 0 0 841.89 0 0 cm\n/Im0 Do\nQ\n'; obj(5,`<< /Length ${enc.encode(stream).length} >>\nstream\n${stream}endstream`);
    const xref=length; add('xref\n0 6\n0000000000 65535 f \n'); for(let i=1;i<=5;i++) add(`${String(offsets[i]).padStart(10,'0')} 00000 n \n`);
    add(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(chunks,{type:'application/pdf'});
  }
};

