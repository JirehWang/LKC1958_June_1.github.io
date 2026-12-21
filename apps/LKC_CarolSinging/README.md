# LKC Carol Singing（報佳音多裝置同步投影）

林口長老教會報佳音與聚會用的靜態多裝置同步投影工具，部署於 GitHub Pages（`apps/LKC_CarolSinging/`），不依賴資料庫與後端伺服器，僅透過 Supabase Realtime WebSocket 頻道即時廣播與 WebRTC 點對點串流。

## 頁面入口

- `./index.html`：歌詞同步投影（觀眾跟隨端）
- `./host.html`：歌詞同步主控台
- `./karaoke.html`：YouTube 卡啦OK 連播快捷頁
- `./video.html`：影片同步投影（觀眾跟隨端，可自由開關自己的聲音與調整音量）
- `./video-host.html`：影片同步主控台（支援 YouTube 影片同步與電腦本地端影片 WebRTC 串流）

## 即時通訊與音訊設計

- **歌詞頻道**（`slides.js`）：`lkc-carol-sync-2026`（Broadcast `slide` / `request_state` + 連線時單次 Presence 統計）
- **影片頻道**（`video-sync.js`）：`lkc-carol-video-2026`（Broadcast `video_state` / `request_video_state` / `rtc_signal` + 連線時單次 Presence 統計）
- **YouTube 同步**：接收端以 `performance.now()` 計算經過時間，避免手機系統時鐘誤差；每 3 秒心跳對齊。
- **本地端影片串流**：以 `captureStream()` 擷取影像、Web Audio API 分離音訊（主控可靜音本機喇叭而不影響觀眾音訊），透過公開 Google STUN 建立 P2P WebRTC 連線（一般 Wi-Fi 約適合 3～8 台裝置；20 台以上建議改用 YouTube 不公開影片）。
- **觀眾端音訊**：預設靜音確保手機自動播放不被阻擋，觀眾可隨時一鍵開啟／關閉聲音，設定僅影響個人裝置。
