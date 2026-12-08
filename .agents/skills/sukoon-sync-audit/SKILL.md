---
name: sukoon-sync-audit
description: >-
  Audits and debugs Sukoon's Firebase/Firestore sync services (Cloud Sync, CMS
  delta sync, Hijri calendar sync, anonymous telemetry) for Spark-tier quota
  leaks, infinite retry storms, missing backoff, rules drift, and misleading
  error messages. Use whenever modifying any Firestore code or investigating
  sync/update failures.
---

# Sukoon Firestore Sync & Quota Safety Audit

Use this skill whenever touching `src/services/cloudSyncService.ts`, `src/services/cloudSyncMerge.ts`, `src/services/cmsSync.ts`, `src/services/hijriCalendarService.ts`, `src/services/userTelemetry.ts`, `src/services/firebase.ts`, or debugging any Cloud Sync / CMS Update Check error.

## 1. Fast Live Root-Cause Triage (When Sync/Update Fails)

Before guessing client code bugs, verify the live Firestore backend state:

1. **Check Firestore REST status** against a public collection (`featuredCards`) using `VITE_FIREBASE_PROJECT_ID` and `VITE_FIREBASE_API_KEY` from `.env.local`:
   - **HTTP 429 `RESOURCE_EXHAUSTED`**: Spark daily quota (50k reads / 20k writes) is exhausted. Audit all client services immediately for retry loops or unthrottled reads.
   - **HTTP 403 `PERMISSION_DENIED`**: Compare deployed rules (`firebase_get_security_rules`) with local `firestore.rules` and check payload fields against allowlists/range bounds.
   - **HTTP 200**: Backend is healthy; inspect client auth token refresh, timeout handling, or local merge/payload sanitization.
2. **Check Rules Parity & Expression Budget**: Confirm local `firestore.rules` matches deployed rules via Firebase MCP (`firebase_get_security_rules`), and follow `.agents/skills/sukoon-firestore-rules/SKILL.md` if `root-write` returns `permission-denied` on valid payloads (watch for Firestore's 1,000-expression evaluation limit).

## 2. Mandatory Quota & Retry-Storm Audit Checklist

Verify every Firestore caller in `src/services/`:

- **Zero Realtime Listeners**: Only `firebase/firestore/lite` is imported — never `onSnapshot`.
- **Zero Infinite Retry Loops**:
  - In `cloudSyncService.ts`, `finally` MUST ONLY schedule a normal `dirty-flush` when `syncSucceeded && hasPendingLocalChanges()`.
  - On failure, `computeAutoSyncFailureBackoff()` MUST govern retries:
    - `resource-exhausted` → ≥30m persisted pause (`autoSyncPausedUntilMs`), `scheduleAutoRetry: false`.
    - `permission-denied` / `unauthenticated` → ≥60m pause (cleared on re-auth/sign-out), `scheduleAutoRetry: false`.
    - Transient errors → capped exponential backoff (`1m → 2m → 5m → 15m`, max 4 auto-retries), then stop.
  - Both `performCloudSync` AND the 1-read gate (`triggerAutoCloudSync`) MUST record failure backoff and skip execution while paused (`0` Firestore reads while paused).
- **Calm Debouncing & Cooldowns**:
  - `DIRTY_FLUSH_DEBOUNCE_MS` ≥ `60 * 1000` (batch active Quran/Dua/Tasbih/Qaza writes; tab-hide `visibilitychange` flushes pending edits cleanly).
  - `cmsSync.ts` keeps ≥6h success cooldown AND persisted failure/quota backoff (`15m` generic / `30m` on `resource-exhausted`) so reloads and `online` events do not spam 6 parallel `getDocs` queries.
  - `userTelemetry.ts` stays throttled to at most once per local calendar day per device.
- **Manual Retry Always Works**:
  - Manual `"এখনই সিংক করুন"` and `"আপডেট চেক"` (`force: true`) bypass automatic backoff so users can test/retry explicitly.

## 3. Accurate Bangla Error Mapping & Diagnostics

- Never fall through `resource-exhausted`, `permission-denied`, or `unauthenticated` to a generic "check your internet connection" message.
- Map Firebase error `code` explicitly:
  - `resource-exhausted` → clear Bangla server-limit message reassuring the user that offline/local data is safe.
  - `permission-denied` / `unauthenticated` → clear Bangla re-login prompt.
- Log the Firebase error `code` via `console.warn` in production (never PII) so DevTools immediately reveals the exact failure class.

## 4. Verification

1. Ensure `src/services/__tests__/cloudSyncMerge.test.ts` covers `computeAutoSyncFailureBackoff` and sync gate logic.
2. Run `npx vitest run` and `npm run build` (`tsc -b && vite build`).
