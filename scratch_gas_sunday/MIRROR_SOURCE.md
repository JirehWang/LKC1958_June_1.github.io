# Read-Only GAS Test Mirror

這個目錄**不是部署來源**，也不會被前端網頁載入。它只作為前端 Repo 的合約測試與 CI 快照。

## 單一真實來源（Single Source of Truth）

- 合併主 GAS（44 檔）：`D:\program\LKC\主日出席_測試版\`
- 週報讚美歌曲（`PraiseSongs.js`，供 `tests/praise-gas-contract.test.js` 使用）：`D:\program\LKC\週報管理系統\PraiseSongs.js`

## 維護規則

1. 所有主 GAS 修改與 `clasp push`／部署，**一律只在 `D:\program\LKC\主日出席_測試版\` 進行**。
2. 部署確認無誤後，執行單向同步腳本更新本目錄：

```powershell
# 預覽差異
powershell -ExecutionPolicy Bypass -File "D:\program\LKC\sync-sunday-gas-mirror.ps1" -DryRun

# 執行單向同步
powershell -ExecutionPolicy Bypass -File "D:\program\LKC\sync-sunday-gas-mirror.ps1"

# 僅檢查是否漂移（漂移回傳 exit code 1）
powershell -ExecutionPolicy Bypass -File "D:\program\LKC\sync-sunday-gas-mirror.ps1" -VerifyOnly
```

3. **不要直接修改本目錄中的 `.js`／`.html`／`.json` 檔案**，否則下次單向同步會覆蓋。
