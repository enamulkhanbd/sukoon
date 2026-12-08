---
name: sukoon-new-feature
description: >-
  End-to-end runbook for designing and implementing a new feature in Sukoon
  (routing, plain editorial UI, Dexie persistence, JSON backup, Gmail Cloud Sync,
  Firestore Security Rules, and tests). Use when adding any new user-facing feature
  or personal tracking module to Sukoon.
---

# Sukoon New Feature Runbook

Follow this exact sequence so new features stay consistent across UI, offline DB, backup, Cloud Sync, and security rules.

## 1. Domain Logic & Unit Tests First
1. Create pure, framework-free domain utilities in `src/utils/<feature>.ts`.
2. Write unit tests in `src/utils/__tests__/<feature>.test.ts` covering edge cases, Bangla formatting (`toBanglaDigits`), and zero/empty states.

## 2. Local Persistence & Backup (`src/db/database.ts`)
1. If adding a new table, bump `SukoonDatabase` to a new `this.version(N).stores(...)` (non-destructive additive schema).
2. Register the table in `PersonalDataTableName` and `attachPersonalSyncHooks()`.
3. Implement atomic `db.transaction('rw', ...)` helpers for writes and undo operations.
4. Update `BackupPayload`, `exportUserData()`, and `importUserData()` so manual offline JSON backups include the new data safely.

## 3. Cloud Sync & Firestore Rules
1. Add sanitizer, cloud payload builder, and deterministic merge logic in `src/services/cloudSyncMerge.ts`.
2. Wire `replace-from-cloud`, smart-merge, and `hasMeaningfulLocalPersonalData` in `src/services/cloudSyncService.ts`.
3. Add merge tests in `src/services/__tests__/cloudSyncMerge.test.ts`.
4. Delegate `firestore.rules` updates to the `firestore-rules-author` subagent following `.agents/skills/sukoon-firestore-rules/SKILL.md` (strict owner-only allowlists, range bounds, backward-compatible optional fields, and staying well under Firestore's 1,000-expression evaluation limit).

## 4. Routing & Plain Editorial UI
1. Add route(s) in `src/router.ts` (`AppRoute`, `parseRoute`, `buildPath`, `hidesBottomNav`) and test in `src/utils/__tests__/router.test.ts`.
2. Build UI components strictly following `DESIGN.md` (plain open editorial layout, zero bordered card clutter, `TopBar`, `useBottomSheet`, `ToastProvider` Undo actions).
3. Wire navigation cleanly in `src/App.tsx`, `HomeView.tsx` (calm read-only summary if shown on Home), `AppMenuDrawer.tsx`, and `StatsDashboard.tsx` if relevant.

## 5. Verification
1. Run `npx vitest run` — all tests must pass.
2. Run `npm run build` (`tsc -b && vite build`) — zero TypeScript or Vite errors.
3. Validate and (if requested) deploy `firestore.rules` via Firebase MCP.
