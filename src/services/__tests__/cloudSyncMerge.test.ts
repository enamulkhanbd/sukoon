import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, type ReadingHistory, type Routine } from '../../db/database';
import {
  AUTH_BACKOFF_MS,
  AUTO_SYNC_COOLDOWN_MS,
  buildSafeLocalSettings,
  toCloudSettingsPayload,
  MAX_TRANSIENT_AUTO_RETRIES,
  QUOTA_BACKOFF_MS,
  computeAutoSyncFailureBackoff,
  determineSignInSyncDecision,
  extractFirestoreTimestampMs,
  hasMeaningfulLocalPersonalData,
  mergeCustomDuas,
  mergeGlobalLastRead,
  mergeQazaProfile,
  sanitizeCloudQazaProfile,
  toCloudQazaPayload,
  mergeReadingHistory,
  mergeRoutines,
  mergeSettings,
  mergeSingleHistoryRecord,
  selectSyncStrategy,
  shouldRunAutoSyncCheck,
  shouldSkipFullSyncFromRootGate,
  stripUndefinedDeep,
} from '../cloudSyncMerge';
import { trackQazaChange } from '../../utils/qaza';
import type { CustomDua } from '../customDuaSnapshot';

describe('cloudSyncMerge — smart-merge, tombstones & multi-account safety', () => {
  it('determines sign-in action safely across first sign-in, same account, and account switch', () => {
    // 1. First sign-in on device -> always smart-merge
    expect(
      determineSignInSyncDecision({
        newUid: 'uid-alice',
        lastSyncedUid: null,
        lastSyncedEmail: null,
        hasLocalData: true,
      })
    ).toEqual({ action: 'merge' });

    // 2. Same user signing back in after sign-out -> smart-merge
    expect(
      determineSignInSyncDecision({
        newUid: 'uid-alice',
        lastSyncedUid: 'uid-alice',
        lastSyncedEmail: 'alice@gmail.com',
        hasLocalData: true,
      })
    ).toEqual({ action: 'merge' });

    // 3. Different Gmail on device that HAS previous user's local data -> prompt before merging!
    expect(
      determineSignInSyncDecision({
        newUid: 'uid-bob',
        lastSyncedUid: 'uid-alice',
        lastSyncedEmail: 'alice@gmail.com',
        hasLocalData: true,
      })
    ).toEqual({
      action: 'prompt-account-switch',
      previousUid: 'uid-alice',
      previousEmail: 'alice@gmail.com',
    });

    // 4. Different Gmail on clean/empty local state -> clean replace from cloud without nagging
    expect(
      determineSignInSyncDecision({
        newUid: 'uid-bob',
        lastSyncedUid: 'uid-alice',
        lastSyncedEmail: 'alice@gmail.com',
        hasLocalData: false,
      })
    ).toEqual({ action: 'replace-from-cloud' });
  });

  it('treats untouched DEFAULT_SETTINGS as empty local state, and modified/bookmarked state as meaningful', () => {
    expect(
      hasMeaningfulLocalPersonalData({
        customDuas: [],
        routines: [],
        readingHistory: [],
        globalLastRead: [],
        settings: { ...DEFAULT_SETTINGS },
      })
    ).toBe(false);

    expect(
      hasMeaningfulLocalPersonalData({
        customDuas: [],
        routines: [],
        readingHistory: [],
        globalLastRead: [],
        settings: { ...DEFAULT_SETTINGS, bookmarkedDuaIds: ['1-1'] },
      })
    ).toBe(true);

    expect(
      hasMeaningfulLocalPersonalData({
        customDuas: [],
        routines: [],
        readingHistory: [],
        globalLastRead: [],
        settings: { ...DEFAULT_SETTINGS, memorizedAsmaIds: ['asma-1'] },
      })
    ).toBe(true);
  });

  it('merges Asma-ul-Husna bookmarks and memorized IDs on initial sync and respects preferLocalLists', () => {
    const merged = mergeSettings({
      localSettings: {
        ...DEFAULT_SETTINGS,
        bookmarkedAsmaIds: ['asma-2'],
        memorizedAsmaIds: ['asma-1', 'asma-2'],
        userModifiedAt: 2000,
      },
      cloudSettings: {
        bookmarkedAsmaIds: ['asma-1'],
        memorizedAsmaIds: ['asma-2', 'asma-3'],
        userModifiedAt: 1000,
      },
      localOfflineDownloaded: false,
    });

    expect(merged.bookmarkedAsmaIds).toEqual(['asma-1', 'asma-2']);
    expect(merged.memorizedAsmaIds).toEqual(['asma-2', 'asma-3', 'asma-1']);

    const afterLocalRemove = mergeSettings({
      localSettings: {
        ...merged,
        memorizedAsmaIds: ['asma-1'],
        userModifiedAt: 3000,
      },
      cloudSettings: {
        memorizedAsmaIds: ['asma-1', 'asma-2', 'asma-3'],
        userModifiedAt: 2000,
      },
      localOfflineDownloaded: false,
      preferLocalLists: true,
    });
    expect(afterLocalRemove.memorizedAsmaIds).toEqual(['asma-1']);

    // Concurrent offline edit: Device A unmarks offline (T2=2000) while Device B updated another setting online (T3=5000).
    // Device A's mergedModifiedAt must beat T3 so Device B does not resurrect the unmarked item on next sync.
    const concurrentUnmark = mergeSettings({
      localSettings: {
        ...DEFAULT_SETTINGS,
        memorizedAsmaIds: [],
        userModifiedAt: 2000,
      },
      cloudSettings: {
        theme: 'sky',
        memorizedAsmaIds: ['asma-1'],
        userModifiedAt: 5000,
      },
      localOfflineDownloaded: false,
      preferLocalLists: true,
    });
    expect(concurrentUnmark.memorizedAsmaIds).toEqual([]);
    expect(concurrentUnmark.userModifiedAt).toBe(5001);
  });

  it('never overwrites existing Cloud settings/bookmarks with fresh install defaults', () => {
    const merged = mergeSettings({
      localSettings: { ...DEFAULT_SETTINGS }, // untouched fresh device (no userModifiedAt)
      cloudSettings: {
        theme: 'olive',
        colorMode: 'dark',
        fontSize: 40,
        bookmarkedDuaIds: ['1-1', '2-3'],
        userModifiedAt: 1700000000000,
      },
      localOfflineDownloaded: false,
    });

    expect(merged.theme).toBe('olive');
    expect(merged.colorMode).toBe('dark');
    expect(merged.fontSize).toBe(40);
    expect(merged.bookmarkedDuaIds).toEqual(['1-1', '2-3']);
  });

  it('unions bookmarks on initial merge, but respects local unbookmark when preferLocalLists is true', () => {
    const initialMerge = mergeSettings({
      localSettings: {
        ...DEFAULT_SETTINGS,
        theme: 'sky',
        bookmarkedDuaIds: ['3-2'],
        userModifiedAt: 2000,
      },
      cloudSettings: {
        theme: 'olive',
        bookmarkedDuaIds: ['1-1'],
        userModifiedAt: 1000,
      },
      localOfflineDownloaded: true,
    });

    expect(initialMerge.theme).toBe('sky');
    expect(initialMerge.bookmarkedDuaIds).toEqual(['1-1', '3-2']);
    expect(initialMerge.offlineDownloaded).toBe(true);

    // Active user unbookmarks '1-1' while already synced
    const afterUnbookmark = mergeSettings({
      localSettings: {
        ...initialMerge,
        bookmarkedDuaIds: ['3-2'],
        userModifiedAt: 3000,
      },
      cloudSettings: {
        theme: 'sky',
        bookmarkedDuaIds: ['1-1', '3-2'],
        userModifiedAt: 2000,
      },
      localOfflineDownloaded: true,
      preferLocalLists: true,
    });
    expect(afterUnbookmark.bookmarkedDuaIds).toEqual(['3-2']);
  });

  it('merges custom duas with LWW timestamps and propagates tombstones across devices', () => {
    const localOnly: CustomDua = {
      id: 'custom-dua-local',
      titleBangla: 'লোকাল দুআ',
      arabic: '',
      translationBangla: 'লোকাল অর্থ',
      repeatCount: 1,
      createdAt: 100,
      updatedAt: 100,
    };
    const sharedLocalOlder: CustomDua = {
      id: 'custom-dua-shared',
      titleBangla: 'পুরনো শিরোনাম',
      arabic: '',
      translationBangla: 'পুরনো অর্থ',
      repeatCount: 3,
      createdAt: 200,
      updatedAt: 200,
    };
    const deletedInCloud: CustomDua = {
      id: 'custom-dua-deleted-remotely',
      titleBangla: 'মুছে ফেলা দুআ',
      arabic: '',
      translationBangla: 'অর্থ',
      repeatCount: 1,
      createdAt: 300,
      updatedAt: 300,
    };

    const res = mergeCustomDuas(
      [localOnly, sharedLocalOlder, deletedInCloud],
      [
        {
          id: 'custom-dua-shared',
          titleBangla: 'নতুন ক্লাউড শিরোনাম',
          arabic: '',
          translationBangla: 'নতুন অর্থ',
          repeatCount: 7,
          createdAt: 200,
          updatedAtMs: 500,
        },
        {
          id: 'custom-dua-deleted-remotely',
          deleted: true,
          updatedAtMs: 600,
        },
        {
          id: 'custom-dua-deleted-locally',
          titleBangla: 'ক্লাউডে ছিল',
          arabic: '',
          translationBangla: 'অর্থ',
          repeatCount: 1,
          createdAt: 150,
          updatedAtMs: 150,
        },
      ],
      { 'custom-dua-deleted-locally': 700 }
    );

    expect(res.mergedLocal.map((d) => d.id)).toEqual([
      'custom-dua-local',
      'custom-dua-shared',
    ]);
    expect(
      res.mergedLocal.find((d) => d.id === 'custom-dua-shared')?.titleBangla
    ).toBe('নতুন ক্লাউড শিরোনাম');
    expect(res.toUploadActive.map((d) => d.id)).toEqual(['custom-dua-local']);
    expect(res.toUploadTombstones).toEqual([
      { id: 'custom-dua-deleted-locally', updatedAtMs: 700 },
    ]);
  });

  it('deduplicates routines adopted from the same Admin template on two offline devices', () => {
    const localAdopted: Routine = {
      id: 'routine-dev-a',
      title: 'সকালের আমল',
      assignedDays: [0, 1, 2, 3, 4, 5, 6],
      surahIds: [1],
      sourceTemplateId: 'tpl-morning',
      sourceTemplateVersion: 1,
      createdAt: 1000,
      updatedAt: 1000,
    };
    const res = mergeRoutines(
      [localAdopted],
      [
        {
          id: 'routine-dev-b',
          title: 'সকালের আমল',
          assignedDays: [0, 1, 2, 3, 4, 5, 6],
          surahIds: [1, 112],
          sourceTemplateId: 'tpl-morning',
          sourceTemplateVersion: 2,
          createdAt: 1200,
          updatedAtMs: 2000,
        },
      ],
      {}
    );

    expect(res.mergedLocal).toHaveLength(1);
    expect(res.mergedLocal[0].id).toBe('routine-dev-b');
    expect(res.mergedLocal[0].sourceTemplateVersion).toBe(2);
  });

  it('merges ReadingHistory commutatively and idempotently without inflating counts on repeat syncs', () => {
    const devA: ReadingHistory = {
      date: '2026-11-25',
      ayahsCount: 25,
      routinesCompleted: ['r-1'],
      dhikirCount: 33,
      dhikirByDua: { '1-1': 33 },
      duasCompleted: ['1-1'],
      duaCounts: { '1-1': 1 },
      readingSeconds: 300,
      checklistCount: 4,
    };
    const devB: ReadingHistory = {
      date: '2026-11-25',
      ayahsCount: 40,
      routinesCompleted: ['r-2'],
      dhikirCount: 34,
      dhikirByDua: { '1-2': 34 },
      duasCompleted: ['1-2'],
      duaCounts: { '1-2': 2 },
      readingSeconds: 450,
      checklistCount: 7,
    };

    const ab = mergeSingleHistoryRecord('2026-11-25', devA, devB);
    const ba = mergeSingleHistoryRecord('2026-11-25', devB, devA);
    expect(ab).toEqual(ba);
    expect(ab.ayahsCount).toBe(40);
    expect(ab.dhikirCount).toBe(67); // 33 ('1-1') + 34 ('1-2')
    expect(ab.routinesCompleted.sort()).toEqual(['r-1', 'r-2']);
    expect(ab.readingSeconds).toBe(450);
    expect(ab.checklistCount).toBe(7);

    // Idempotence: syncing again produces zero inflation and zero redundant uploads
    const secondSync = mergeReadingHistory([ab], [ab]);
    expect(secondSync.mergedLocal[0]).toEqual(ab);
    expect(secondSync.toUpload).toHaveLength(0);
  });

  it('picks newest timestamp per surah/current in mergeGlobalLastRead and strips undefined deeply', () => {
    const merged = mergeGlobalLastRead(
      [
        {
          id: 'current',
          surahId: 18,
          surahNameBangla: 'কাহফ',
          ayahNumber: 10,
          pageNumber: 294,
          timestamp: 5000,
        },
      ],
      [
        {
          id: 'current',
          surahId: 2,
          surahNameBangla: 'বাকারা',
          ayahNumber: 255,
          pageNumber: 42,
          timestamp: 3000,
        },
        {
          id: 'surah-36',
          surahId: 36,
          surahNameBangla: 'ইয়াসীন',
          ayahNumber: 12,
          pageNumber: 441,
          timestamp: 4000,
        },
      ]
    );
    expect(merged).toHaveLength(2);
    expect(merged.find((x) => x.id === 'current')?.surahId).toBe(18);

    const cleaned = stripUndefinedDeep({
      a: 1,
      b: undefined,
      c: { d: false, e: '', f: undefined },
      arr: [1, undefined, { x: 0, y: undefined }],
    });
    expect(cleaned).toEqual({
      a: 1,
      c: { d: false, e: '' },
      arr: [1, { x: 0 }],
    });
  });

  it('extracts Firestore Timestamp, serialized timestamp, and numeric ms cleanly', () => {
    expect(extractFirestoreTimestampMs({ toMillis: () => 1700000123456 })).toBe(
      1700000123456
    );
    expect(
      extractFirestoreTimestampMs({ seconds: 1700000000, nanoseconds: 250_000_000 })
    ).toBe(1700000000250);
    expect(extractFirestoreTimestampMs(1700000000500)).toBe(1700000000500);
    expect(extractFirestoreTimestampMs(null)).toBeNull();
    expect(extractFirestoreTimestampMs(undefined)).toBeNull();
    expect(extractFirestoreTimestampMs(0)).toBeNull();
  });

  it('enforces non-realtime lifecycle cooldowns while letting dirty reconnects through immediately', () => {
    const t0 = 1_000_000;

    // First check ever -> always allowed
    expect(
      shouldRunAutoSyncCheck({
        reason: 'startup',
        nowMs: t0,
        lastCheckAtMs: null,
        hasLocalDirty: false,
      })
    ).toBe(true);

    // Rapid reload within startup cooldown -> skipped
    expect(
      shouldRunAutoSyncCheck({
        reason: 'startup',
        nowMs: t0 + AUTO_SYNC_COOLDOWN_MS.startup - 1000,
        lastCheckAtMs: t0,
        hasLocalDirty: false,
      })
    ).toBe(false);

    // After startup cooldown -> allowed
    expect(
      shouldRunAutoSyncCheck({
        reason: 'startup',
        nowMs: t0 + AUTO_SYNC_COOLDOWN_MS.startup,
        lastCheckAtMs: t0,
        hasLocalDirty: false,
      })
    ).toBe(true);

    // Tab switch within 5m visibility cooldown -> skipped
    expect(
      shouldRunAutoSyncCheck({
        reason: 'visibility',
        nowMs: t0 + 2 * 60 * 1000,
        lastCheckAtMs: t0,
        hasLocalDirty: true,
      })
    ).toBe(false);

    // Tab resume after 5m -> allowed
    expect(
      shouldRunAutoSyncCheck({
        reason: 'visibility',
        nowMs: t0 + AUTO_SYNC_COOLDOWN_MS.visibility,
        lastCheckAtMs: t0,
        hasLocalDirty: false,
      })
    ).toBe(true);

    // Debounced dirty-flush runs iff localDirty is true
    expect(
      shouldRunAutoSyncCheck({
        reason: 'dirty-flush',
        nowMs: t0 + 1000,
        lastCheckAtMs: t0,
        hasLocalDirty: true,
      })
    ).toBe(true);
    expect(
      shouldRunAutoSyncCheck({
        reason: 'dirty-flush',
        nowMs: t0 + 1000,
        lastCheckAtMs: t0,
        hasLocalDirty: false,
      })
    ).toBe(false);

    // Reconnect with pending offline edits -> bypasses cooldown immediately
    expect(
      shouldRunAutoSyncCheck({
        reason: 'online',
        nowMs: t0 + 2000,
        lastCheckAtMs: t0,
        hasLocalDirty: true,
      })
    ).toBe(true);

    // Reconnect without local edits within 1m cooldown -> skipped
    expect(
      shouldRunAutoSyncCheck({
        reason: 'online',
        nowMs: t0 + 2000,
        lastCheckAtMs: t0,
        hasLocalDirty: false,
      })
    ).toBe(false);
  });

  it('skips full subcollection sync via 1-read root timestamp gate only when both sides are clean and unchanged', () => {
    // Both cloud & local unchanged -> skip full sync (1 read, 0 writes)
    expect(
      shouldSkipFullSyncFromRootGate({
        cloudRootExists: true,
        cloudUpdatedAtMs: 5000,
        lastCloudUpdatedAtMs: 5000,
        hasLocalDirty: false,
        isSameSyncedUser: true,
      })
    ).toBe(true);

    // Mobile synced newer data -> must NOT skip (pull mobile's 3 days of amal!)
    expect(
      shouldSkipFullSyncFromRootGate({
        cloudRootExists: true,
        cloudUpdatedAtMs: 9000,
        lastCloudUpdatedAtMs: 5000,
        hasLocalDirty: false,
        isSameSyncedUser: true,
      })
    ).toBe(false);

    // Local has unsynced edits -> must NOT skip (push local changes!)
    expect(
      shouldSkipFullSyncFromRootGate({
        cloudRootExists: true,
        cloudUpdatedAtMs: 5000,
        lastCloudUpdatedAtMs: 5000,
        hasLocalDirty: true,
        isSameSyncedUser: true,
      })
    ).toBe(false);

    // Missing prior server timestamp -> must NOT skip
    expect(
      shouldSkipFullSyncFromRootGate({
        cloudRootExists: true,
        cloudUpdatedAtMs: 5000,
        lastCloudUpdatedAtMs: null,
        hasLocalDirty: false,
        isSameSyncedUser: true,
      })
    ).toBe(false);

    // Different / never-synced user on this device -> must NOT skip
    expect(
      shouldSkipFullSyncFromRootGate({
        cloudRootExists: true,
        cloudUpdatedAtMs: 5000,
        lastCloudUpdatedAtMs: 5000,
        hasLocalDirty: false,
        isSameSyncedUser: false,
      })
    ).toBe(false);
  });

  it('respects cross-device unbookmark (Dua & Tazkiyah) when cloud is newer and local is clean', () => {
    const merged = mergeSettings({
      localSettings: {
        ...DEFAULT_SETTINGS,
        bookmarkedDuaIds: ['1-1', '2-2'],
        bookmarkedTazkiyahIds: ['tv-heart-01', 'ts-heart-02'],
        userModifiedAt: 2000,
      },
      cloudSettings: {
        theme: 'paper',
        bookmarkedDuaIds: ['2-2'],
        bookmarkedTazkiyahIds: ['tv-heart-01'],
        userModifiedAt: 5000,
      },
      localOfflineDownloaded: false,
      preferLocalLists: false,
      preferCloudLists: true,
    });

    expect(merged.bookmarkedDuaIds).toEqual(['2-2']);
    expect(merged.bookmarkedTazkiyahIds).toEqual(['tv-heart-01']);
  });

  it('merges Qaza profiles by updatedAt while preserving earliest createdAt, and merges daily qaza logs', () => {
    const mergedProfile = mergeQazaProfile(
      {
        key: 'default',
        configured: true,
        includeWitr: true,
        yearBasis: 365,
        dailyTargetWaqt: 6,
        initialCounts: { fajr: 100, dhuhr: 100, asr: 100, maghrib: 100, isha: 100, witr: 100 },
        remainingCounts: { fajr: 90, dhuhr: 90, asr: 90, maghrib: 90, isha: 90, witr: 90 },
        totalCompleted: 60,
        totalAddedAfterSetup: 0,
        createdAt: 1000,
        updatedAt: 2000,
      },
      {
        configured: true,
        includeWitr: true,
        yearBasis: 365,
        dailyTargetWaqt: 6,
        initialCounts: { fajr: 100, dhuhr: 100, asr: 100, maghrib: 100, isha: 100, witr: 100 },
        remainingCounts: { fajr: 85, dhuhr: 85, asr: 85, maghrib: 85, isha: 85, witr: 85 },
        totalCompleted: 90,
        totalAddedAfterSetup: 0,
        createdAt: 1500,
        updatedAt: 5000,
      }
    );

    expect(mergedProfile?.totalCompleted).toBe(90);
    expect(mergedProfile?.remainingCounts.fajr).toBe(85);
    expect(mergedProfile?.createdAt).toBe(1000);

    const mergedHist = mergeSingleHistoryRecord(
      '2026-12-02',
      {
        date: '2026-12-02',
        ayahsCount: 0,
        routinesCompleted: [],
        qazaCompletedCount: 2,
        qazaByWaqt: { fajr: 2 },
      },
      {
        date: '2026-12-02',
        ayahsCount: 0,
        routinesCompleted: [],
        qazaCompletedCount: 3,
        qazaByWaqt: { fajr: 1, dhuhr: 2 },
      }
    );

    expect(mergedHist.qazaByWaqt).toEqual({ fajr: 2, dhuhr: 2 });
    expect(mergedHist.qazaCompletedCount).toBe(4);
  });

  it('prevents infinite retry storms with quota, auth, and capped transient backoff', () => {
    expect(
      computeAutoSyncFailureBackoff({
        errorCode: 'resource-exhausted',
        consecutiveFailures: 1,
      })
    ).toEqual({
      pauseMs: QUOTA_BACKOFF_MS,
      scheduleAutoRetry: false,
    });

    expect(
      computeAutoSyncFailureBackoff({
        errorCode: 'permission-denied',
        consecutiveFailures: 1,
      })
    ).toEqual({
      pauseMs: AUTH_BACKOFF_MS,
      scheduleAutoRetry: false,
    });

    expect(
      computeAutoSyncFailureBackoff({
        errorCode: 'unauthenticated',
        consecutiveFailures: 1,
      })
    ).toEqual({
      pauseMs: AUTH_BACKOFF_MS,
      scheduleAutoRetry: false,
    });

    const first = computeAutoSyncFailureBackoff({
      errorCode: 'unavailable',
      consecutiveFailures: 1,
    });
    const second = computeAutoSyncFailureBackoff({
      errorCode: 'unavailable',
      consecutiveFailures: 2,
    });
    const fourth = computeAutoSyncFailureBackoff({
      errorCode: 'unavailable',
      consecutiveFailures: MAX_TRANSIENT_AUTO_RETRIES,
    });
    const fifth = computeAutoSyncFailureBackoff({
      errorCode: 'unavailable',
      consecutiveFailures: MAX_TRANSIENT_AUTO_RETRIES + 1,
    });

    expect(first.scheduleAutoRetry).toBe(true);
    expect(second.scheduleAutoRetry).toBe(true);
    expect(second.pauseMs).toBeGreaterThan(first.pauseMs);
    expect(fourth.scheduleAutoRetry).toBe(true);
    expect(fourth.pauseMs).toBeGreaterThan(second.pauseMs);
    expect(fifth.scheduleAutoRetry).toBe(false);
  });
});

