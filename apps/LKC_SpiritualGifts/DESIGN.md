# DESIGN.md — LKC 屬靈恩賜評量系統

## Design Summary
- **Product**: 林口教會屬靈恩賜評量系統（含問卷作答 `index.html`、個人查詢 `query.html`、獨立恩賜分類資料庫 `directory.html`）。
- **UI Intent Mode**: Operational / Daily-Use UI（日常牧養與會友使用工具）× Warm Editorial Luxury（呼應 `admin.html` 的溫潤米白石材底色、深松墨綠與禮儀金點綴）。
- **Atmosphere**: 安靜、莊重、清晰易讀、帶有紙感微紋理與細線幾何水墨／聖光十字線條浮水印的現代教會編輯風介面。
- **Anti-Patterns (Do Not Use)**:
  - 不使用紫色／霓虹藍 AI 漸層。
  - 不使用純黑背景、高飽和刺眼色塊或厚重純黑陰影。
  - 不在問卷頁／查詢頁顯示內部技術標籤（如「GitHub Pages 前端」、「自動暫存草稿」）或 `directory.html` 入口連結。
  - 不以原生作業系統 Emoji 作為主要 UI 圖示（統一使用 `1.6px` 細線 SVG 圖示）。
  - 不在捲動容器上使用大面積 `backdrop-filter`（僅保留於 sticky 進度條／原生 `<dialog>` 遮罩）。

## User Goals and Key Tasks
1. **填寫問卷（`index.html`）**：手機與桌機皆能無壓完成 115 題（5 頁 × 23 題）、自動續填、漏題定位、送出寫入試算表並立即判讀前三名與事工配對。
2. **查詢歷次結果（`query.html`）**：輸入本名（純中文模糊比對）即可依完整日期時間切換歷次紀錄、檢視 23 項分數與複製分享連結。
3. **恩賜分類資料庫（`directory.html`）**：牧者與同工依 23 項恩賜或 7 大事工分類檢視前三高（含並列）成員，支援搜尋、名次切換、複製名單與匯出 CSV。

## Brand Voice
- 溫和、清楚、直接；避免浮誇行銷語與驚嘆號堆疊。
- 錯誤與空白狀態提供明確原因與下一步動作，不使用 `window.alert()`。

## Color Tokens（Palette Contract — 承襲 `admin.html` 系統色系）
| Role | Token | Value | Notes |
|---|---|---|---|
| Canvas Background | `--bg-canvas` | `#f4f3ee` | 溫潤米灰石材底，搭配極淡噪點紋理 |
| Surface Solid | `--surface` | `#ffffff` | 主要卡片表面 |
| Surface Soft | `--surface-soft` | `#efeee8` | 次要底色、輸入框、標籤底 |
| Surface Mist | `--surface-mist` | `#e7f0ec` | 淡淡松綠高光底 |
| Surface Gold Soft | `--gold-soft` | `rgba(197, 155, 39, 0.12)` | 第一名／配對命中高光 |
| Ink Primary | `--ink` | `#10201a` | 高對比深松炭黑（contrast > 13:1 on white） |
| Ink Secondary | `--ink-secondary` | `#3d5249` | 內文次階 |
| Ink Muted | `--ink-muted` | `#5a6d65` | 輔助說明（contrast >= 5.1:1 on white / canvas） |
| Brand Obsidian | `--brand-obsidian` | `#042f24` | Hero 深層底色 |
| Brand Deep | `--brand-deep` | `#064e3b` | 主要按鈕與重點標題 |
| Brand Primary | `--brand` | `#1e6b58` | 互動選取態、進度條、焦點邊框 |
| Brand Bright | `--brand-light` | `#3a8c77` | Hover／輔助漸層 |
| Accent Gold | `--gold` | `#b58923` | 第一名徽章、細金飾線（單一強調色） |
| Border Subtle | `--border` | `rgba(16, 32, 26, 0.10)` | 細緻邊框 |
| Border Strong | `--border-strong` | `rgba(6, 78, 59, 0.30)` | Focus／選取強調 |
| Semantic Success | `--ok` / `--ok-bg` | `#165f44` / `#e8f5ee` | 寫入成功 |
| Semantic Warning | `--warn` / `--warn-bg` | `#7a5310` / `#fbf4e4` | 進行中／提醒 |
| Semantic Danger | `--danger` / `--danger-bg` | `#9f2c2c` / `#fdeeee` | 漏題／錯誤 |

