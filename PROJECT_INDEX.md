# 專案架構與檔案索引

本文件供維護人員快速找到系統入口、功能程式、共用服務、測試與作業文件。索引以 repo 目前的資料夾結構為準；跨系統資料流請搭配 [ARCHITECTURE.md](ARCHITECTURE.md) 與 [docs/SYSTEM_RELATION_GRAPH.md](docs/SYSTEM_RELATION_GRAPH.md) 閱讀。

根目錄目前沒有 `README.md`；維護時可從本索引開始，再進入目標系統的說明文件。

## 依維護工作找檔案

| 要處理的工作 | 從這裡開始 |
|---|---|
| 找使用者看到的頁面 | 到 `apps/<系統>/` 找 `index.html`、該功能的 `.html` 與同名 `.js`。入口網站從根目錄 `admin.html` 開始。 |
| 修改前端功能 | 先找頁面載入的 `script.js`、`app.js`、`attendance.js` 等，再檢查同目錄的 API adapter 與樣式檔。 |
| 找中央 GAS 路由或共用 API | 根目錄 `config.js`；各應用程式也可能有自己的 `api.js`、`config.js` 或 `*-supabase.js`。 |
| 找合併 GAS 後端 | `scratch_gas_sunday/Core.js` 是合併後端的 `doPost` 入口；各業務模組在同目錄。部分系統另有 `.gs` 檔或獨立 GAS 專案，請先看該系統的 `README.md`。 |
| 找快取、Firebase 規則或共用 Firebase 行為 | `firebase/`；系統整合背景見 [ARCHITECTURE.md](ARCHITECTURE.md)。 |
| 找 Supabase 讀寫或同步 | 前端 adapter 多在各系統目錄（例如 `*-supabase.js`）；批次同步與對帳在 `scripts/`。 |
| 找測試與驗證 | 共用測試在 `tests/`；個別系統也可能在自己的目錄放 `*.test.js` 或 `tools/test_*.py`。專案驗證入口列於 `scripts/verify.ps1`。 |
| 找部署排程或自動化 | `.github/workflows/`。 |
| 找維運、診斷或決策紀錄 | `docs/observability/`、`docs/validation/`、`docs/codex/`，以及各系統自己的 `README.md` / `ARCHITECTURE.md`。 |
| 找台語聖經播放器或音訊時間軸工具 | `apps/LKC_TaiwaneseAudioBible/`；先讀該目錄的 `AGENTS.md`、`README.md` 與時間軸 SOP。 |

## Repo 根目錄

```text
.
├── .agents/                    專案專用 agent skills
├── .github/workflows/          GitHub Actions 排程與同步工作
├── apps/                       21 個網頁應用程式，見下方系統索引
├── docs/                       架構圖、操作手冊、設計與驗證紀錄
├── firebase/                   共用 Firebase client、快取、規則與監控程式
├── scratch/                    分析、修補與暫存資料
├── scratch_gas_sunday/         合併 GAS 專案程式與 Apps Script 專案設定
├── scripts/                    同步、遷移、對帳與驗證腳本
├── supabase/                   共用 Supabase 前端設定
├── tests/                      跨系統與共用行為測試
├── tools/                      維護工具（目前含 snapshot.ps1）
├── admin.html                  維護入口頁
├── admin-cache-coordinator.js  管理入口的快取維護協調
├── AGENTS.md                   本 repo 的協作與程式碼導覽規則
├── config.js                   共用 API / GAS 路由設定
├── logs.html                   監控記錄檢視頁
├── service-worker.js           網頁快取與 PWA 支援
├── manifest.json               PWA 網頁資訊
├── .gitignore                  忽略檔案規則
├── ARCHITECTURE.md             跨系統架構與資料流說明
├── DESIGN.md                   設計方向與介面原則
├── project_contract.yml        專案範圍、驗證與維護契約
├── package.json                Node 工具與依賴；目前提供 audit:gas-supabase 指令
├── package-lock.json           Node 依賴鎖定檔
├── robots.txt                  搜尋引擎爬取設定
└── mermaid.md                  Mermaid 圖表筆記
```

`node_modules/`、`.git/` 與本機產生的 `.codegraph/`、`.codebase-memory/` 是依賴、版本資料或導航索引，不是應用程式原始碼。`.env` 是本機設定檔，索引或文件不得抄錄其中的值。

根目錄另外有 `architecture_rollcall.html`、`gradient_portal_demo.html`、`gradient_tags_demo.html` 等架構展示或視覺試作頁，以及 `check_sunday_gas.mjs`、`inspect_templates.mjs` 等一次性檢查腳本。除非正在維護該工具，產品功能通常從 `apps/` 開始找。

## 網頁應用程式索引

每個應用程式的 `index.html` 通常是入口；若目錄內有 `README.md` 或 `ARCHITECTURE.md`，先讀該文件再改動。表格列出最常用的入口與功能檔，資料檔和大量媒體素材不逐一展開。

