/* Receipt files are read and combined entirely in the browser. */
window.ExpenseReceipts = (() => {
  const MAX_FILES = 20, MAX_FILE_BYTES = 20 * 1024 * 1024, MAX_BYTES = 40 * 1024 * 1024, MAX_PAGES = 30;
  const PDFJS_BASE = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174';
  let pdfjsPromise = null;
  function loadPdfJs() {
    if (window.pdfjsLib) {
      if (window.pdfjsLib.GlobalWorkerOptions && !window.pdfjsLib.GlobalWorkerOptions.workerSrc) {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = `${PDFJS_BASE}/build/pdf.worker.min.js`;
      }
      return Promise.resolve(window.pdfjsLib);
    }
    if (pdfjsPromise) return pdfjsPromise;
    pdfjsPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = `${PDFJS_BASE}/build/pdf.min.js`;
      script.crossOrigin = 'anonymous';
      script.onload = () => {
        if (window.pdfjsLib) {
          if (window.pdfjsLib.GlobalWorkerOptions) {
            window.pdfjsLib.GlobalWorkerOptions.workerSrc = `${PDFJS_BASE}/build/pdf.worker.min.js`;
          }
          resolve(window.pdfjsLib);
        } else {
          pdfjsPromise = null;
          reject(new Error('PDF 預覽元件載入失敗。'));
        }
      };
      script.onerror = () => {
        pdfjsPromise = null;
        reject(new Error('無法載入 PDF 預覽元件。'));
      };
      document.head.appendChild(script);
    });
    return pdfjsPromise;
  }
  async function renderFirstPagePreview(file, canvas) {
    if (!canvas) throw new Error('找不到 PDF 預覽畫布。');
    const pdfjsLib = await loadPdfJs();
    const data = new Uint8Array(await file.arrayBuffer());
    const loadingTask = pdfjsLib.getDocument({
      data,
      cMapUrl: `${PDFJS_BASE}/cmaps/`,
      cMapPacked: true,
      standardFontDataUrl: `${PDFJS_BASE}/standard_fonts/`,
    });
    const doc = await loadingTask.promise;
    try {
      if (!doc.numPages) throw new Error('PDF 沒有頁面。');
      const page = await doc.getPage(1);
      const baseViewport = page.getViewport({ scale: 1 });
      const maxSide = Math.max(baseViewport.width, baseViewport.height) || 1;
      const scale = Math.min(2.5, Math.max(0.5, 1400 / maxSide));
      const viewport = page.getViewport({ scale });
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('無法建立 PDF 預覽畫布。');
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: context, viewport }).promise;
      return { pageCount: doc.numPages };
    } finally {
      if (doc && typeof doc.destroy === 'function') await doc.destroy();
    }
  }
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
  function clamp(value, min, max) {
    const n = Number(value);
    if (!Number.isFinite(n)) return min <= 0 && max >= 0 ? 0 : min;
    return Math.min(max, Math.max(min, n));
  }
  function normalizePlacement(raw) {
    if (!raw || typeof raw !== 'object') return { scale: 1, x: 0, y: 0 };
    const scale = Number(raw.scale);
    return {
      scale: Number.isFinite(scale) ? clamp(scale, 0.5, 3) : 1,
      x: clamp(raw.x, -1.5, 1.5),
      y: clamp(raw.y, -1.5, 1.5),
    };
  }
  function fit(width, height, box, placement) {
    const p = normalizePlacement(placement);
    const scale = Math.min(box.width / width, box.height / height) * p.scale;
    const drawW = width * scale;
    const drawH = height * scale;
    const centerX = box.x + box.width / 2 + p.x * box.width;
    const centerY = box.y + box.height / 2 - p.y * box.height;
    return { x: centerX - drawW / 2, y: centerY - drawH / 2, width: drawW, height: drawH };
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
  async function merge(base, files, options = {}) {
    validate(files);
    if (!files.length) return base;
    if (!window.PDFLib) throw new Error('發票／收據合併程式載入失敗，請重新整理後再試。');
    const { PDFDocument, rgb, degrees, pushGraphicsState, popGraphicsState, rectangle, clip, endPath } = window.PDFLib;
    const canClip = [pushGraphicsState, popGraphicsState, rectangle, clip, endPath].every(fn => typeof fn === 'function');
    const placement = normalizePlacement(options && options.firstPlacement);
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
            const frame=fit(turn ? embedded.height : embedded.width,turn ? embedded.width : embedded.height,box,placement);
            const scale=frame.width/(turn ? embedded.height : embedded.width);
            const drawOptions={x:frame.x,y:frame.y,width:embedded.width*scale,height:embedded.height*scale,rotate:degrees(-angle)};
            if(angle===90) drawOptions.y+=drawOptions.width;
            if(angle===180) { drawOptions.x+=drawOptions.width; drawOptions.y+=drawOptions.height; }
            if(angle===270) drawOptions.x+=drawOptions.height;
            if (canClip) firstPage.pushOperators(pushGraphicsState(), rectangle(box.x, box.y, box.width, box.height), clip(), endPath());
            firstPage.drawPage(embedded, drawOptions);
            if (canClip) firstPage.pushOperators(popGraphicsState());
          }
          catch (error) { throw new Error(`無法將「${file.name}」放入黏貼處，請確認 PDF 可以正常開啟。`, {cause:error}); }
        }
        const pages=await output.copyPages(source,source.getPageIndices()); pages.forEach(page=>output.addPage(page));
      } else {
        count++; if(count>MAX_PAGES) throw new Error(`發票／收據合計最多 ${MAX_PAGES} 頁。`);
        const image=await output.embedJpg(await imageBytes(file));
        if(index===0) {
          if (canClip) firstPage.pushOperators(pushGraphicsState(), rectangle(box.x, box.y, box.width, box.height), clip(), endPath());
          firstPage.drawImage(image,fit(image.width,image.height,box,placement));
          if (canClip) firstPage.pushOperators(popGraphicsState());
        }
        else { const page=output.addPage([595.28,841.89]); page.drawImage(image,fit(image.width,image.height,{x:28,y:28,width:539.28,height:785.89})); }
      }
    }
    return new Blob([await output.save()],{type:'application/pdf'});
  }
  return {kind,validate,merge,renderFirstPagePreview,normalizePlacement,fit};
})();
