---
name: sukoon-firestore-rules
description: >-
  Guardrails and audit checklist for authoring, updating, validating, and
  deploying Sukoon's Cloud Firestore Security Rules (`firestore.rules`). Prevents
  Firestore's 1,000-expression evaluation limit crashes (`permission-denied` on
  valid payloads), rules-vs-client drift, and unsafe nested `hasAll`/`hasOnly`
  expansions on `/userSync/{uid}`. Use whenever modifying `firestore.rules`,
  adding new synced fields, or debugging `permission-denied` sync errors.
---

# Sukoon Firestore Security Rules Guardrails

Use this skill whenever adding synced fields to `/userSync/{uid}` (or its subcollections), modifying `firestore.rules`, or troubleshooting `permission-denied` errors.

## 1. Mandatory Delegation Rule
- **Always delegate edits to `firestore.rules` to the `firestore-rules-author` subagent.**
- Pass this skill's expression-budget and schema constraints explicitly in the subagent prompt so the subagent does not reintroduce nested `hasAll`/`hasOnly` explosions.

## 2. Hard Expression Budget Limit (<= 1,000 Expressions per Request)

Cloud Firestore Security Rules enforces a **hard ceiling of 1,000 evaluated expressions per request**. Exceeding it returns a silent `PERMISSION_DENIED` even when every single field and auth check is 100% valid — and `firebase_validate_security_rules` does **not** catch it at compile time.

### Rules to Prevent Expression-Limit Crashes on `/userSync/{uid}`:
1. **Never stack `hasAll([...])` AND `hasOnly([...])` on large maps:**
   - `map.keys().hasAll(list)` and `map.keys().hasOnly(list)` scale as $O(N \times M)$ in expression evaluations (e.g., a 20-key `settings` map with both `hasAll([16])` and `hasOnly([20])` burns 700+ expressions by itself, pushing any write that also includes `qaza` over 1,000).
   - Required fields are already enforced implicitly by direct member access (`s.theme`, `q.configured`, etc. — missing keys fail evaluation automatically in Firestore Rules).
2. **Keep `/userSync/{uid}` nested map validators compact (< 150 total expressions for the full root write):**
   - **Root document (`/userSync/{uid}`):** Keep strict `isOwner(uid)`, `data.keys().hasOnly(['uid', 'schemaVersion', 'settings', 'globalLastRead', 'routineProgress', 'qaza', 'updatedAt'])`, `data.uid == uid`, `uidUnchanged`, `uidNotModified`, `schemaVersion == 1`, list size caps (`globalLastRead <= 120`, `routineProgress <= 200`), and `data.updatedAt is timestamp && data.updatedAt == request.time`.
   - **Nested owner-only maps (`settings`, `fastingLocation`, `qaza`, `initialCounts`, `remainingCounts`):** Use `map.size() <= MAX_KEYS` + core enum/type/range/list-size checks instead of large nested `.keys().hasOnly([...])` arrays or per-element helper indirections.
3. **Always bump `size() <= N` when adding new synced fields to `settings` or `qaza`:**
   - `settings`: update `s.size() <= N` in `isValidUserSyncSettings` whenever adding a new key to `toCloudSettingsPayload()` in `src/services/cloudSyncMerge.ts`.
   - `qaza`: update `q.size() <= N` in `isValidUserQazaProfile` whenever adding a new key to `toCloudQazaPayload()`.
   - Root doc: add the new top-level key to `data.keys().hasOnly([...])` in `isValidUserSyncRoot`.

## 3. Client-to-Rules Parity Checklist

Whenever adding or changing any synced personal field, verify all 4 layers together:
1. `src/db/database.ts` (Dexie schema + `exportUserData` / `importUserData`)
2. `src/services/cloudSyncMerge.ts` (`toCloudSettingsPayload` / `toCloudQazaPayload` / merge & sanitizers)
3. `src/services/cloudSyncService.ts` (`rootPayload` / subcollection `writeOps` / `replace-from-cloud`)
4. `firestore.rules` (via `firestore-rules-author`)

Ensure every `int` rule receives `Math.floor` / `Math.round` / `Math.trunc` (never floats, `NaN`, or `-0`), every timestamp write uses `serverTimestamp()`, and optional fields are stripped when `undefined` via `stripUndefinedDeep()`.

## 4. Debugging `permission-denied` Fast

1. Check `syncStage` in console (`[CloudSync] failed at <stage> (permission-denied)`):
   - **`fetch-snapshot`**: Auth/token issue (`isOwner(uid)` failed), NOT a schema rule issue.
   - **`root-write`**: `isValidUserSyncRoot` rejected the payload — check (a) deployed vs local rules diff (`firebase_get_security_rules`), (b) `s.size() <= N` / `q.size() <= N` / top-level `hasOnly`, and (c) total expression count (test with vs without optional maps like `qaza`).
   - **`batch-write`**: A subcollection rule (`customDuas`, `routines`, or `readingHistory`) rejected a doc — check immutable `createdAt` on updates and `date == dateKey`.
2. Never assume `firebase_validate_security_rules` returning `OK` means runtime evaluation is under 1,000 expressions.

## 5. Mandatory Validate & Deploy Verification

After any edit to `firestore.rules`:
1. Run `firebase_validate_security_rules` (`type: "firestore"`, `source_file: "firestore.rules"`).
2. Deploy with `firebase_deploy` (`only: "firestore"`) and confirm `firebase_deploy_status` reaches `Status: success` (100%).
3. Confirm live parity via `firebase_get_security_rules` if debugging a live mismatch.
4. Run `npx vitest run` and `npm run build`.
