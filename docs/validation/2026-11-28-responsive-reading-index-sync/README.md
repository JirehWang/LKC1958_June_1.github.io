# Responsive reading library index sync

## Scope and acceptance

- Add an index sync and load button to the responsive reading section, matching the hymn workflow.
- The button submits only `cal_syncPptResponseIndex` with `kind=response` and the current item number when present.
- The GAS action scans only the responsive reading folder, upserts only response metadata, and does not delete rows or transfer PPTX binaries.
- After sync, the client clears its index promise cache and reloads the section that was active when the user clicked.
- Keep the hymn action and its fixed `kind=hymn` scope unchanged.

## Contract path

`production-editor.js` → `syncPptLibraryIndex()` → `read-api.js sync()` → fixed GAS `doPost` / JSONP action → `_pptLibrarySyncIndex_()` → Supabase `worship_ppt_library_index` → current section reload.

The response action is separate from the hymn action. The GAS helper rejects a `kind` that does not match the action, and uses a response-specific cooldown key.

## Validation record

- SDD: passed; scope and acceptance are recorded above.
- DDD: passed; the action-to-kind invariant and per-kind index boundary are explicit.
- BDD: acceptance behavior is recorded above; automated scenario execution is exempted because the execution policy prohibits adding or running tests unless the user asks for testing.
- TDD: exempted for the same execution-policy reason; existing test files were left unchanged.
- Integration / E2E: not run; the local change does not deploy the Google Apps Script service or connect to the live Drive and Supabase data.
- Source review: passed; the frontend action allowlist, `doPost` and JSONP dispatch paths, action-to-kind validation, per-kind cooldown, and cache invalidation were traced in the changed source.
- Static checks: passed `node --check` for the three frontend files and both GAS files, plus `git diff --check` for tracked changes.
