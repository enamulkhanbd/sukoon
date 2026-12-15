# Sukoon main branch audit

- Audit target: `main`
- Commit: `0ba99fbc278e6301cc5639d7839d97dba3b962e3`
- Audit date: 2026-12-15
- Scope: public routes/pages, settings placement, UI density, destructive actions, local backup/restore, personal Cloud Sync, CMS content sync, and anonymous telemetry

## Executive summary

The app has a clear, calm content structure and most personal features are in the expected place. The strongest areas are Bangla-first navigation, Islamic-day handling, local IndexedDB persistence, and the quota/backoff design for Firestore sync.

The main issues to address are:

1. Two destructive routine actions mutate data immediately without confirmation.
2. JSON restore replaces all personal tables without a confirmation, preview, or automatic safety backup.
3. Cloud Sync is implemented well for reliability, but its status and controls are in the menu rather than the Settings page.
4. Anonymous telemetry is sent without an obvious user-facing privacy control or opt-out.
5. Some non-modal cards use heavy surfaces and several cards may be simplified to open editorial rows.

No page appears to contain a clearly unnecessary major feature. The existing prayer, fasting, Qaza, routines, Dua, Quran, Tazkiyah, and Asma sections serve distinct purposes.

## Route and page audit

| Page or route | Present content | Placement assessment | Recommendation |
| --- | --- | --- | --- |
| `/` Home | Featured card, last read, today's Amal, prayer/fasting summaries, today's routines, daily Tazkiyah, daily Asma | Good overview. Content density is high but useful. | Keep. Make the featured card dismissible with clear action; preserve only high-frequency widgets. |
| `/surahs` | Surah list, 30-paras, 604 pages, search, offline status | Well placed under Quran. | Keep. Add a short filter for "অফলাইনে আছে" if offline usage grows. |
| `/surah/:id` and `/page/:page` | Reader, translation/transliteration/auto-scroll, Tasbih sheet | Reader features are appropriate. | Keep. Page and Surah readers should share the same reader settings. |
| `/duas` and `/duas/chapter/:id` | Dua chapters and built-in Dua collection | Chapters are well organized. | Keep. The chapter extras should remain because they are context-specific, not unrelated options. |
| `/duas/custom` | Personal/custom Dua creation and search | Correct. | Keep. Consider export/import of custom Duas separately. |
| `/routines` | Routine templates, custom routines, ordering, progress | Correct. | Keep. Reset/delete need confirmation and Undo. |
| `/routines/qaza` | Qaza route/tab entry | Relevant to Routines. | Keep. It could remain a direct route to `/qaza` to reduce duplicate navigation, but duplication is minor. |
| `/routines/:id` | Routine detail and item navigation | Correct. | Keep. Add a read-only summary before starting the routine. |
| `/profile` or `/stats` | Daily reading goal, streak, heatmap, weekly/monthly/yearly stats | Correct and distinct from settings. | Keep. Rename `প্রোফাইল` to `আমার আমল` in navigation only if the team wants a more action-oriented label; current label is acceptable. |
| `/qaza` | Setup, remaining counts, daily log, waqts, Fiqh, reset | Correct. | Keep. The emergency Fiqh and reset controls are important, not extra. |
| `/ramadan` | Monthly Ramadan/fasting schedule | Correct. | Keep. It is distinct from daily prayer times. |
| `/prayers` | Five waqts, Nafl, prohibited times | Correct. | Keep. Optional Adhan is not present; do not add until notification behavior is defined. |
| `/tazkiyah` | Virtues, sins, saved items | Correct. | Keep. Good use of tabs. |
| `/asma` | All names, memorized, saved | Correct. | Keep. |
| `/settings` | Theme, color mode, glass, font size, wake lock, auto-scroll, location/prayer settings, offline Quran, CMS update, JSON backup, PWA install | Mostly correct. | Add Cloud Sync status/control and privacy/telemetry opt-out here. Consider moving "PWA install" to a banner only when installation is available. |
| `/admin/*` | CMS administration for Dua, Surah, routine, featured, Tazkiyah, Hijri | Correct as a restricted area. | Keep but make English labels consistently Bangla. |

## Settings page audit

### Items that belong in Settings

- Light/dark mode
- Paper/Olive/Sky theme
- Glass effect
- Reading font size
- Wake lock while reading
- Auto-scroll speed
- Location and calculation method
- Hijri date offset
- 12/24-hour format
- Offline Quran download
- Manual CMS content update
- JSON export/import
- PWA install