## Typography
- **Display / Headings**: `"Noto Serif TC", Georgia, serif`（weight `600–700`, tight tracking `-0.01em`–`0.02em`, `text-wrap: balance`）
- **Body / UI**: `"Plus Jakarta Sans", "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif`（base `15px`, line-height `1.62`）
- **Tabular Numbers**: 所有分數、題號、百分比、統計數字、日期時間一律套用 `font-variant-numeric: tabular-nums`。

## Spacing, Radius & Elevation
- **Scale**: `4 / 8 / 12 / 16 / 20 / 24 / 32 / 40px`
- **Concentric Radius (Double-Bezel)**: 外殼 `--radius-xl: 22px`、主卡片 `--radius-lg: 18px`、子區塊 `--radius-md: 14px`、按鈕／輸入框 `--radius-sm: 10px`、徽章 `--radius-pill: 999px`
- **Tinted Elevation**: 以松墨色調微陰影（`rgba(4, 47, 36, ...)`）取代純黑陰影，搭配極細邊框建立清晰層次。

## Information and Interaction Model
- **Components & States**: 每一頁都實作 **Loading (Skeleton)**、**Empty**、**Error (Inline Alert + 重試)**、**Submitting (Disabled 防連點)**。
- **Native `<dialog>`**: 恩賜詳情與確認操作（清除草稿／重新填寫）統一採用原生 `<dialog>`（`showModal()`、`::backdrop`、`overscroll-behavior: contain`、點背景或 `Esc` 關閉），不使用 `window.alert()` / `window.confirm()`。
- **Mobile Compact Sticky Progress**: 問卷捲動進入作答區時，手機版自動收合 sticky 進度島（保留頁碼、百分比、精簡細線進度條與單行頁籤），並標示 `partial` 未答完頁籤與未填姓名提醒。
- **Signature Motions (僅 2 種，支援 `prefers-reduced-motion`)**:
  1. 頁面主區柔和進場（`transform + opacity` 260ms `cubic-bezier(0.22, 1, 0.36, 1)`）。
  2. 卡片與按鈕細緻回饋（hover 微浮 `-2px`、active 按壓 `scale(0.98)`）。

## Responsive Rules
- **Mobile (`< 640px`)**: 單欄流暢堆疊、按鈕與選項觸控區 `>= 48px`、最小輔助字級 `>= 12px`、搜尋列獨佔一行、操作鈕等寬並排、`min-height: 100dvh`。
- **Tablet / Desktop (`>= 640px`)**:
  - `index.html` / `query.html`：`max-width: 860px` 居中閱讀寬度，問卷 4 欄選項一字排開。
  - `directory.html`：`max-width: 1120px` 寬版工作台，頂部 3 格 Bento 統計卡 + 多欄恩賜矩陣網格。

## Accessibility Rules
- 提供 `skip-to-content` 連結、語意標籤（`<header>`, `<main>`, `<section>`, `<dialog>`）、可見 `:focus-visible` 外框、對比度 `>= 4.5:1`、以及 `prefers-reduced-motion: reduce`。

## UX Success Checks
- 390px 手機寬度零水平溢位、零文字截斷、按鈕與下拉選單易讀好點。
- 1280px 桌機寬度構圖大氣協調、閱讀行寬節制、視覺層次明確。
- 所有互動功能（送出防重複、草稿暫存、中文模糊比對、歷次時間切換、名次篩選、複製／CSV 匯出）完整保留。
