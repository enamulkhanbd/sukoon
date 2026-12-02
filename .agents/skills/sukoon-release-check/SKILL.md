---
name: sukoon-release-check
description: >-
  Runs Sukoon's pre-release production readiness audit covering unit tests,
  TypeScript + Vite PWA build, offline JSON backup parity, Cloud Sync / Firestore
  rules alignment, and deployment status. Use when the user asks if the app is
  production-ready or before releasing a feature.
---

# Sukoon Release Readiness Check

Execute these checks in order and report a concise status table:

1. **Automated Tests:**
   - Run `npx vitest run` and confirm 100% pass rate.
2. **TypeScript & Production PWA Build:**
   - Run `npm run build` (`tsc -b && vite build`) and confirm zero errors plus PWA service worker precache generation (`dist/sw.js`).
3. **Data & Sync Parity Check:**
   - Verify every table in `PersonalDataTableName` (`src/db/database.ts`) is covered in:
     - `attachPersonalSyncHooks()`
     - `exportUserData()` & `importUserData()`
     - `cloudSyncService.ts` (`replace-from-cloud` + smart-merge)
     - `firestore.rules` (strict allowlist + range bounds)
4. **Firestore Security Rules Check:**
   - Validate `firestore.rules` via `firebase_validate_security_rules`.
   - If `firestore.rules` changed since the last deploy, confirm deployment status via Firebase MCP (`firebase_deploy` + `firebase_deploy_status`).
5. **Design & CSS Pitfall Scan:**
   - Check changed `src/components/*.tsx` for `divide-y` bugs, unintended heavy card borders, or hardcoded theme colors.