These options are genuinely settings and are organized in sensible sections.

### Items missing or misplaced

1. **Cloud Sync needs a dedicated Settings section.** It currently exists in `AppMenuDrawer.tsx`; the Settings page only contains CMS content update. Gmail personal sync is a major data option and should have a state block in Settings: connected account, last sync, sync error, manual sync, logout, and data scope.

2. **Privacy/anonymous telemetry needs an opt-out.** `userTelemetry.ts` updates anonymous installation data. It can be reasonable for a PWA, but the UI gives no discovery or control. Add "আনুমানিক অ্যাপ উন্নয়ন ডেটা" with a default/recommended choice and clear Bangla explanation.

3. **Import needs safety UX.** It currently performs a full replace, but the UI has no warning before selecting the file and no confirmation after parsing. Add:
   - file summary: routines, history days, custom Duas, settings, Qaza profile
   - choose "replace" or "merge"
   - a confirmation dialog
   - automatic backup of current IndexedDB data before restore

4. **Cloud Sync status should distinguish "local-only", "Gmail connected", "syncing", and "paused by server limit".** The existing menu uses a shorter set of states.

### Items that should not be removed

- Offline Quran download
- CMS content update
- JSON backup/restore
- PWA install
- Location/prayer/Hijri controls

None are redundant in the current app. The PWA install row can be visually condensed or hidden after installation, but the feature itself is useful.

## UI audit

### Positive findings

- The app generally follows open-canvas layout and 3px progress bars.
- Bottom sheets, modals, toasts, switches, segmented controls, and hairlines have a shared primitive set.
- Bangla-first copy is consistent across the main user pages.
- The navigation chrome has dedicated `TopBar`, `TabHeader`, and bottom navigation patterns.

### High-priority UI findings

1. **Routine delete and reset are not confirmed.** `RoutinesView.tsx` calls `db.routines.delete(...)`, `db.routineProgress.delete(...)`, and `resetRoutineProgressForToday(...)` directly from the menu. Delete/reset should open `ConfirmDialog` and also provide Undo where practical.

2. **Several counter reset actions have no recovery state.** Resetting Tasbih or Asma counters is reversible for the current screen by re-tapping, but resetting historical Dhikir is not always explicit. Counter reset should distinguish:
   - reset only the current visual round
   - reset the same-day historical log
   only the first can be silent/Undo; the second needs confirmation.

3. **JSON restore is a destructive operation without a confirmation.** The file input opens immediately and `importUserData()` clears routines, progress, history, custom Duas, Qaza profile, and settings before writing imported values.

### Medium-priority UI findings

- `RoutinesView.tsx`, `AppMenuDrawer.tsx`, `RamadanPrayerSettings.tsx`, `SurahListView.tsx`, `DuasView.tsx`, `HomeView.tsx`, and search results contain some non-modal `rounded-2xl`/`rounded-3xl` bordered boxes.
- Legitimate allowed focal cards remain: featured cards, offline summary, daily goal, prayer summary, bottom-sheet/search-result surfaces, and account status.
- Simplify generic menu/picker and preview blocks to one hairline + open spacing. Do not remove all cards; focal summaries and explicit sheets are allowed.
- `divide-y` or inline border traps should be retested in every changed component. Existing UI primitives already contain a preferred `Divider`/`ListRow` path.
- Admin pages contain mixed English labels and UI copy. These should be Bangla-localized for consistency even though the area is restricted.
- PWA install copy in Settings should say what will happen and should not show a persistent install action after the app is already installed.

## Sync audit

## Personal Cloud Sync

### What is already good

- Uses `firebase/firestore/lite`; no realtime `onSnapshot` listener.
- Personal data tables are included in the Dexie change hook: `customDuas`, `routines`, `routineProgress`, `readingHistory`, `globalLastRead`, `settings`, and `qazaProfile`.
- Local JSON backup and restore cover the same core personal data types.
- Cloud payloads are sanitized and `undefined` values are stripped.
- A 60-second dirty-flush debounce batches edits.
- Startup, visibility, reconnect, and dirty-flush reasons use separate cooldown rules.
- A 1-read root timestamp gate avoids full sync when cloud and local timestamps match.
- Writes are split below the chosen 400-document batch size.
- Deleted custom Duas and routines use tombstone metadata.
- Account switch prompts are shown instead of silently mixing a new Gmail account with the old account's local data.
- Firestore errors are mapped to accurate Bangla quota/auth messages.
- Resource-exhausted and auth failures receive persisted pauses.
- Manual sync bypasses automatic backoff.

