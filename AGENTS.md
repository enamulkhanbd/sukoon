# Sukoon — Project Agent Guide

Sukoon is a calm, offline-first, Bangla-first Islamic PWA (Quran, Duas, Routines, Tazkiyah, Qaza Namaz, Fasting/Prayer times, and Amal Statistics) built with **React + TypeScript + Vite + Tailwind CSS v4 + Dexie (IndexedDB) + Firebase Firestore**.

## Core Architecture Map

- **Entry & Routing:** `src/App.tsx`, `src/router.ts` (History API routes: `/`, `/surahs`, `/duas`, `/routines`, `/routines/qaza`, `/qaza`, `/tazkiyah`, `/ramadan`, `/profile`, `/settings`, `/admin`)
- **Local Database (Offline-First):** `src/db/database.ts` (Dexie `SukoonQuranDB`, currently `version(6)`)
  - Includes personal tables (`routines`, `routineProgress`, `globalLastRead`, `readingHistory`, `settings`, `customDuas`, `qazaProfile`) + CMS cache tables (`remote*`, `cachedSurahs`).
  - Also owns local JSON backup/restore: `exportUserData()` and `importUserData()`.
- **Personal Cloud Sync (Optional Gmail):** `src/services/cloudSyncService.ts` + `src/services/cloudSyncMerge.ts`
  - Syncs strictly owner-isolated user data under `/userSync/{uid}` and subcollections (`customDuas`, `routines`, `readingHistory`).
- **Firestore Security Rules:** `firestore.rules`
  - Strictly validates every field via allowlists and range bounds. **Always delegate `firestore.rules` edits to the `firestore-rules-author` subagent.**
- **Islamic Day Boundary:** `src/hooks/useIslamicClock.ts` & `src/utils/islamicTime.ts`
  - Daily logs (`readingHistory`, routines, Qaza) use **Maghrib-to-Maghrib** `islamicDayKey` (`YYYY-MM-DD`).
- **Design System:** See `DESIGN.md` (Single Source of Truth).

## Non-Negotiable Project Invariants

1. **Plain Open Editorial UI (Zero Heavy Cards):**
   - Never wrap sections or list items in heavy bordered card boxes (`rounded-2xl border` / `rounded-3xl border`) unless it is an explicit modal/bottom sheet.
   - Follow `DESIGN.md` strictly: open canvas, hairline `1px` dividers, slim `3px` progress bars, and soft pills.
2. **Never Use `divide-y` with Inline `borderColor`:**
   - Tailwind's `divide-y` sets `border-top-color: currentColor` on children and does NOT inherit an inline `style={{ borderColor: 'var(--border-subtle)' }}` from the parent. Always use explicit `borderTop` on child rows or `<div className="h-px" style={{ backgroundColor: 'var(--border-subtle)' }} />`.
3. **Bangla-First & Theme-Aware:**
   - All user-facing UI text is natural Bangla; format all displayed numbers with `toBanglaDigits()` (`src/utils/formatters.ts`).
   - Never hardcode light/dark hex colors for surfaces, text, or borders — use CSS tokens from `src/index.css` (`--bg-page`, `--bg-surface`, `--bg-elevated`, `--border-subtle`, `--text-primary`, `--text-secondary`, `--text-muted`, `--accent`, `--accent-soft`, `--accent-text`, `--gold`, `--danger`).
4. **4-Point Personal Data Sync Invariant:**
   - Whenever adding or modifying personal user data, update ALL FOUR layers together:
     1. Dexie schema (`src/db/database.ts`) + `PersonalDataTableName` + `attachPersonalSyncHooks()`
     2. Local JSON backup (`exportUserData()` & `importUserData()` in `src/db/database.ts`)
     3. Cloud Sync (`src/services/cloudSyncMerge.ts` + `src/services/cloudSyncService.ts`, including `replace-from-cloud` & `hasMeaningfulLocalPersonalData`)
     4. `firestore.rules` (via `firestore-rules-author` subagent, following `.agents/skills/sukoon-firestore-rules/SKILL.md` so `/userSync/{uid}` stays well under Firestore's 1,000-expression evaluation limit) + validate/deploy via Firebase MCP.
5. **Firestore Quota Safety, Backoff & Accurate Sync Errors (Spark-Tier Safe):**
   - Never add `onSnapshot` realtime listeners or unconditional retry loops in `catch`/`finally` blocks (e.g., never reschedule `dirty-flush` after a failed sync without bounded backoff).
   - Every automatic Firestore reader/writer (`cloudSyncService.ts`, `cmsSync.ts`, `hijriCalendarService.ts`, `userTelemetry.ts`) MUST enforce cooldowns, calm debouncing (≥60s for dirty-flush), and **persisted failure/quota backoff** (≥30m pause with zero auto-retries on `resource-exhausted`, pause on `permission-denied`/`unauthenticated`, capped exponential backoff on transient failures). Manual sync buttons must still allow explicit user retry.
   - Never blame the user's internet connection for `resource-exhausted` (HTTP 429) or auth/rules errors — map `resource-exhausted`, `permission-denied`, and `unauthenticated` to distinct, accurate Bangla messages and log the Firebase error `code` via `console.warn` in production.
   - Whenever modifying any Firestore/sync/telemetry service or debugging sync failures, follow `.agents/skills/sukoon-sync-audit/SKILL.md`.
6. **Verification Before Done:**
   - Always run `npx vitest run` and `npm run build` (`tsc -b && vite build`) after code changes.