| 目錄 | 系統用途 | 先找這些檔案 |
|---|---|---|
| `apps/LKC_CarolSinging/` | 報佳音歌詞同步投影（Supabase Realtime） | `index.html`、`host.html`、`karaoke.html`、`slides.js`、`README.md`。 |
| `apps/LKC_ChildrenAttendance/` | 兒童主日出席點名 | `index.html`、`attendance.html` / `attendance.js`、`members.html`、`STATS.html` / `STATS.js`、`api.js`、`config.js`。 |
| `apps/LKC_ChurchBoard/` | 教會週佈告欄（單向唯讀，週一至週日彙整行事曆、事工、敬拜團與小組狀態） | `index.html`、`style.css`、`board-core.js`、`app.js`；單元測試在 `tests/church-board-core.test.js`。 |
| `apps/LKC_ChurchERP/` | 教會幹事的系統入口與 Dashboard | `index.html`、`dashboard.html` / `dashboard.js` / `dashboard.css`。此處主要負責導向其他系統，業務功能仍在各子系統。 |
| `apps/LKC_FloorModel/` | 場地／空間樓層模型檢視頁 | `index.html`。 |
| `apps/LKC_Group/` | 小組點名、名單、統計與管理 | `index.html` / `index.js`、`group.html` / `group.js`、`manage.html` / `manage.js`、`stats.html` / `stats.js`、`Core.gs`、`GroupCore.gs`、`group-supabase.js`。 |
| `apps/LKC_MasterSchedule/` | 教會行事曆、聚會類型與欄位管理 | `calendar.html` / `calendar.js`、`types.html` / `types.js`、`board.html`、`calendar-supabase.js`。 |
| `apps/LKC_MemberStatus/` | 會友、出席、小組與服事狀態的唯讀檢視 | `index.html`、`script.js`、`style.css`；相關前端與後端聚合測試在 `tests/member-status-*.test.js`。 |
| `apps/LKC_MinistrySchedule/` | 事工、小組與團契排班 | `index.html`、`script.js`、`groupboard.html`、`ministry-supabase.js`、`style.css`。 |
| `apps/LKC_NewFamily/` | 新朋友留名、關懷追蹤、結案與分析 | `index.html`、`script.js`、`api-config.js`、`new-family-supabase.js`；介面規範在 `DESIGN.md`。 |
| `apps/LKC_Offering/` | 奉獻資料管理與查詢 | `index.html`、`admin.html`、`search.html`；功能程式在 `js/app.js`、`js/api.js`，樣式在 `css/style.css`。 |
| `apps/LKC_ppt_generator/` | 聖經簡報產生器 | `index.html`、`script.js`、`bible-service.js`、`style.css`。 |
| `apps/LKC_PrayerPPT/` | 禱告會 PPT 產生與投影片排版 | `index.html`、`app.js`、`slide-production.js`、`ppt-export.js`、`template-profiles.js`；相關單元測試與模組同目錄。 |
| `apps/LKC_SpiritualGifts/` | 屬靈恩賜評量問卷、查詢與分類資料庫 | `index.html`、`query.html`、`directory.html`、`config.js`、`data.js`。 |
| `apps/LKC_SundayBulletin/` | 主日週報編輯、資料帶入與 Word 匯出 | `index.html`、`reports.html`、`praise.html`、`steward.html`；前端模組在 `js/`，樣式在 `css/`。 |
| `apps/LKC_SundayserviceAttendance/` | 主日崇拜、主日學及會員大會點名 | `index.html`、`attendance.html` / `attendance.js`、`agm_attendance.html` / `.js`、`members.html`、`STATS.html` / `STATS.js`、`Chart.html`、`attendance-supabase.js`。 |
| `apps/LKC_TaiwaneseAudioBible/` | 台語有聲聖經播放器與時間軸校正 | 前台為 `index.html`、`script.js`、`style.css`；校正工具在 `tools/`，流程說明在 `docs/AUDIO_ALIGNMENT_PIPELINE_SOP.md`。 |
| `apps/LKC_VideoSync/` | 多裝置同步投影（YouTube / WebRTC / PDF 投影片） | `index.html`、`host.html`、`video-sync.js`。 |
| `apps/LKC_WhosCar/` | 車牌辨識與車主查詢 | `index.html`、`ARCHITECTURE.md`；此目錄是小型單頁應用。 |
| `apps/LKC_worship/` | 敬拜團服事表、團員與歌曲管理 | `index.html`、`admin.html`、`worship_songs.html` / `worship_songs.js`、`script.js`、`worship-supabase.js`。 |
| `apps/LKC_WorshipPPT/` | 主日禮拜 PPT 內容組合、預覽與匯出 | 先讀 `ARCHITECTURE.md`；入口為 `index.html` / `app.js`，常改模組包括 `template-profiles.js`、`slide-production.js`、`ppt-export.js`、`read-api.js`、`ppt-library-integration.js`，模板素材在 `templates/`。 |
| `apps/qrcodescanner.github.io/` | 聚會點名 QR Code 掃描器 | `index.html`、`ARCHITECTURE.md`、`README.md`；頁面互動集中在單頁入口。 |

### 點名系統目錄辨識

