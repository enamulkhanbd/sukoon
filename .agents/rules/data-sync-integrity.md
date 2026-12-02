# Sukoon Data, Backup & Cloud Sync Integrity Rules

Apply these rules whenever modifying `src/db/database.ts`, `src/services/cloudSync*.ts`, `src/utils/stats.ts`, or `firestore.rules`:

1. **4-Point Personal Data Checklist (Mandatory for Any New/Changed Personal Field):**
   - **Dexie (`src/db/database.ts`):** Add/update table in a new `this.version(N)` (never mutate past versions), add table name to `PersonalDataTableName`, and register it in `attachPersonalSyncHooks()`. Use atomic `db.transaction('rw', ...)` for multi-table updates.
   - **Local JSON Backup (`src/db/database.ts`):** Include the field/table in `BackupPayload`, `exportUserData()`, and sanitized restoration in `importUserData()`.
   - **Cloud Sync (`src/services/cloudSyncMerge.ts` & `src/services/cloudSyncService.ts`):**
     - Add sanitizer + deterministic merge function (last-write-wins or commutative max-merge).
     - Update `hasMeaningfulLocalPersonalData()`, `replace-from-cloud` mode (clear + restore), smart-merge mode (read + merge + write inside `runWithoutPersonalSyncHooks`), and `rootPayload` / subcollection upload payloads.
     - Always pass payloads through `stripUndefinedDeep()` before Firestore writes.
   - **Firestore Security Rules (`firestore.rules`):**
     - Delegate ALL `firestore.rules` edits to the `firestore-rules-author` subagent.
     - Keep new fields optional on existing docs for backward compatibility with older clients.
     - Validate with `firebase_validate_security_rules` and deploy when authorized.
2. **Islamic Day Key Consistency:**
   - All daily history records (`readingHistory`) MUST key off Maghrib-to-Maghrib `islamicDayKey` (`getTodayDateKey()` / `clock.islamicDayKey`), never raw UTC date strings.
3. **Unit Tests Required:**
   - Add/update tests in `src/services/__tests__/cloudSyncMerge.test.ts` and domain unit tests whenever merge or calculation logic changes.
