const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('報支表單切換類型、同步資料並啟動列印', () => {
  const ids = ['form','receipt-section','receipt-files','receipt-preview','receipt-status','paste-label','prepare-pdf','pdf-actions','pdf-status','share-pdf','download-pdf','type','date','outDate','outProofDate','purpose','amount','applicant','item','unit','quantity','price','reason','reasonOther','details','proof','paste','title','outPurpose','outAmount','outApplicant','outItem','outUnit','outQuantity','outPrice','outProofAmount','outProofPurpose','outHundredMillions','outTotal','outThousands','outHundreds','outTens','outOnes','outDonation','outVendor','outReason'];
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
  const ids = ['form','receipt-section','receipt-files','receipt-preview','receipt-status','paste-label','prepare-pdf','pdf-actions','pdf-status','share-pdf','download-pdf','type','date','outDate','outProofDate','purpose','amount','applicant','item','unit','quantity','price','reason','reasonOther','details','proof','paste','title','outPurpose','outAmount','outApplicant','outItem','outUnit','outQuantity','outPrice','outProofAmount','outProofPurpose','outHundredMillions','outTotal','outThousands','outHundreds','outTens','outOnes','outDonation','outVendor','outReason'];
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

test('多頁 PDF 與圖片收據合併後保留所有原始 PDF 頁面', async () => {
  const PDFLib=require('../apps/LKC_ExpenseForm/vendor/pdf-lib-1.17.1.min.js');
  const fileClass=require('node:buffer').File;
  const baseDoc=await PDFLib.PDFDocument.create(); baseDoc.addPage([595.28,841.89]);
  const source=await PDFLib.PDFDocument.create(); source.addPage([200,300]).drawText('receipt one'); source.addPage([300,400]).drawText('receipt two');
  const receipt=new fileClass([await source.save()],'電子收據.pdf',{type:'application/pdf'});
  const photo=new fileClass(['image'],'照片.jpg',{type:'image/jpeg'});
  const jpeg=Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAEAAQDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD3+iiigD//2Q==','base64');
  class FakeImage { constructor(){this.naturalWidth=2;this.naturalHeight=2;} set src(value){queueMicrotask(()=>this.onload());} }
  const canvas={getContext(){return {fillRect(){},drawImage(){}};},toBlob(cb){cb(new Blob([jpeg],{type:'image/jpeg'}));}};
  const sandbox={window:{PDFLib},document:{createElement(){return canvas;}},Image:FakeImage,URL:{createObjectURL(){return 'blob:test';},revokeObjectURL(){}},Blob,Uint8Array};
  new Function('window','document','Image','URL','Blob','Uint8Array',fs.readFileSync('apps/LKC_ExpenseForm/receipt.js','utf8'))(sandbox.window,sandbox.document,sandbox.Image,sandbox.URL,Blob,Uint8Array);
  const merged=await sandbox.window.ExpenseReceipts.merge(new Blob([await baseDoc.save()],{type:'application/pdf'}),[receipt,photo]);
  const result=await PDFLib.PDFDocument.load(await merged.arrayBuffer());
  assert.equal(result.getPageCount(),4);
  assert.deepEqual(result.getPage(1).getSize(),{width:200,height:300});
  assert.deepEqual(result.getPage(2).getSize(),{width:300,height:400});
  assert.throws(()=>sandbox.window.ExpenseReceipts.validate([{name:'other.txt',type:'text/plain',size:1}]),/照片/);
  assert.throws(()=>sandbox.window.ExpenseReceipts.validate([{name:'empty.pdf',type:'application/pdf',size:0}]),/為空/);
  assert.equal(sandbox.window.ExpenseReceipts.kind({name:'INVOICE.PDF',type:''}),'pdf');
  assert.equal(sandbox.window.ExpenseReceipts.kind({name:'SCAN.GIF',type:''}),'image');
  assert.equal(sandbox.window.ExpenseReceipts.kind({name:'SCAN.BMP',type:''}),'image');
  const cropSource=await PDFLib.PDFDocument.create();
  const cropPage=cropSource.addPage([600,800]);
  cropPage.setCropBox(100,200,300,400);
  cropPage.drawText('cropped receipt',{x:150,y:300});
  const cropFile=new fileClass([await cropSource.save()],'裁切發票.pdf',{type:'application/pdf'});
  const cropMerged=await sandbox.window.ExpenseReceipts.merge(new Blob([await baseDoc.save()],{type:'application/pdf'}),[cropFile]);
  const cropResult=await PDFLib.PDFDocument.load(await cropMerged.arrayBuffer());
  assert.equal(cropResult.getPageCount(),2);
  const invalidPdf=new fileClass(['not a pdf'],'損壞.pdf',{type:'application/pdf'});
  const baseBlob=new Blob([await baseDoc.save()],{type:'application/pdf'});
  await assert.rejects(()=>sandbox.window.ExpenseReceipts.merge(baseBlob,[invalidPdf]),/無法開啟/);
});

test('選取收據後列印提示先產生包含附件的 PDF', async () => {
  const ids=['form','receipt-section','receipt-files','receipt-list','receipt-status','receipt-preview','paste-label','prepare-pdf','pdf-actions','pdf-status','share-pdf','download-pdf','type','date','outDate','outProofDate','purpose','amount','applicant','item','unit','quantity','price','reason','reasonOther','details','proof','paste','title','outPurpose','outAmount','outApplicant','outItem','outUnit','outQuantity','outPrice','outProofAmount','outProofPurpose','outHundredMillions','outTotal','outThousands','outHundreds','outTens','outOnes','outDonation','outVendor','outReason'];
  function element(){return {value:'',textContent:'',hidden:false,events:{},classList:{toggle(){}},addEventListener(event,fn){this.events[event]=fn;},replaceChildren(){},append(){},removeAttribute(){},setAttribute(){}};}
  const nodes=Object.fromEntries(ids.map(id=>[id,element()])); nodes.type.value='receipt'; nodes.form.reportValidity=()=>true;
  const file={name:'電子收據.pdf',type:'application/pdf',size:100}; let printed=0,merged=0,stopped=0;
  const sandbox={document:{getElementById:id=>nodes[id],createElement:element},window:{print(){printed++;},ExpenseReceipts:{kind:f=>f.name.endsWith('.pdf')?'pdf':'image',validate(files){if(files.some(f=>f.name.endsWith('.txt')))throw new Error('請選擇照片、圖片或 PDF 檔案。');},merge:async(blob,files)=>{merged=files.length;return blob;}},ExpensePDF:{create:async()=>new Blob(['pdf'],{type:'application/pdf'})}},URL:{createObjectURL(){return 'blob:test';},revokeObjectURL(){}},File:require('node:buffer').File,Blob};
  vm.runInNewContext(fs.readFileSync('apps/LKC_ExpenseForm/app.js','utf8'),sandbox);
  nodes['receipt-files'].events.change({target:{files:[file],value:'x'},stopPropagation(){stopped++;}});
  assert.equal(stopped,1);
  assert.match(nodes['receipt-status'].textContent,/已選取 1/);
  nodes.form.events.submit({preventDefault(){}}); assert.equal(printed,0); assert.match(nodes['pdf-status'].textContent,/先產生 PDF/);
  await nodes['prepare-pdf'].events.click(); assert.equal(merged,1); assert.equal(nodes['pdf-actions'].hidden,false);
  nodes['receipt-files'].events.change({target:{files:[{name:'bad.txt',type:'text/plain',size:10}],value:'y'},stopPropagation(){stopped++;}});
  assert.equal(stopped,2);
  assert.equal(nodes['pdf-actions'].hidden,false);
  assert.match(nodes['receipt-status'].textContent,/照片/);
  nodes['receipt-files'].events.change({target:{files:[{name:'photo.heic',type:'image/heic',size:50}],value:'z'},stopPropagation(){stopped++;}});
  assert.equal(nodes['paste-label'].textContent,'PDF 電子發票／收據將放入此處並附於後頁');
  const imgNodes=Object.fromEntries(ids.map(id=>[id,element()])); imgNodes.type.value='receipt'; imgNodes.form.reportValidity=()=>true;
  const imgSandbox={document:{getElementById:id=>imgNodes[id],createElement:element},window:{print(){},ExpenseReceipts:{kind:()=> 'image',validate(){},merge:async b=>b},ExpensePDF:{create:async()=>new Blob(['pdf'],{type:'application/pdf'})}},URL:{createObjectURL(){return 'blob:img';},revokeObjectURL(){}},File:require('node:buffer').File,Blob};
  vm.runInNewContext(fs.readFileSync('apps/LKC_ExpenseForm/app.js','utf8'),imgSandbox);
  imgNodes['receipt-files'].events.change({target:{files:[{name:'photo.heic',type:'image/heic',size:50}],value:'z'},stopPropagation(){}});
  imgNodes['receipt-preview'].events.error();
  assert.equal(imgNodes['receipt-preview'].hidden,true);
  assert.match(imgNodes['paste-label'].textContent,/無法預覽/);
  nodes.type.value='none'; nodes.form.events.change(); assert.equal(nodes['receipt-section'].hidden,true);
  nodes.form.events.submit({preventDefault(){}}); assert.equal(printed,1);
});

test('PDF 第一頁可透過 PDF.js 即時預覽，失敗時降級提示且不影響合併', async () => {
  const docCalls = { destroyed: 0, getDocumentArg: null, rendered: 0 };
  const fakeCanvas = {
    width: 0,
    height: 0,
    hidden: true,
    getContext() { return { fillRect() {} }; },
  };
  const fakePdfjs = {
    GlobalWorkerOptions: { workerSrc: '' },
    getDocument(arg) {
      docCalls.getDocumentArg = arg;
      return {
        promise: Promise.resolve({
          numPages: 3,
          async getPage(num) {
            assert.equal(num, 1);
            return {
              getViewport({ scale }) { return { width: 595 * scale, height: 842 * scale }; },
              render() { docCalls.rendered++; return { promise: Promise.resolve() }; },
            };
          },
          async destroy() { docCalls.destroyed++; },
        }),
      };
    },
  };
  const sandbox = { window: { pdfjsLib: fakePdfjs }, document: { createElement() {}, head: { appendChild() {} } }, Image: class {}, URL: { createObjectURL(){}, revokeObjectURL(){} }, Blob, Uint8Array };
  new Function('window','document','Image','URL','Blob','Uint8Array', fs.readFileSync('apps/LKC_ExpenseForm/receipt.js','utf8'))(sandbox.window, sandbox.document, sandbox.Image, sandbox.URL, Blob, Uint8Array);
  const fileClass = require('node:buffer').File;
  const pdfFile = new fileClass(['%PDF-1.4'], '電子發票.pdf', { type: 'application/pdf' });
  const info = await sandbox.window.ExpenseReceipts.renderFirstPagePreview(pdfFile, fakeCanvas);
  assert.equal(info.pageCount, 3);
  assert.equal(docCalls.rendered, 1);
  assert.equal(docCalls.destroyed, 1);
  assert.equal(docCalls.getDocumentArg.cMapPacked, true);
  assert.match(docCalls.getDocumentArg.cMapUrl, /jsdelivr\.net\/npm\/pdfjs-dist@3\.11\.174\/cmaps\/$/);
  assert.ok(fakeCanvas.width > 0 && fakeCanvas.height > 0);

  const ids=['form','receipt-section','receipt-files','receipt-list','receipt-status','receipt-preview','receipt-pdf-preview','paste-label','prepare-pdf','pdf-actions','pdf-status','share-pdf','download-pdf','type','date','outDate','outProofDate','purpose','amount','applicant','item','unit','quantity','price','reason','reasonOther','details','proof','paste','title','outPurpose','outAmount','outApplicant','outItem','outUnit','outQuantity','outPrice','outProofAmount','outProofPurpose','outHundredMillions','outTotal','outThousands','outHundreds','outTens','outOnes','outDonation','outVendor','outReason'];
  function element(){return {value:'',textContent:'',hidden:false,width:0,height:0,events:{},classList:{toggle(){}},addEventListener(event,fn){this.events[event]=fn;},replaceChildren(){},append(){},removeAttribute(){},setAttribute(){}};}
  const nodes=Object.fromEntries(ids.map(id=>[id,element()])); nodes.type.value='receipt'; nodes.form.reportValidity=()=>true;
  const appSandbox={document:{getElementById:id=>nodes[id],createElement:element},window:{print(){},ExpenseReceipts:{kind:()=> 'pdf',validate(){},merge:async b=>b,renderFirstPagePreview:async()=>({pageCount:2})},ExpensePDF:{create:async()=>new Blob(['pdf'],{type:'application/pdf'})}},URL:{createObjectURL(){return 'blob:test';},revokeObjectURL(){}},File:fileClass,Blob};
  vm.runInNewContext(fs.readFileSync('apps/LKC_ExpenseForm/app.js','utf8'),appSandbox);
  nodes['receipt-files'].events.change({target:{files:[pdfFile],value:'a'},stopPropagation(){}});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(nodes['receipt-pdf-preview'].hidden,false);
  assert.match(nodes['paste-label'].textContent,/第 1 \/ 2 頁/);

  const failNodes=Object.fromEntries(ids.map(id=>[id,element()])); failNodes.type.value='receipt'; failNodes.form.reportValidity=()=>true;
  const failSandbox={document:{getElementById:id=>failNodes[id],createElement:element},window:{print(){},ExpenseReceipts:{kind:()=> 'pdf',validate(){},merge:async b=>b,renderFirstPagePreview:async()=>{throw new Error('offline');}},ExpensePDF:{create:async()=>new Blob(['pdf'],{type:'application/pdf'})}},URL:{createObjectURL(){return 'blob:test';},revokeObjectURL(){}},File:fileClass,Blob};
  vm.runInNewContext(fs.readFileSync('apps/LKC_ExpenseForm/app.js','utf8'),failSandbox);
  failNodes['receipt-files'].events.change({target:{files:[pdfFile],value:'a'},stopPropagation(){}});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(failNodes['receipt-pdf-preview'].hidden,true);
  assert.match(failNodes['paste-label'].textContent,/暫時無法於此預覽/);
});

test('首張憑證可拖曳移動與縮放，並同步套用至合併 PDF 裁切框', async () => {
  const PDFLib=require('../apps/LKC_ExpenseForm/vendor/pdf-lib-1.17.1.min.js');
  const fileClass=require('node:buffer').File;
  const rSandbox={window:{PDFLib},document:{createElement(){}},Image:class{},URL:{createObjectURL(){},revokeObjectURL(){}},Blob,Uint8Array};
  new Function('window','document','Image','URL','Blob','Uint8Array',fs.readFileSync('apps/LKC_ExpenseForm/receipt.js','utf8'))(rSandbox.window,rSandbox.document,rSandbox.Image,rSandbox.URL,Blob,Uint8Array);
  const {fit,normalizePlacement,merge}=rSandbox.window.ExpenseReceipts;
  assert.deepEqual(normalizePlacement({scale:9,x:-5,y:5}),{scale:3,x:-1.5,y:1.5});
  const baseFrame=fit(200,200,{x:90,y:45,width:415,height:570},{scale:1,x:0,y:0});
  const zoomed=fit(200,200,{x:90,y:45,width:415,height:570},{scale:2,x:0.1,y:-0.2});
  assert.equal(zoomed.width,baseFrame.width*2);
  assert.ok(zoomed.x+zoomed.width/2>baseFrame.x+baseFrame.width/2);
  assert.ok(zoomed.y+zoomed.height/2>baseFrame.y+baseFrame.height/2); // CSS negative y (up) maps to higher PDF y

  const baseDoc=await PDFLib.PDFDocument.create(); baseDoc.addPage([595.28,841.89]);
  const srcDoc=await PDFLib.PDFDocument.create(); srcDoc.addPage([300,400]).drawText('ZOOM TARGET',{x:100,y:200});
  const pdfFile=new fileClass([await srcDoc.save()],'invoice.pdf',{type:'application/pdf'});
  const merged=await merge(new Blob([await baseDoc.save()],{type:'application/pdf'}),[pdfFile],{firstPlacement:{scale:2,x:0.1,y:-0.1}});
  const outDoc=await PDFLib.PDFDocument.load(await merged.arrayBuffer());
  assert.equal(outDoc.getPageCount(),2);

  const ids=['form','receipt-section','receipt-files','receipt-list','receipt-status','receipt-adjust','receipt-scale','receipt-scale-label','receipt-zoom-in','receipt-zoom-out','receipt-reset','paste-stage','receipt-preview','receipt-pdf-preview','paste-label','prepare-pdf','pdf-actions','pdf-status','share-pdf','download-pdf','type','date','outDate','outProofDate','purpose','amount','applicant','item','unit','quantity','price','reason','reasonOther','details','proof','paste','title','outPurpose','outAmount','outApplicant','outItem','outUnit','outQuantity','outPrice','outProofAmount','outProofPurpose','outHundredMillions','outTotal','outThousands','outHundreds','outTens','outOnes','outDonation','outVendor','outReason'];
  function element(){return {value:'',textContent:'',hidden:false,width:0,height:0,style:{},events:{},classList:{toggle(){},add(){},remove(){}},getBoundingClientRect(){return {width:415,height:570};},setPointerCapture(){},releasePointerCapture(){},addEventListener(event,fn){this.events[event]=fn;},replaceChildren(){},append(){},removeAttribute(){},setAttribute(){}};}
  const nodes=Object.fromEntries(ids.map(id=>[id,element()])); nodes.type.value='receipt'; nodes.form.reportValidity=()=>true;
  let capturedOpts=null;
  const appSandbox={document:{getElementById:id=>nodes[id],createElement:element},window:{print(){},addEventListener(){},ExpenseReceipts:{kind:()=> 'pdf',validate(){},renderFirstPagePreview:async()=>({pageCount:1}),merge:async(b,f,opts)=>{capturedOpts=opts;return b;}},ExpensePDF:{create:async()=>new Blob(['pdf'],{type:'application/pdf'})}},URL:{createObjectURL(){return 'blob:t';},revokeObjectURL(){}},File:fileClass,Blob};
  vm.runInNewContext(fs.readFileSync('apps/LKC_ExpenseForm/app.js','utf8'),appSandbox);
  nodes['receipt-files'].events.change({target:{files:[pdfFile],value:'a'},stopPropagation(){}});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(nodes['receipt-adjust'].hidden,false);
  nodes['receipt-zoom-in'].events.click();
  nodes['receipt-zoom-in'].events.click();
  assert.equal(nodes['receipt-scale-label'].textContent,'120%');
  nodes['paste-stage'].events.pointerdown({pointerId:1,button:0,clientX:100,clientY:100,preventDefault(){}});
  nodes['paste-stage'].events.pointermove({pointerId:1,clientX:141.5,clientY:43});
  nodes['paste-stage'].events.pointerup({pointerId:1});
  await nodes['prepare-pdf'].events.click();
  assert.equal(capturedOpts.firstPlacement.scale,1.2);
  assert.ok(Math.abs(capturedOpts.firstPlacement.x-0.1)<1e-6);
  assert.ok(Math.abs(capturedOpts.firstPlacement.y+0.1)<1e-6);
  assert.equal(nodes['pdf-actions'].hidden,false);
  nodes['receipt-reset'].events.click();
  assert.equal(nodes['receipt-scale-label'].textContent,'100%');
  assert.equal(nodes['pdf-actions'].hidden,true);
});
