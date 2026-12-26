# LKC Video Sync（多裝置同步投影）

通用的多裝置即時同步投影工具，部署於 GitHub Pages（`apps/LKC_VideoSync/`）。不依賴資料庫與後端伺服器，透過 Supabase Realtime WebSocket 頻道即時同步，支援 **YouTube 影片**、**本機影片／分頁螢幕分享（WebRTC）** 與 **投影片同步（PDF / 多張圖片）**。

## 頁面入口

- `./index.html`：觀眾觀看頁（**無主控台入口**；使用主控複製的 `#pk=` 安全連結後，僅接受該主控簽章的有效指令）
- `./host.html`：主控台（YouTube 影片、本機影片／分頁螢幕分享、投影片同步三合一；可自訂 `?room=代碼` 與一鍵「更換金鑰」作廢舊連結；電腦版 Chrome / Edge 可透過 `getDisplayMedia` 直接分享 IG / FB / Threads / Canva 分頁畫面與音訊，預覽區自動靜音避免回音）

## 同步延遲與安全性設計

- **延遲校正（NTP-style RTT + 同步起播緩衝）**：
  - 觀眾連線時發送 `sync_ping` / `sync_pong` 量測 RTT 與主控時鐘偏移（取最低 RTT 樣本），自動扣除單程網路延遲。
  - YouTube 播放與重頭預設啟用 **450ms 同步起播緩衝**（主控與觀眾依 `startAtHostMs` 同時啟動），並將自動對齊閾值收斂至 0.45 秒（含 2.5 秒防抖冷卻）。
  - *現場聲學提醒*：同一實體空間多台手機同時開喇叭外放仍可能因喇叭緩衝與聲速差產生回音，建議現場由主音響發聲、手機靜音觀看畫面，或戴耳機收聽。
- **主控權限防護（ECDSA P-256 數位簽章）**：
  - 觀眾頁已完全移除「主控台」連結。
  - 每台進入 `host.html` 的裝置皆獨立產生一組專屬 ECDSA P-256 金鑰（私鑰僅存於該裝置 `localStorage`），每則 `video_state`、`slide_chunk`、`sync_pong` 與 `rtc_signal` 皆附加數位簽章。
  - **退出 30 分鐘自動清除快取**：網頁退出／切至背景（`pagehide`、`beforeunload`、`visibilitychange`）超過 30 分鐘後，金鑰與本機暫存投影片即自動從 `localStorage` / `IndexedDB` 移除；下次開啟或切回時會配發全新金鑰並提示重新分享新連結（開啟使用中每分鐘刷新活躍時間，聚會中不會逾期）。
  - **房間保留與強制結束機制**：
    - 空房間（無觀眾）退出後僅保留 3 分鐘避免誤搶；**若仍有同一場次的觀眾掛在房間上（比對 `pkTag`），則不受 3 分鐘限制**，新開主控透過大廳保留與被動 Presence 探測會自動跳過該房間，原主控在 30 分鐘內可無縫重返。
    - 主控可點擊**「結束房間」**並確認，透過簽章 `room_lifecycle`（`room_end`）強制所有觀眾離線、立即清除快取並釋出房間；若主控離開超過 30 分鐘未返回，觀眾端與大廳保留都會自動釋出該房間。
  - **30 分鐘內誤關還原**：若主控不小心退出並在 30 分鐘內重新開啟 `host.html`，會自動保留原金鑰、原場次、原分頁、YouTube 網址，以及透過 **`IndexedDB` 暫存的完整 PDF／圖檔投影片與退出前的頁碼**，觀眾端不需重新分享連結即可繼續同步（影片本身不強制回復播放時間軸）。
  - 主控複製的觀看連結自動帶入 `#pk=<公鑰>`；觀眾端在密碼學層級驗證簽章，即使他人自行開啟 `host.html` 或偽造 WebSocket 封包也無法控制觀眾畫面。
  - *(進階說明：若未來需要「特定帳號才能登入打開 `host.html`」，可再接入 Supabase Auth 帳號登入與 Realtime Channel 授權。)*
- **即時頻道與 10 組自動分配**（`video-sync.js`）：預設提供 `room-1`～`room-10` 共 10 組獨立頻道（`lkc-video-sync-room-N`），模組內共用單一 Supabase Realtime WebSocket 單例連線（`getSharedSupabaseClient`），搭配僅主控端連線的輕量 Presence 大廳頻道（`lkc-video-sync-lobby`）與並行單房間被動探測（`probeRoomOccupancy`）自動偵測空閒場次；新開 `host.html` 會自動跳到下一個未被使用的 room（並寫入網址避免重整換房），也可使用自訂 `?room=代碼`。觀眾端只會連到指定 room，不增加額外大廳流量。
- **投影片同步**：瀏覽器本機優先以 WebP 壓縮圖片（不支援自動退回 JPEG，透過 `pdf.js` 逐頁轉換 PDF），以 48 KB / 80ms 分塊廣播（`slide_chunk`，Realtime `eventsPerSecond: 15`），並具備：主控翻頁取消舊預載（`cancelSlideSends`）、觀眾進房廣播 350ms 合併防抖、接收端驗簽前快取跳過（`shouldSkipSlideChunk`）、投影主容器三步驟接收進度條、防閃爍去重、背景預載下一頁、`chunkBuffers` 30 秒逾時清理、觀眾端觸控左右滑動翻頁、輕量 IndexedDB 重整快取與 `request_slide` 退避補傳；`.pptx` 檔案請先另存為 PDF 或匯出 PNG 後拖曳上傳。
- **分享與防誤觸**：主控端提供本機生成 QR Code 彈窗（不將連結傳送至第三方伺服器）供手機直接掃描加入；「更換金鑰」與「結束房間」皆設有二次確認列避免誤觸。
- **全螢幕恢復**：主控投影片與觀眾觀看頁在進入全螢幕時要求 `navigationUI: 'hide'`；若切出瀏覽器再返回時系統列／工作列重新出現或全螢幕中斷，畫面會顯示單鍵**「↻ 恢復完整全螢幕」**，一鍵完成重設。
