/* Receipt files are read and combined entirely in the browser. */
window.ExpenseReceipts = (() => {
  const MAX_FILES = 20, MAX_FILE_BYTES = 20 * 1024 * 1024, MAX_BYTES = 40 * 1024 * 1024, MAX_PAGES = 30;
  function kind(file) {
    if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) return 'pdf';
    if ((file.type && file.type.startsWith('image/')) || /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(file.name)) return 'image';
    return '';
  }
  function validate(files) {
    if (files.length > MAX_FILES) throw new Error(`最多可加入 ${MAX_FILES} 個檔案。`);
    if (files.some(file => !kind(file))) throw new Error('請選擇照片、圖片或 PDF 檔案。');
    if (files.some(file => !file.size)) throw new Error('有檔案內容為空，請重新選取。');
    if (files.some(file => file.size > MAX_FILE_BYTES)) throw new Error('單一檔案不可超過 20 MB。');
    if (files.reduce((sum,file)=>sum+file.size,0) > MAX_BYTES) throw new Error('所有檔案合計不可超過 40 MB。');
  }
  async function imageBytes(file) {
    const url = URL.createObjectURL(file);
    try {
      const image = await new Promise((resolve,reject) => {
        const img = new Image(); img.onload = () => resolve(img); img.onerror = () => reject(new Error(`無法讀取「${file.name}」，請改用 JPG 或 PNG。`)); img.src = url;
      });
      if (!image.naturalWidth || !image.naturalHeight) throw new Error(`無法讀取「${file.name}」。`);
      const scale = Math.min(1, 3000 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas'); canvas.width = Math.max(1,Math.round(image.naturalWidth * scale)); canvas.height = Math.max(1,Math.round(image.naturalHeight * scale));
      const context = canvas.getContext('2d'); if (!context) throw new Error('無法處理發票／收據圖片。');
      context.fillStyle='#fff'; context.fillRect(0,0,canvas.width,canvas.height); context.drawImage(image,0,0,canvas.width,canvas.height);
      const blob = await new Promise((resolve,reject)=>canvas.toBlob(b=>b ? resolve(b) : reject(new Error('無法處理發票／收據圖片。')),'image/jpeg',0.94));
      return new Uint8Array(await blob.arrayBuffer());
    } finally { URL.revokeObjectURL(url); }
  }
  function fit(width,height,box) {
    const scale=Math.min(box.width/width,box.height/height);
    return {x:box.x+(box.width-width*scale)/2,y:box.y+(box.height-height*scale)/2,width:width*scale,height:height*scale};
  }
  function visibleBounds(page) {
    const media = page.getMediaBox();
    const crop = page.getCropBox();
    const left = Math.max(media.x, crop.x);
    const bottom = Math.max(media.y, crop.y);
    const right = Math.min(media.x + media.width, crop.x + crop.width);
    const top = Math.min(media.y + media.height, crop.y + crop.height);
    if (right > left && top > bottom) return { left, bottom, right, top };
    return { left: media.x, bottom: media.y, right: media.x + media.width, top: media.y + media.height };
  }
  async function merge(base, files) {
    validate(files);
    if (!files.length) return base;
    if (!window.PDFLib) throw new Error('發票／收據合併程式載入失敗，請重新整理後再試。');
    const {PDFDocument,rgb,degrees}=window.PDFLib;
    const output=await PDFDocument.load(await base.arrayBuffer(), {updateMetadata:false});
    const firstPage=output.getPage(0);
    const box={x:90,y:45,width:415,height:570};
    firstPage.drawRectangle({...box,color:rgb(1,1,1)});
    let count=0;
    for (let index=0;index<files.length;index++) {
      const file=files[index];
      if (kind(file)==='pdf') {
        let source;
        try {
          const pdfBytes=await file.arrayBuffer();
          source=await PDFDocument.load(pdfBytes,{updateMetadata:false});
        }
        catch (_) { throw new Error(`無法開啟「${file.name}」，請確認不是加密或損壞的 PDF。`); }
        count+=source.getPageCount();
        if (!source.getPageCount() || count>MAX_PAGES) throw new Error(`發票／收據合計最多 ${MAX_PAGES} 頁。`);
        if (index===0) {
          try {
            const firstSourcePage=source.getPage(0);
            const embedded=await output.embedPage(firstSourcePage, visibleBounds(firstSourcePage));
            const angle=((firstSourcePage.getRotation().angle % 360)+360)%360;
            if (![0,90,180,270].includes(angle)) throw new Error('unsupported rotation');
            const turn=angle===90 || angle===270;
            const frame=fit(turn ? embedded.height : embedded.width,turn ? embedded.width : embedded.height,box);
            const scale=frame.width/(turn ? embedded.height : embedded.width);
            const options={x:frame.x,y:frame.y,width:embedded.width*scale,height:embedded.height*scale,rotate:degrees(-angle)};
            if(angle===90) options.y+=options.width;
            if(angle===180) { options.x+=options.width; options.y+=options.height; }
            if(angle===270) options.x+=options.height;
            firstPage.drawPage(embedded,options);
          }
          catch (error) { throw new Error(`無法將「${file.name}」放入黏貼處，請確認 PDF 可以正常開啟。`, {cause:error}); }
        }
        const pages=await output.copyPages(source,source.getPageIndices()); pages.forEach(page=>output.addPage(page));
      } else {
        count++; if(count>MAX_PAGES) throw new Error(`發票／收據合計最多 ${MAX_PAGES} 頁。`);
        const image=await output.embedJpg(await imageBytes(file));
        if(index===0) firstPage.drawImage(image,fit(image.width,image.height,box));
        else { const page=output.addPage([595.28,841.89]); page.drawImage(image,fit(image.width,image.height,{x:28,y:28,width:539.28,height:785.89})); }
      }
    }
    return new Blob([await output.save()],{type:'application/pdf'});
  }
  return {kind,validate,merge};
})();