### Improvements

1. **Move Cloud Sync controls into Settings.** Add a section with account, last sync, sync scope, account logout, manual sync, and pause/error state.

2. **Add sync scope and conflict preview.** Before first sign-in or account switch, show:
   - current local data counts
   - cloud data counts
   - merge or replace choice
   - which account owns the cloud copy

3. **Make account logout explicitly non-destructive.** The current copy says local data remains, but a confirmation should still explain that cloud data is not deleted and auto-sync will stop.

4. **Document and expose the retry timing.** The menu can show "পুনরায় চেষ্টা করুন" and the pause reason. A small "কবে আবার চেষ্টা" timestamp is more useful than a hidden pause.

5. **Fix the stale dirty-flush comment.** `initAutoCloudSync()` currently says 15 seconds, but `DIRTY_FLUSH_DEBOUNCE_MS` is 60 seconds. The implementation is calmer; the comment should match it.

6. **Strengthen restore/cloud interaction.** Import is a full local replace. It can create a local state that differs from the cloud before the next sync, and it does not currently mark all replaced personal tables as explicitly dirty. Use a confirmed "restore then sync" flow and determine whether the intent is merge or replace.

7. **Add regression tests for import safety.** Existing sync merge tests are good, but test:
   - JSON restore prompt is mandatory
   - import cannot clear data on validation failure
   - failed import does not mark tables as synced
   - cloud merge after restore converges to one account

## CMS and auxiliary sync

- CMS sync has a 6-hour success cooldown, 15-minute generic failure backoff, and 30-minute quota backoff.
- Manual "আপডেট চেক" bypasses background backoff.
- The timeout is 25 seconds per collection.
- `hijriCalendarService.ts` and `cmsSync.ts` do not use realtime listeners.
- Anonymous telemetry is once per local calendar day and attempts update/create handling.

Recommended improvements:

1. Add a privacy toggle for anonymous telemetry.
2. Add CMS quota/auth-specific Bangla mapping for every failure class, not only generic and quota errors.
3. Record the last manual CMS check separately from the last automatic check so UI copy is accurate.
4. Consider consolidating the CMS and personal sync "cloud health" state in Settings.

## Recovery and data safety

The app has good offline persistence and JSON portability, but destructive recovery UX needs improvement:

| Action | Current behavior | Recommended behavior |
| --- | --- | --- |
| Delete routine | Immediate delete | Confirm; 5-second Undo; inline Undo if toast expires |
| Reset routine progress | Immediate reset | Confirm if it affects historical daily data; Undo where possible |
| Import JSON | Full replacement, no confirm | Validate + preview + confirm; automatic safety backup; merge/replace choice |
| Reset Qaza | Confirm dialog | Good. Keep and include exact count impact. |
| Delete custom Dua | Confirm dialog | Good. Keep. |
| Logout Gmail | No local data deletion | Add explicit confirmation and explain cloud data remains |
| Dismiss featured card | Local setting | Undo/restore option is useful but not essential |

## Recommended removals

No major feature should be removed yet.

Candidate cleanups only:

- Hide PWA install controls after successful installation.
- Hide CMS update text in builds where CMS is not configured, which the code already does.
- Consolidate duplicate direct Qaza entry points only if a single route becomes confusing; the Home card and Routines tab currently provide useful discovery.
- Replace one or two generic bordered previews in Settings with open sections; retain focal summaries.

## Verification

- `npx vitest run --reporter=dot`: **18 test files passed, 133 tests passed**
- `npm run build`: **passed**
- Initial validation before dependency restore failed because dependencies were not installed. `npm ci --no-audit --no-fund` restored them, after which Vitest and the production build passed.
- Live Firebase REST status was not tested because `.env.local` is absent in this worktree.

## Priority implementation order

1. Add ConfirmDialog for routine delete and routine progress reset.
2. Add JSON import confirmation, preview, merge/replace choice, and safety backup.
3. Add Cloud Sync status/control and anonymous telemetry privacy control to Settings.
4. Add account switch and logout confirmations with exact cloud/local impact.
5. Replace remaining non-modal heavy cards with open editorial hairlines.
6. Standardize Bangla-only copy in Admin UI.
7. Add merge/restore and Cloud Sync regression tests.