describe('mergeQazaProfile with per-waqt log', () => {
  const base = sanitizeCloudQazaProfile({
    configured: true,
    includeWitr: true,
    yearBasis: 365,
    dailyTargetWaqt: 6,
    initialCounts: { fajr: 100, dhuhr: 100, asr: 100, maghrib: 100, isha: 100, witr: 100 },
    remainingCounts: { fajr: 100, dhuhr: 100, asr: 100, maghrib: 100, isha: 100, witr: 100 },
    totalCompleted: 0,
    totalAddedAfterSetup: 0,
    createdAt: 1000,
    updatedAt: 1000,
  })!;
  const start = trackQazaChange(base, { ...base, updatedAt: 1001 }, 'complete');

  it('keeps progress made on both devices instead of dropping the older one', () => {
    const device = (waqt: 'fajr' | 'asr', n: number, at: number) => {
      const next = {
        ...start,
        remainingCounts: { ...start.remainingCounts, [waqt]: start.remainingCounts[waqt] - n },
        updatedAt: at,
      };
      return trackQazaChange(start, next, 'complete');
    };
    const a = device('fajr', 5, 2000);
    const b = device('asr', 3, 3000);
    const merged = mergeQazaProfile(a, b)!;
    expect(merged.remainingCounts.fajr).toBe(95);
    expect(merged.remainingCounts.asr).toBe(97);
    expect(merged.totalCompleted).toBe(8);
    // Same result regardless of which side is local
    expect(mergeQazaProfile(b, a)!.remainingCounts).toEqual(merged.remainingCounts);
  });

  it('keeps an add on one device and a completion on another', () => {
    const added = trackQazaChange(
      start,
      { ...start, remainingCounts: { ...start.remainingCounts, fajr: 110 }, updatedAt: 2000 },
      'add'
    );
    const done = trackQazaChange(
      start,
      { ...start, remainingCounts: { ...start.remainingCounts, fajr: 99 }, updatedAt: 3000 },
      'complete'
    );
    const merged = mergeQazaProfile(added, done)!;
    expect(merged.remainingCounts.fajr).toBe(109);
    expect(merged.totalAddedAfterSetup).toBe(10);
  });

  it('falls back to last-write-wins when only one side has a log', () => {
    const legacy = { ...base, remainingCounts: { ...base.remainingCounts, fajr: 50 }, updatedAt: 9000 };
    const merged = mergeQazaProfile(start, legacy)!;
    expect(merged.remainingCounts.fajr).toBe(50);
  });

  it('round-trips the log through the cloud payload', () => {
    const payload = toCloudQazaPayload(start);
    expect(sanitizeCloudQazaProfile(payload)!.log?.epoch).toBe(start.log!.epoch);
  });
});

