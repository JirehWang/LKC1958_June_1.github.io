# LKC Video Sync（多裝置同步影片投影）

通用的多裝置即時同步影片投影工具，部署於 GitHub Pages（`apps/LKC_VideoSync/`）。不依賴資料庫與後端伺服器，透過 Supabase Realtime WebSocket 頻道即時同步，並支援 WebRTC 點對點串流播放電腦本地端影片。

## 頁面入口

- `./index.html`：觀眾觀看頁（支援手機、平板、電腦；可自由開啟／關閉自己的聲音與調整音量）
- `./host.html`：主控台（YouTube 影片同步、電腦本地端影片串流投影、本機喇叭獨立靜音／音量）
- 支援選填 `?room=代碼` 分開不同聚會或場次（例如 `host.html?room=youth` 與 `index.html?room=youth`）。

## 技術架構

- **即時頻道**（`video-sync.js`）：預設 `lkc-video-sync`（有 `?room=` 時為 `lkc-video-sync-<room>`），與其他系統完全隔離；Presence 僅於連線成功時註冊一次以避免頻率限制。
- **YouTube 同步**：接收端以 `performance.now()` 計算經過時間避免手機時鐘誤差；每 3 秒心跳對齊播放進度。
- **本地端影片串流（WebRTC）**：透過 `captureStream()` 擷取影像並以 Web Audio API 分離音訊（主控靜音本機喇叭不影響觀眾音訊）。一般 Wi-Fi 下約適合 3～8 台裝置；20 台以上建議改用 YouTube 不公開影片。
