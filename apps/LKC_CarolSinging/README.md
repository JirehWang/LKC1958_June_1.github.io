# LKC Carol Singing（報佳音歌詞同步投影）

林口長老教會報佳音用的靜態多裝置歌詞同步投影工具，部署於 GitHub Pages（`apps/LKC_CarolSinging/`），不依賴資料庫與後端伺服器，僅透過 Supabase Realtime WebSocket 頻道即時廣播。

## 頁面入口

- `./index.html`：歌詞同步投影（觀眾跟隨端）
- `./host.html`：歌詞同步主控台
- `./karaoke.html`：YouTube 卡啦OK 連播快捷頁

## 即時通訊頻道

- **歌詞頻道**（`slides.js`）：`lkc-carol-sync-2026`（Broadcast `slide` / `request_state` + 連線時單次 Presence 統計）

*(通用的影片同步投影已獨立拆分為 `../LKC_VideoSync/`。)*