describe('asrMadhab in cloud settings', () => {
  it('round-trips a chosen Asr madhab and defaults to auto', () => {
    const chosen = { ...DEFAULT_SETTINGS, asrMadhab: 'hanafi' as const };
    expect(toCloudSettingsPayload(chosen).asrMadhab).toBe('hanafi');
    expect(
      buildSafeLocalSettings({ asrMadhab: 'shafi' }, false).asrMadhab
    ).toBe('shafi');
    expect(buildSafeLocalSettings({}, false).asrMadhab).toBe('auto');
    expect(
      buildSafeLocalSettings(
        { asrMadhab: 'bogus' as unknown as 'auto' },
        false
      ).asrMadhab
    ).toBe('auto');
  });
});

describe('selectSyncStrategy — minimal-read push-only & incremental delta selection', () => {
  it('picks skip when cloud is unchanged and local is clean', () => {
    expect(
      selectSyncStrategy({
        cloudRootExists: true,
        cloudUpdatedAtMs: 5000,
        lastCloudUpdatedAtMs: 5000,
        hasLocalDirty: false,
        isSameSyncedUser: true,
        dirtyTrackingComplete: true,
      })
    ).toBe('skip');
  });

  it('picks push-only (0 subcollection reads) when cloud is unchanged and local has complete dirty tracking', () => {
    expect(
      selectSyncStrategy({
        cloudRootExists: true,
        cloudUpdatedAtMs: 5000,
        lastCloudUpdatedAtMs: 5000,
        hasLocalDirty: true,
        isSameSyncedUser: true,
        dirtyTrackingComplete: true,
      })
    ).toBe('push-only');
  });

  it('picks delta-merge when cloud is newer on an already-synced device with complete dirty tracking', () => {
    expect(
      selectSyncStrategy({
        cloudRootExists: true,
        cloudUpdatedAtMs: 9000,
        lastCloudUpdatedAtMs: 5000,
        hasLocalDirty: false,
        isSameSyncedUser: true,
        dirtyTrackingComplete: true,
      })
    ).toBe('delta-merge');
  });

  it('falls back to full-merge for first sync, incomplete dirty tracking, missing root, or forced manual pull', () => {
    expect(
      selectSyncStrategy({
        cloudRootExists: true,
        cloudUpdatedAtMs: 5000,
        lastCloudUpdatedAtMs: 5000,
        hasLocalDirty: true,
        isSameSyncedUser: true,
        dirtyTrackingComplete: false,
      })
    ).toBe('full-merge');

    expect(
      selectSyncStrategy({
        cloudRootExists: true,
        cloudUpdatedAtMs: 9000,
        lastCloudUpdatedAtMs: 5000,
        hasLocalDirty: false,
        isSameSyncedUser: true,
        dirtyTrackingComplete: true,
        forceFullPull: true,
      })
    ).toBe('full-merge');

    expect(
      selectSyncStrategy({
        cloudRootExists: false,
        cloudUpdatedAtMs: null,
        lastCloudUpdatedAtMs: null,
        hasLocalDirty: false,
        isSameSyncedUser: false,
        dirtyTrackingComplete: true,
      })
    ).toBe('full-merge');
  });
});

