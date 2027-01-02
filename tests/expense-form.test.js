const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('報支表單切換類型、同步資料並啟動列印', () => {
  const ids = ['form','prepare-pdf','pdf-actions','pdf-status','share-pdf','download-pdf','type','date','outDate','outProofDate','purpose','amount','applicant','item','unit','quantity','price','reason','reasonOther','details','proof','paste','title','outPurpose','outAmount','outApplicant','outItem','outUnit','outQuantity','outPrice','outProofAmount','outProofPurpose','outHundredMillions','outTotal','outThousands','outHundreds','outTens','outOnes','outDonation','outVendor','outReason'];
  const nodes = Object.fromEntries(ids.map(id => [id, {value:'', textContent:'', hidden:false, events:{}, addEventListener(event, fn) { this.events[event] = fn; }}]));
  nodes.type.value = 'receipt';
  let printed = 0;
  vm.runInNewContext(fs.readFileSync('apps/LKC_ExpenseForm/app.js','utf8'), {document:{getElementById:id => nodes[id]}, window:{print:() => printed++}});
  assert.equal(nodes.proof.hidden, true);
  assert.equal(nodes.paste.hidden, false);
  nodes.type.value = 'none'; nodes.purpose.value = '購買文具'; nodes.amount.value = '1234'; nodes.applicant.value = '測試'; nodes.reason.value = '其他'; nodes.reasonOther.value = '臨時攤位';
  nodes.form.events.input();
  assert.equal(nodes.paste.hidden, true);
  assert.equal(nodes.proof.hidden, false);
  assert.equal(nodes.outAmount.textContent, '1,234');
  const slots = () => ['outHundredMillions','outTotal','outThousands','outHundreds','outTens','outOnes'].map(id => nodes[id].textContent);
  assert.deepEqual(slots(), ['', '零', '壹', '貳', '參', '肆']);
  for (const [amount, expected] of [['',['','','','','','']], ['0',['','零','零','零','零','零']], ['100',['','零','零','壹','零','零']], ['10001',['','壹','零','零','零','壹']], ['100010001',['壹億','壹','零','零','零','壹']], ['999999999',['玖億','玖仟玖佰玖拾玖','玖','玖','玖','玖']]]) {
    nodes.amount.value = amount; nodes.form.events.input();
    assert.deepEqual(slots(), expected);
  }
  assert.equal(nodes.outApplicant.textContent, '測試');
  assert.equal(nodes.outReason.textContent, '\n臨時攤位');
  nodes.reason.value = '無收據攤商'; nodes.form.events.input();
  assert.equal(nodes.outVendor.textContent, '☑');
  assert.equal(nodes.outDonation.textContent, '□');
  assert.equal(nodes.outReason.textContent, '');
  let prevented = false;
  nodes.form.events.submit({preventDefault() { prevented = true; }});
  assert.equal(prevented, true); assert.equal(printed, 1);
});

test('PDF 在本機產生為 A4，且放入填寫的欄位', async () => {
  const drawn = [];
  const context = {fillRect(){},strokeRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},measureText(s){return {width:s.length * 10};},fillText(s){drawn.push(s);}};
  const canvas = {getContext(){return context;},toBlob(fn){fn(new Blob([new Uint8Array([255,216,255,217])],{type:'image/jpeg'}));}};
  const sandbox = {window:{},document:{createElement(){return canvas;}},Blob,TextEncoder,Uint8Array};
  vm.runInNewContext(fs.readFileSync('apps/LKC_ExpenseForm/pdf.js','utf8'), sandbox);
  const blob = await sandbox.window.ExpensePDF.create({noReceipt:true,date:'116 年 1 月 2 日',purpose:'購買文具',amount:'100',applicant:'測試人',item:'文具',unit:'份',quantity:'1',price:'100',donation:'□',vendor:'☑',other:'',total:'零 萬　零 仟　壹 佰　零 拾　零 元整'});
  const pdf = Buffer.from(await blob.arrayBuffer());
  assert.equal(blob.type,'application/pdf');
  assert.ok(pdf.subarray(0,8).toString().startsWith('%PDF-1.4'));
  assert.match(pdf.toString('latin1'),/MediaBox \[0 0 595\.28 841\.89\]/);
  assert.ok(drawn.includes('測試人'));
  assert.ok(drawn.includes('無收據攤商'));
  assert.ok(drawn.some(s => s.includes('壹 佰')));
});

test('PDF 產生與分享分開，修改資料後舊檔不能分享', async () => {
  const ids = ['form','prepare-pdf','pdf-actions','pdf-status','share-pdf','download-pdf','type','date','outDate','outProofDate','purpose','amount','applicant','item','unit','quantity','price','reason','reasonOther','details','proof','paste','title','outPurpose','outAmount','outApplicant','outItem','outUnit','outQuantity','outPrice','outProofAmount','outProofPurpose','outHundredMillions','outTotal','outThousands','outHundreds','outTens','outOnes','outDonation','outVendor','outReason'];
  const nodes=Object.fromEntries(ids.map(id=>[id,{value:'',textContent:'',hidden:false,events:{},addEventListener(event,fn){this.events[event]=fn;}}]));
  nodes.form.reportValidity=()=>true; nodes.type.value='none'; nodes.amount.value='100'; nodes.purpose.value='購買/文具：教材';
  const calls=[]; const fileClass=require('node:buffer').File;
  const sandbox={document:{getElementById:id=>nodes[id]},window:{ExpensePDF:{create:async()=>new Blob(['pdf'],{type:'application/pdf'})}},navigator:{canShare:()=>true,share:async data=>calls.push(data)},File:fileClass,Blob};
  vm.runInNewContext(fs.readFileSync('apps/LKC_ExpenseForm/app.js','utf8'),sandbox);
  await nodes['prepare-pdf'].events.click();
  assert.equal(nodes['pdf-actions'].hidden,false); assert.equal(calls.length,0);
  await nodes['share-pdf'].events.click(); assert.equal(calls.length,1);
  assert.equal(calls[0].files[0].type,'application/pdf');
  assert.equal(calls[0].files[0].name,'收據報支單－購買 文具：教材.pdf');
  nodes.form.events.input(); assert.equal(nodes['pdf-actions'].hidden,true);
  await nodes['share-pdf'].events.click(); assert.equal(calls.length,1);
  nodes.type.value='receipt'; nodes.purpose.value='///';
  await nodes['prepare-pdf'].events.click(); await nodes['share-pdf'].events.click();
  assert.equal(calls[1].files[0].name,'單據報支憑證.pdf');
});

