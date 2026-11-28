# GAS shared token centralization

## Status

The central Gateway is deployed with `GAS_SHARED_TOKEN` in its Script Properties. The active calendar deployment is v53 and the merged Main GAS deployment is v99. Read-only requests through the Gateway succeed for both systems. The public front-end `config.js` is now routed through the Gateway and no longer sends the shared token. Both Ministry entry pages now use cache version `20261128_gateway_v4` for this config; their existing test route key is preserved. Token rotation remains deferred as requested.

## Scope and design

- Browser clients call the central GAS gateway without the shared token.
- The gateway reads `GAS_SHARED_TOKEN` from its Script Properties and injects it only for allowlisted routes that use this shared credential.
- The vehicle lookup route remains tokenless. Existing system-specific codes, passwords, and role checks remain in their owning backends.
- Backend validators call the gateway verifier. Separate credentials such as the sync-ledger token and the PPT Library token keep their existing ownership.
- The shared token was present in public repository history. Removing it from the current working tree does not invalidate that history.

## Acceptance criteria

1. No shared-token value or assignment remains in current front-end files.
2. Every front-end route key resolves to an allowlisted gateway route.
3. Unknown gateway route keys fail closed; transport errors do not return upstream error text.
4. The gateway adds the shared token only for routes that require it.
5. Target GAS projects fail closed when central token verification fails and preserve their existing domain-level permission checks.

## Validation evidence

- Current-worktree scan found no remaining copy of the leaked shared-token value outside the explicitly deprecated test project.
- No `SECRET_TOKEN` or `AUTH_TOKEN` string assignments were found in the scanned current sources.
- A dry-run executed the local gateway code for all 23 route keys and both GET/POST paths. All 21 root front-end keys matched; the two remaining routes are used by the standalone Sunday Bulletin app. The 23 keys map to nine GAS deployments.
- The dry-run confirmed token injection only on shared-token routes, no token on vehicle lookup, rejection of an inherited/unknown route key, and generic upstream errors without token text.
- The Worship PPT bulletin loader now resolves the Sunday Bulletin route through `getGASProxyUrl` instead of calling a deployment URL directly.
- Gateway v4 is active. Read-only requests through its proxy to both target systems succeeded, confirming the deployed proxy code is serving the routes.
- The deployed Gateway accepted requests with no shared token in the browser request body and routed `LKC_MasterSchedule` → `cal_getTypes` (HTTP 200, success, 4 types) and `LKC_MinistrySchedule` → `ministry_getGroups` (HTTP 200, 37 groups).
- Calendar deployment v52 initially exposed that its explicit manifest listed only `script.external_request`, which prevented `SpreadsheetApp.openById`. The manifest was restored to v51's automatic scope detection and redeployed as v53; the same read-only calendar request then succeeded. The web app remains `USER_DEPLOYING` / `ANYONE_ANONYMOUS`.
- Main GAS v99 preserves its existing explicit scopes and newer remote-only features; only Gateway token validation was patched into the current remote source.
- JavaScript/GAS syntax parsing passed for 46 files. Automated unit, integration, and browser tests were not run.

## Required deployment steps

1. **Complete:** `GAS_SHARED_TOKEN` is stored in `sync_controller_gas` Script Properties; the successful routed requests confirm Gateway injection and target verification.
2. **Complete:** Gateway v4 is active; Calendar v53 and merged Main GAS v99 are deployed to their existing production deployment IDs.
3. **Complete:** the public `config.js` routes allowlisted browser calls through the Gateway; it no longer defines or sends the shared token. Calendar and Ministry use their existing route keys.
4. **Deferred:** rotate the compromised token when ready. Because the Gateway preserves the existing public access model for actions guarded only by this token, rotation alone will not restrict those actions; stronger restrictions require backend user or role authorization.

## Coverage limits

The scan covered the website repository, active GAS source folders, and the identified archive. It excluded the project explicitly marked deprecated in its local README. The live Gateway route proxy and token injection were verified through the Calendar and Ministry read-only actions. Public Git history remains exposed; the existing token remains active until rotated.