describe('delta-aware subcollection merges (isDeltaCloud: true)', () => {
  it('mergeCustomDuas preserves untouched local records without re-uploading, uploads dirty ones, and propagates tombstones', () => {
    const untouched: CustomDua = {
      id: 'custom-dua-untouched',
      titleBangla: 'আগের দুআ',
      arabic: '',
      translationBangla: 'অর্থ',
      repeatCount: 1,
      createdAt: 100,
      updatedAt: 100,
    };
    const dirtyLocal: CustomDua = {
      id: 'custom-dua-dirty',
      titleBangla: 'নতুন এডিট',
      arabic: '',
      translationBangla: 'নতুন অর্থ',
      repeatCount: 3,
      createdAt: 200,
      updatedAt: 500,
    };

    const res = mergeCustomDuas(
      [untouched, dirtyLocal],
      [
        {
          id: 'custom-dua-from-other-device',
          titleBangla: 'অন্য ডিভাইসের দুআ',
          arabic: '',
          translationBangla: 'অর্থ ২',
          repeatCount: 1,
          createdAt: 300,
          updatedAtMs: 600,
        },
      ],
      { 'custom-dua-deleted-locally': 700 },
      {
        isDeltaCloud: true,
        dirtyLocalIds: new Set(['custom-dua-dirty']),
      }
    );

    expect(res.mergedLocal.map((d) => d.id)).toEqual([
      'custom-dua-untouched',
      'custom-dua-dirty',
      'custom-dua-from-other-device',
    ]);
    // Must NOT re-upload untouched local record
    expect(res.toUploadActive.map((d) => d.id)).toEqual(['custom-dua-dirty']);
    // Must upload tombstone even though deleted doc wasn't in the delta pull
    expect(res.toUploadTombstones).toEqual([
      { id: 'custom-dua-deleted-locally', updatedAtMs: 700 },
    ]);
  });

  it('mergeRoutines preserves untouched local routines without re-uploading and propagates tombstones under delta pull', () => {
    const untouched: Routine = {
      id: 'r-untouched',
      title: 'সকালের আমল',
      assignedDays: [0, 1, 2, 3, 4, 5, 6],
      surahIds: [1],
      createdAt: 100,
      updatedAt: 100,
    };
    const dirtyLocal: Routine = {
      id: 'r-dirty',
      title: 'রাতের আমল',
      assignedDays: [],
      surahIds: [67],
      createdAt: 200,
      updatedAt: 500,
    };

    const res = mergeRoutines(
      [untouched, dirtyLocal],
      [
        {
          id: 'r-remote-new',
          title: 'জুমুআ',
          assignedDays: [5],
          surahIds: [18],
          createdAt: 300,
          updatedAtMs: 600,
        },
      ],
      { 'r-deleted-locally': 700 },
      {
        isDeltaCloud: true,
        dirtyLocalIds: new Set(['r-dirty']),
      }
    );

    expect(res.mergedLocal.map((r) => r.id)).toEqual([
      'r-untouched',
      'r-dirty',
      'r-remote-new',
    ]);
    expect(res.toUploadActive.map((r) => r.id)).toEqual(['r-dirty']);
    expect(res.toUploadTombstones).toEqual([
      { id: 'r-deleted-locally', updatedAtMs: 700 },
    ]);
  });

  it('mergeReadingHistory avoids re-uploading untouched historical days during delta pull', () => {
    const oldDay: ReadingHistory = {
      date: '2026-01-01',
      ayahsCount: 50,
      routinesCompleted: ['r1'],
    };
    const dirtyToday: ReadingHistory = {
      date: '2026-12-23',
      ayahsCount: 20,
      routinesCompleted: [],
    };

    const res = mergeReadingHistory(
      [oldDay, dirtyToday],
      [
        {
          date: '2026-12-22',
          ayahsCount: 15,
          routinesCompleted: ['r2'],
          updatedAtMs: 500,
        },
      ],
      {
        isDeltaCloud: true,
        dirtyLocalDates: new Set(['2026-12-23']),
        preferLocalForDates: new Set(['2026-12-23']),
      }
    );

    expect(res.mergedLocal.map((h) => h.date)).toEqual([
      '2026-01-01',
      '2026-12-22',
      '2026-12-23',
    ]);
    expect(res.toUpload.map((h) => h.date)).toEqual(['2026-12-23']);
  });
});

