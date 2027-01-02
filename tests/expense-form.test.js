const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('報支表單切換類型、同步資料並啟動列印', () => {
  const ids = ['form','type','date','outDate','outProofDate','purpose','amount','applicant','item','unit','quantity','price','reason','reasonOther','details','proof','paste','title','outPurpose','outAmount','outApplicant','outItem','outUnit','outQuantity','outPrice','outProofAmount','outProofPurpose','outHundredMillions','outTotal','outThousands','outHundreds','outTens','outOnes','outDonation','outVendor','outReason'];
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