`LKC_ChildrenAttendance` 與 `LKC_SundayserviceAttendance` 都有點名、會友與統計相關檔名；前者頁面標題指向兒童點名，但其 `ARCHITECTURE.md` 有沿用另一系統名稱的描述。新增或修改點名功能前，請以根目錄 `config.js`、頁面實際載入的檔案及 [docs/SYSTEM_RELATION_GRAPH.md](docs/SYSTEM_RELATION_GRAPH.md) 核對對應的路由與部署，避免只依資料夾名稱判斷。

### 特殊資料目錄

- `apps/LKC_TaiwaneseAudioBible/timestamps/`：播放器時間軸資料；校正、驗收和發布流程看同目錄 `README.md`、`tools/README.md` 與 SOP。
- `apps/LKC_TaiwaneseAudioBible/indices/`、`audio/`、`anchor_templates/`、`anchors_10verse/`、`knowledge/`、`transcript_*.json`：時間軸校正使用的索引、音訊、錨點與文字資料。不要把其中的產物當成播放器 UI 程式碼。
- `apps/LKC_WorshipPPT/templates/`：簡報模板背景與頁面素材；模板行為設定在 `template-profiles.js`。
- `apps/LKC_SundayBulletin/js/`：週報編輯、草稿、匯出、資料來源、讚美與同工交接功能模組。

## 共用服務與後端

| 路徑 | 內容與用途 |
|---|---|
| `config.js` | 前端共用的 GAS Gateway / 系統路由入口；先確認路由 key，再追到對應應用程式或 GAS handler。 |
| `firebase/` | Firebase 初始化、快取讀寫、快取契約、點名暫存、監控紀錄與資料庫規則。從 `firebase/README.md`、`firebase/firebase-cache.js` 或相應 `database.rules.*.json` 開始。 |
| `supabase/` | 共用 Supabase 前端設定；實際資料操作 adapter 分散在 `apps/`，同步工作在 `scripts/`。 |
| `scratch_gas_sunday/` | 合併 Apps Script 專案的**唯讀測試鏡像**（詳見 `scratch_gas_sunday/MIRROR_SOURCE.md`）；唯一修改與部署來源為 `D:\program\LKC\主日出席_測試版\`，部署確認後執行 `D:\program\LKC\sync-sunday-gas-mirror.ps1` 單向同步（另從 `週報管理系統\` 同步 `PraiseSongs.js` 供合約測試）。 |
| `apps/LKC_Group/*.gs` | 小組系統相關 Apps Script 原始檔；前端與後端同在此應用程式資料夾。 |
| `scripts/` | GAS/Supabase 同步、資料修補、索引同步、對帳與維護腳本。根目錄 `package.json` 的 `audit:gas-supabase` 會執行 `scripts/reconcile-gas-supabase.js`。 |
| `.github/workflows/` | `ci-verify.yml`（Push/PR 語法與合約測試）、`reconcile-gas-supabase.yml`、`sync-worship-ppt-library.yml`、`keep-supabase-warm.yml`（fail-fast）、`cleanup-observability-logs.yml` 等自動化工作。 |

## 文件、測試與維運

- `ARCHITECTURE.md`：整體系統、共用服務和資料流；各 app 的同名文件說明該系統內部結構。
- `docs/SYSTEM_RELATION_GRAPH.md`、`docs/system-code-relationship-map.html`：子系統、程式檔與外部資料服務的關係圖。
- `docs/observability/`：診斷方式與維運手冊。
- `docs/validation/`：依日期與功能保存的驗證證據或修正記錄。
- `docs/superpowers/specs/`、`docs/superpowers/plans/`：設計規格與實作計畫；它們是歷史工作紀錄，修改前先確認是否仍適用。
- `docs/codex/project_journal.md`：專案維護日誌。
- `tests/`：跨系統 API 契約、快取、點名、週報、PPT 與同步流程測試；新增行為時找同功能名稱的測試。
- `apps/LKC_WorshipPPT/*.test.js`、`apps/LKC_TaiwaneseAudioBible/tools/test_*.py`：各自應用程式的本地測試。
- `scripts/verify.ps1`：`project_contract.yml` 指定的專案驗證入口。`package.json` 目前沒有通用 `test` script。

## 檔案搜尋速查

在 repo 根目錄執行：

```bash
# 列出 repo 目前可見的檔案（包含隱藏項目與尚未追蹤的檔案）
rg --files --hidden -g '!node_modules/**' -g '!.git/**' -g '!.codegraph/**' -g '!.codebase-memory/**'

# 只列出某一個系統的檔案
rg --files apps/LKC_SundayserviceAttendance

# 依 API action、函式或畫面文字找實作
rg -n "actionName|functionName|畫面文字" apps firebase scripts scratch_gas_sunday

# 按功能找測試
rg --files tests apps | rg "attendance|bulletin|worship"
```

若頁面、adapter、GAS 和快取都有同一個 action，先由頁面事件追到 API adapter，再沿根目錄 `config.js` 的路由追到 GAS handler；跨系統相依可搭配 `docs/SYSTEM_RELATION_GRAPH.md`。新增或移動主要資料夾時，請一併更新本索引的系統用途、入口檔與搜尋線索。
