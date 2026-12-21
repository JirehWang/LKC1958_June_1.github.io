# LKC Video Sync（多裝置同步投影）

通用的多裝置即時同步投影工具，部署於 GitHub Pages（`apps/LKC_VideoSync/`）。不依賴資料庫與後端伺服器，透過 Supabase Realtime WebSocket 頻道即時同步，支援 **YouTube 影片**、**電腦本地端影片串流（WebRTC）** 與 **投影片同步（PDF / 多張圖片）**。

## 頁面入口

- `./index.html`：觀眾觀看頁（支援手機、平板、電腦；影片模式可自由開關自己的聲音，投影片模式可自行瀏覽並一鍵回到主控同步）
- `./host.html`：主控台（YouTube 影片、本地端影片串流、投影片同步三合一）
- 支援選填 `?room=代碼` 分開不同聚會或場次（例如 `host.html?room=youth` 與 `index.html?room=youth`）。

## 技術架構

- **即時頻道**（`video-sync.js`）：預設 `lkc-video-sync`（有 `?room=` 時為 `lkc-video-sync-<room>`）；Presence 僅於連線成功時註冊一次以避免頻率限制。
- **YouTube 同步**：`enablejsapi: 1` + `origin` 綁定，主控按鈕直接送出明確狀態與 `forceSeek`（強制對齊／重頭開始），接收端以 `performance.now()` 計算偏移避免手機時鐘誤差。
- **本地端影片串流（WebRTC）**：透過 `captureStream()` 擷取影像並以 Web Audio API 分離音訊（主控靜音本機喇叭不影響觀眾音訊）。一般 Wi-Fi 約適合 3～8 台裝置；20 台以上建議改用 YouTube 不公開影片。
- **投影片同步**：瀏覽器本機壓縮圖片（或透過 `pdf.js` 逐頁轉換 PDF），以 32 KB 分塊廣播（`slide_chunk`）並搭配接收端記憶體快取與 `request_slide` 防暴衝去重（2.5 秒冷卻）；`.pptx` 檔案請先另存為 PDF 或匯出 PNG 後拖曳上傳。
