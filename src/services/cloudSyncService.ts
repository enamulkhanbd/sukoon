import { useSyncExternalStore } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore/lite';
import {
  DEFAULT_SETTINGS,
  db,
  getTodayDateKey,
  normalizeHistoryRecord,
  runWithoutPersonalSyncHooks,
  subscribePersonalDataChanges,
  type GlobalLastRead,
  type RoutineProgress,
} from '../db/database';
import { hydrateCustomDuasFromDb } from './customDuas';
import {
  isCustomDuaId,
  normalizeStoredCustomDua,
  type CustomDua,
} from './customDuaSnapshot';
import {
  buildSafeLocalSettings,
  computeAutoSyncFailureBackoff,
  determineSignInSyncDecision,
  extractFirestoreTimestampMs,
  hasMeaningfulLocalPersonalData,
  mergeCustomDuas,
  mergeGlobalLastRead,
  mergeQazaProfile,
  mergeReadingHistory,
  mergeRoutineProgress,
  mergeRoutines,
  mergeSettings,
  sanitizeCloudQazaProfile,
  shouldRunAutoSyncCheck,
  shouldSkipFullSyncFromRootGate,
  stripUndefinedDeep,
  toCloudQazaPayload,
  toCloudSettingsPayload,
  type AutoSyncReason,
  type CloudCustomDuaDoc,
  type CloudHistoryDoc,
  type CloudRootDoc,
  type CloudRoutineDoc,
} from './cloudSyncMerge';
import {
  getFirestoreDb,
  isFirebaseConfigured,
  loadFirebaseAuth,
} from './firebase';

const SYNC_META_STORAGE_KEY = 'sukoon-cloud-sync-meta-v1';
const REDIRECT_PENDING_KEY = 'sukoon-cloud-redirect-pending';
const FIRESTORE_BATCH_LIMIT = 400;

export interface CloudAuthUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}

export interface PendingAccountConflict {
  previousUid: string;
  previousEmail: string | null;
  newUid: string;
  newEmail: string | null;
  newDisplayName: string | null;
}

export interface CloudSyncState {
  configured: boolean;
  authReady: boolean;
  signingIn: boolean;
  syncing: boolean;
  user: CloudAuthUser | null;
  lastSyncedAt: number | null;
  lastSyncedEmail: string | null;
  error: string | null;
  pendingAccountConflict: PendingAccountConflict | null;
}

interface StoredSyncMeta {
  lastSyncedUid: string | null;
  lastSyncedEmail: string | null;
  lastSyncedAt: number | null;
  lastCloudUpdatedAtMs: number | null;
  lastAutoCheckAt: number | null;
  autoSyncPausedUntilMs: number | null;
  localDirty: boolean;
  dirtySettingsLists: boolean;
  dirtyHistoryDates: string[];
  authHintSignedIn: boolean;
  deletedCustomDuas: Record<string, number>;
  deletedRoutines: Record<string, number>;
}

function defaultSyncMeta(): StoredSyncMeta {
  return {
    lastSyncedUid: null,
    lastSyncedEmail: null,
    lastSyncedAt: null,
    lastCloudUpdatedAtMs: null,
    lastAutoCheckAt: null,
    autoSyncPausedUntilMs: null,
    localDirty: false,
    dirtySettingsLists: false,
    dirtyHistoryDates: [],
    authHintSignedIn: false,
    deletedCustomDuas: {},
    deletedRoutines: {},
  };
}

function loadSyncMeta(): StoredSyncMeta {
  try {
    const raw = window.localStorage.getItem(SYNC_META_STORAGE_KEY);
    if (!raw) {
      return defaultSyncMeta();
    }
    const parsed = JSON.parse(raw) as Partial<StoredSyncMeta>;
    const lastSyncedUid =
      typeof parsed.lastSyncedUid === 'string' ? parsed.lastSyncedUid : null;
    return {
      lastSyncedUid,
      lastSyncedEmail:
        typeof parsed.lastSyncedEmail === 'string'
          ? parsed.lastSyncedEmail
          : null,
      lastSyncedAt:
        typeof parsed.lastSyncedAt === 'number' ? parsed.lastSyncedAt : null,
      lastCloudUpdatedAtMs:
        typeof parsed.lastCloudUpdatedAtMs === 'number' &&
        Number.isFinite(parsed.lastCloudUpdatedAtMs)
          ? parsed.lastCloudUpdatedAtMs
          : null,
      lastAutoCheckAt:
        typeof parsed.lastAutoCheckAt === 'number' &&
        Number.isFinite(parsed.lastAutoCheckAt)
          ? parsed.lastAutoCheckAt
          : null,
      autoSyncPausedUntilMs:
        typeof parsed.autoSyncPausedUntilMs === 'number' &&
        Number.isFinite(parsed.autoSyncPausedUntilMs)
          ? parsed.autoSyncPausedUntilMs
          : null,
      localDirty: parsed.localDirty === true,
      dirtySettingsLists: parsed.dirtySettingsLists === true,
      dirtyHistoryDates: Array.isArray(parsed.dirtyHistoryDates)
        ? parsed.dirtyHistoryDates
            .filter(
              (d): d is string =>
                typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)
            )
            .slice(0, 400)
        : [],
      authHintSignedIn:
        typeof parsed.authHintSignedIn === 'boolean'
          ? parsed.authHintSignedIn
          : lastSyncedUid !== null,
      deletedCustomDuas:
        parsed.deletedCustomDuas && typeof parsed.deletedCustomDuas === 'object'
          ? parsed.deletedCustomDuas
          : {},
      deletedRoutines:
        parsed.deletedRoutines && typeof parsed.deletedRoutines === 'object'
          ? parsed.deletedRoutines
          : {},
    };
  } catch {
    return defaultSyncMeta();
  }
}

function saveSyncMeta(meta: StoredSyncMeta): void {
  try {
    window.localStorage.setItem(SYNC_META_STORAGE_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage quota / private browsing errors
  }
}

let syncMeta: StoredSyncMeta =
  typeof window !== 'undefined' ? loadSyncMeta() : defaultSyncMeta();

let state: CloudSyncState = {
  configured: isFirebaseConfigured(),
  authReady: !isFirebaseConfigured(),
  signingIn: false,
  syncing: false,
  user: null,
  lastSyncedAt: syncMeta.lastSyncedAt,
  lastSyncedEmail: syncMeta.lastSyncedEmail,
  error: null,
  pendingAccountConflict: null,
};

const listeners = new Set<() => void>();

function updateState(patch: Partial<CloudSyncState>): void {
  state = { ...state, ...patch };
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeCloudSyncState(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getCloudSyncState(): CloudSyncState {
  return state;
}

export function useCloudSyncState(): CloudSyncState {
  return useSyncExternalStore(subscribeCloudSyncState, getCloudSyncState);
}

let authInitPromise: Promise<void> | null = null;
let authUnsubscribe: (() => void) | null = null;
let cachedAuthLoaded: Awaited<ReturnType<typeof loadFirebaseAuth>> = null;
let personalHooksAttached = false;
let syncInFlight = false;
let autoSyncEnabled = false;
let localMutationSeq = 0;
let dirtyFlushTimer: ReturnType<typeof setTimeout> | null = null;
let consecutiveSyncFailures = 0;

const DIRTY_FLUSH_DEBOUNCE_MS = 60 * 1000;

function clearDirtyFlushTimer(): void {
  if (dirtyFlushTimer !== null) {
    clearTimeout(dirtyFlushTimer);
    dirtyFlushTimer = null;
  }
}

function isAutoSyncPaused(nowMs: number = Date.now()): boolean {
  return (
    typeof syncMeta.autoSyncPausedUntilMs === 'number' &&
    nowMs < syncMeta.autoSyncPausedUntilMs
  );
}

function recordAutoSyncFailure(errorCode: string): {
  pauseMs: number;
  scheduleAutoRetry: boolean;
} {
  consecutiveSyncFailures += 1;
  const backoff = computeAutoSyncFailureBackoff({
    errorCode,
    consecutiveFailures: consecutiveSyncFailures,
  });
  const pausedUntil = Date.now() + backoff.pauseMs;
  syncMeta = {
    ...syncMeta,
    autoSyncPausedUntilMs: pausedUntil,
  };
  saveSyncMeta(syncMeta);
  return backoff;
}

function scheduleDebouncedDirtyFlush(
  delayMs: number = DIRTY_FLUSH_DEBOUNCE_MS,
  bypassPauseCheck = false
): void {
  if (!autoSyncEnabled || !state.user || state.pendingAccountConflict) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  if (!bypassPauseCheck && isAutoSyncPaused()) return;
  clearDirtyFlushTimer();
  dirtyFlushTimer = setTimeout(() => {
    dirtyFlushTimer = null;
    if (autoSyncEnabled && state.user && hasPendingLocalChanges()) {
      void triggerAutoCloudSync('dirty-flush');
    }
  }, delayMs);
}

// Track local changes so the next sync prefers those edits (persisted in syncMeta across reloads).
const dirtyHistoryDatesWhileSynced = new Set<string>(syncMeta.dirtyHistoryDates);
let dirtySettingsListsWhileSynced = syncMeta.dirtySettingsLists;

const SYNC_OPERATION_TIMEOUT_MS = 30 * 1000;

function withSyncTimeout<T>(promise: Promise<T>, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Sync timeout (${label})`));
    }, SYNC_OPERATION_TIMEOUT_MS);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function getFirebaseErrorCode(err: unknown): string {
  return err && typeof err === 'object' && 'code' in err
    ? String((err as { code?: unknown }).code ?? '')
    : '';
}

async function refreshAuthTokenSilently(): Promise<boolean> {
  try {
    const authMod = await loadFirebaseAuth();
    if (authMod?.auth.currentUser) {
      await authMod.auth.currentUser.getIdToken(true);
      return true;
    }
  } catch {
    // Ignore — caller handles unauthenticated state
  }
  return false;
}

function hasPendingLocalChanges(): boolean {
  return (
    syncMeta.localDirty ||
    dirtyHistoryDatesWhileSynced.size > 0 ||
    dirtySettingsListsWhileSynced ||
    Object.keys(syncMeta.deletedCustomDuas).length > 0 ||
    Object.keys(syncMeta.deletedRoutines).length > 0
  );
}

function ensurePersonalMutationObserver(): void {
  if (personalHooksAttached) return;
  personalHooksAttached = true;

  subscribePersonalDataChanges((event) => {
    const now = Date.now();
    localMutationSeq += 1;
    let nextMeta: StoredSyncMeta = syncMeta.localDirty
      ? syncMeta
      : { ...syncMeta, localDirty: true };
    let metaChanged = !syncMeta.localDirty;

    const isActivelySyncedUser =
      Boolean(state.user) &&
      !state.pendingAccountConflict &&
      syncMeta.lastSyncedUid === state.user?.uid;

    if (event.op === 'delete') {
      if (event.table === 'customDuas' && isCustomDuaId(event.key)) {
        nextMeta = {
          ...nextMeta,
          deletedCustomDuas: { ...nextMeta.deletedCustomDuas, [event.key]: now },
        };
        metaChanged = true;
      } else if (event.table === 'routines' && event.key) {
        nextMeta = {
          ...nextMeta,
          deletedRoutines: { ...nextMeta.deletedRoutines, [event.key]: now },
        };
        metaChanged = true;
      }
    } else if (event.op === 'write') {
      if (event.table === 'customDuas' && event.key in nextMeta.deletedCustomDuas) {
        const nextDel = { ...nextMeta.deletedCustomDuas };
        delete nextDel[event.key];
        nextMeta = { ...nextMeta, deletedCustomDuas: nextDel };
        metaChanged = true;
      } else if (event.table === 'routines' && event.key in nextMeta.deletedRoutines) {
        const nextDel = { ...nextMeta.deletedRoutines };
        delete nextDel[event.key];
        nextMeta = { ...nextMeta, deletedRoutines: nextDel };
        metaChanged = true;
      }

      if (isActivelySyncedUser) {
        if (event.table === 'readingHistory' && event.key) {
          if (!dirtyHistoryDatesWhileSynced.has(event.key)) {
            dirtyHistoryDatesWhileSynced.add(event.key);
            nextMeta = {
              ...nextMeta,
              dirtyHistoryDates: Array.from(dirtyHistoryDatesWhileSynced).slice(0, 400),
            };
            metaChanged = true;
          }
        } else if (event.table === 'settings') {
          dirtySettingsListsWhileSynced = true;
          if (!nextMeta.dirtySettingsLists) {
            nextMeta = { ...nextMeta, dirtySettingsLists: true };
            metaChanged = true;
          }
        }
      }
    }

    if (metaChanged) {
      syncMeta = nextMeta;
      saveSyncMeta(syncMeta);
    }

    scheduleDebouncedDirtyFlush();
  });
}

export function initLocalSyncTracking(): void {
  ensurePersonalMutationObserver();
}

interface CloudRootFetchResult {
  rootDoc: CloudRootDoc | null;
  rootUpdatedAtMs: number | null;
}

async function fetchCloudRootDoc(uid: string): Promise<CloudRootFetchResult> {
  const firestore = getFirestoreDb();
  if (!firestore) {
    throw new Error('ক্লাউড সংযোগ প্রস্তুত নয়।');
  }
  const rootSnap = await withSyncTimeout(
    getDoc(doc(firestore, 'userSync', uid)),
    'root-getDoc'
  );
  if (!rootSnap.exists()) {
    return { rootDoc: null, rootUpdatedAtMs: null };
  }
  const rootDoc = rootSnap.data() as CloudRootDoc;
  return {
    rootDoc,
    rootUpdatedAtMs: extractFirestoreTimestampMs(rootDoc.updatedAt),
  };
}

async function fetchCloudSnapshot(
  uid: string,
  preloadedRoot?: CloudRootFetchResult
): Promise<{
  rootDoc: CloudRootDoc | null;
  rootUpdatedAtMs: number | null;
  customDuas: CloudCustomDuaDoc[];
  routines: CloudRoutineDoc[];
  readingHistory: CloudHistoryDoc[];
}> {
  const firestore = getFirestoreDb();
  if (!firestore) {
    throw new Error('ক্লাউড সংযোগ প্রস্তুত নয়।');
  }

  const customDuasCol = collection(firestore, 'userSync', uid, 'customDuas');
  const routinesCol = collection(firestore, 'userSync', uid, 'routines');
  const historyCol = collection(firestore, 'userSync', uid, 'readingHistory');

  const [rootResult, customDuasSnap, routinesSnap, historySnap] =
    await withSyncTimeout(
      Promise.all([
        preloadedRoot ? Promise.resolve(preloadedRoot) : fetchCloudRootDoc(uid),
        getDocs(customDuasCol),
        getDocs(routinesCol),
        getDocs(historyCol),
      ]),
      'fetch-snapshot'
    );

  const { rootDoc, rootUpdatedAtMs } = rootResult;

  const customDuas: CloudCustomDuaDoc[] = [];
  customDuasSnap.forEach((snap) => {
    const data = snap.data() as Partial<CloudCustomDuaDoc>;
    customDuas.push({
      ...data,
      id: typeof data.id === 'string' ? data.id : snap.id,
      updatedAtMs:
        typeof data.updatedAtMs === 'number' ? data.updatedAtMs : 0,
    });
  });

  const routines: CloudRoutineDoc[] = [];
  routinesSnap.forEach((snap) => {
    const data = snap.data() as Partial<CloudRoutineDoc>;
    routines.push({
      ...data,
      id: typeof data.id === 'string' ? data.id : snap.id,
      updatedAtMs:
        typeof data.updatedAtMs === 'number' ? data.updatedAtMs : 0,
    });
  });

  const readingHistory: CloudHistoryDoc[] = [];
  historySnap.forEach((snap) => {
    const data = snap.data() as Partial<CloudHistoryDoc>;
    const date = typeof data.date === 'string' ? data.date : snap.id;
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      readingHistory.push({
        ...(normalizeHistoryRecord(date, data) as CloudHistoryDoc),
        updatedAtMs:
          typeof data.updatedAtMs === 'number' ? data.updatedAtMs : 0,
      });
    }
  });

  return { rootDoc, rootUpdatedAtMs, customDuas, routines, readingHistory };
}

type QueuedWriteOp = {
  pathSegments: [string, string, string, string];
  payload: Record<string, unknown>;
};

async function commitBatchedWrites(ops: QueuedWriteOp[]): Promise<void> {
  if (ops.length === 0) return;
  const firestore = getFirestoreDb();
  if (!firestore) return;

  for (let i = 0; i < ops.length; i += FIRESTORE_BATCH_LIMIT) {
    const chunk = ops.slice(i, i + FIRESTORE_BATCH_LIMIT);
    const batch = writeBatch(firestore);
    for (const op of chunk) {
      const [c1, d1, c2, d2] = op.pathSegments;
      batch.set(doc(firestore, c1, d1, c2, d2), op.payload);
    }
    await withSyncTimeout(batch.commit(), 'batch-commit');
  }
}

function sanitizeItemCountMapForCloud(
  raw: Record<string, number> | undefined,
  maxVal = 100000
): Record<string, number> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Record<string, number> = {};
  let count = 0;
  for (const [k, v] of Object.entries(raw)) {
    if (!/^\d{1,3}$/.test(k)) continue;
    if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) continue;
    out[k] = Math.min(maxVal, Math.floor(v));
    count += 1;
    if (count >= 500) break;
  }
  return count > 0 ? out : undefined;
}

function sanitizeManualGrantedForCloud(
  raw: RoutineProgress['manualGrantedByItem']
): RoutineProgress['manualGrantedByItem'] {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: NonNullable<RoutineProgress['manualGrantedByItem']> = {};
  let count = 0;
  for (const [k, v] of Object.entries(raw)) {
    if (!/^\d{1,3}$/.test(k) || !v || typeof v !== 'object') continue;
    const entry: {
      dhikir?: number;
      duas?: number;
      ayahs?: number;
      checklist?: number;
    } = {};
    if (typeof v.dhikir === 'number' && v.dhikir > 0) {
      entry.dhikir = Math.min(100000, Math.floor(v.dhikir));
    }
    if (typeof v.duas === 'number' && v.duas > 0) {
      entry.duas = Math.min(1000, Math.floor(v.duas));
    }
    if (typeof v.ayahs === 'number' && v.ayahs > 0) {
      entry.ayahs = Math.min(10000, Math.floor(v.ayahs));
    }
    if (typeof v.checklist === 'number' && v.checklist > 0) {
      entry.checklist = Math.min(1000, Math.floor(v.checklist));
    }
    if (entry.dhikir || entry.duas || entry.ayahs || entry.checklist) {
      out[k] = entry;
      count += 1;
      if (count >= 500) break;
    }
  }
  return count > 0 ? out : undefined;
}

function sanitizeRoutineProgressForCloud(
  progressList: readonly RoutineProgress[]
): RoutineProgress[] {
  return progressList.slice(0, 200).map((p) =>
    stripUndefinedDeep({
      routineId: String(p.routineId).slice(0, 120),
      dayKey:
        typeof p.dayKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.dayKey)
          ? p.dayKey
          : getTodayDateKey(),
      lastReadSurah: Math.max(0, Math.min(114, Math.floor(p.lastReadSurah || 0))),
      lastReadAyah: Math.max(0, Math.min(286, Math.floor(p.lastReadAyah || 0))),
      lastReadDuaId:
        typeof p.lastReadDuaId === 'string' && p.lastReadDuaId
          ? p.lastReadDuaId.slice(0, 120)
          : undefined,
      lastReadItemIndex:
        typeof p.lastReadItemIndex === 'number' &&
        Number.isInteger(p.lastReadItemIndex) &&
        p.lastReadItemIndex >= 0 &&
        p.lastReadItemIndex <= 500
          ? p.lastReadItemIndex
          : undefined,
      lastItemCompleted:
        typeof p.lastItemCompleted === 'boolean'
          ? p.lastItemCompleted
          : undefined,
      completedItemIndexes: Array.isArray(p.completedItemIndexes)
        ? p.completedItemIndexes
            .filter((idx) => Number.isInteger(idx) && idx >= 0 && idx <= 500)
            .slice(0, 500)
        : undefined,
      itemEarnedDhikir: sanitizeItemCountMapForCloud(p.itemEarnedDhikir),
      itemEarnedDuas: sanitizeItemCountMapForCloud(p.itemEarnedDuas, 1000),
      itemEarnedAyahs: sanitizeItemCountMapForCloud(p.itemEarnedAyahs, 10000),
      manualGrantedByItem: sanitizeManualGrantedForCloud(p.manualGrantedByItem),
      completedAyahsCount: Math.max(
        0,
        Math.min(100000, Math.floor(p.completedAyahsCount || 0))
      ),
      totalAyahsCount: Math.max(
        0,
        Math.min(100000, Math.floor(p.totalAyahsCount || 0))
      ),
      percentage: Math.max(0, Math.min(100, Math.round(p.percentage || 0))),
      lastUpdated: Math.max(0, Math.floor(p.lastUpdated || Date.now())),
    })
  );
}

interface PerformCloudSyncOptions {
  silent?: boolean;
  preloadedRoot?: CloudRootFetchResult;
  skipWriteIfClean?: boolean;
  _retriedAuth?: boolean;
}

function diagnoseRootPayloadForRules(
  payload: Record<string, unknown>,
  uid: string
): string {
  const issues: string[] = [];
  const allowedRoot = new Set([
    'uid',
    'schemaVersion',
    'settings',
    'globalLastRead',
    'routineProgress',
    'qaza',
    'updatedAt',
  ]);
  for (const k of Object.keys(payload)) {
    if (!allowedRoot.has(k)) issues.push(`root.extra:${k}`);
  }
  if (payload.uid !== uid) issues.push('root.uid');
  if (payload.schemaVersion !== 1) issues.push('root.schemaVersion');
  if (!Array.isArray(payload.globalLastRead) || payload.globalLastRead.length > 120) {
    issues.push('root.globalLastRead');
  }
  if (!Array.isArray(payload.routineProgress) || payload.routineProgress.length > 200) {
    issues.push('root.routineProgress');
  }
  const s = payload.settings as Record<string, unknown> | undefined;
  if (!s || typeof s !== 'object') {
    issues.push('settings.missing');
  } else {
    const allowedSettings = new Set([
      'theme',
      'colorMode',
      'glassMode',
      'glassOpacity',
      'fontSize',
      'keepScreenAwake',
      'autoScrollSpeed',
      'showDuaTransliteration',
      'bookmarkedDuaIds',
      'bookmarkedTazkiyahIds',
      'bookmarkedAsmaIds',
      'memorizedAsmaIds',
      'fastingLocation',
      'fastingMethod',
      'fastingTimeFormat',
      'hijriOffsetDays',
      'hijriOffsetMode',
      'dailyGoalMinutes',
      'dismissedFeaturedCardIds',
      'userModifiedAt',
    ]);
    for (const k of Object.keys(s)) {
      if (!allowedSettings.has(k)) issues.push(`s.extra:${k}`);
    }
    const intCheck = (name: string, val: unknown, min: number, max: number) => {
      if (
        typeof val !== 'number' ||
        !Number.isInteger(val) ||
        Object.is(val, -0) ||
        val < min ||
        val > max
      ) {
        issues.push(`${name}=${String(val)}`);
      }
    };
    intCheck('s.glassOpacity', s.glassOpacity, 20, 96);
    intCheck('s.fontSize', s.fontSize, 14, 80);
    intCheck('s.autoScrollSpeed', s.autoScrollSpeed, 0, 10);
    intCheck('s.hijriOffsetDays', s.hijriOffsetDays, -5, 5);
    intCheck('s.dailyGoalMinutes', s.dailyGoalMinutes, 0, 1440);
    if ('userModifiedAt' in s) {
      intCheck('s.userModifiedAt', s.userModifiedAt, 1, 9999999999999);
    }
    const loc = s.fastingLocation as Record<string, unknown> | undefined;
    if (!loc || typeof loc !== 'object') {
      issues.push('s.loc.missing');
    } else {
      for (const k of Object.keys(loc)) {
        if (!['id', 'nameBn', 'latitude', 'longitude', 'timeZone'].includes(k)) {
          issues.push(`s.loc.extra:${k}`);
        }
      }
      if (typeof loc.id !== 'string' || loc.id.length < 1 || loc.id.length > 80) {
        issues.push('s.loc.id');
      }
      if (typeof loc.nameBn !== 'string' || loc.nameBn.length < 1 || loc.nameBn.length > 120) {
        issues.push('s.loc.nameBn');
      }
      if (typeof loc.latitude !== 'number' || !Number.isFinite(loc.latitude)) {
        issues.push('s.loc.lat');
      }
      if (typeof loc.longitude !== 'number' || !Number.isFinite(loc.longitude)) {
        issues.push('s.loc.lng');
      }
    }
  }
  if ('qaza' in payload && payload.qaza !== undefined) {
    const q = payload.qaza as Record<string, unknown>;
    const allowedQaza = new Set([
      'configured',
      'includeWitr',
      'includeFajrSunnat',
      'yearBasis',
      'dailyTargetWaqt',
      'initialCounts',
      'remainingCounts',
      'totalCompleted',
      'totalAddedAfterSetup',
      'setupDismissedOnHome',
      'createdAt',
      'updatedAt',
    ]);
    for (const k of Object.keys(q)) {
      if (!allowedQaza.has(k)) issues.push(`q.extra:${k}`);
    }
  }
  return issues.length > 0 ? issues.slice(0, 3).join(',') : 'js-ok';
}

async function performCloudSync(
  mode: 'merge' | 'replace-from-cloud',
  options?: PerformCloudSyncOptions
): Promise<boolean> {
  const activeUser = state.user;
  if (!activeUser || !isFirebaseConfigured()) return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    if (!options?.silent) {
      updateState({ error: 'ইন্টারনেট সংযোগ নেই। অনলাইনে এসে সিংক বাটন চাপুন।' });
    }
    return false;
  }

  if (syncInFlight) {
    return false;
  }

  syncInFlight = true;
  updateState(options?.silent ? { syncing: true } : { syncing: true, error: null });

  const mutationSeqAtStart = localMutationSeq;
  const hadLocalDirtyAtStart = hasPendingLocalChanges();
  const preferDatesSnapshot = new Set(dirtyHistoryDatesWhileSynced);
  const preferListsSnapshot = dirtySettingsListsWhileSynced;
  const deletedCustomDuasSnapshot = { ...syncMeta.deletedCustomDuas };
  const deletedRoutinesSnapshot = { ...syncMeta.deletedRoutines };
  const isSameSyncedUser = syncMeta.lastSyncedUid === activeUser.uid;
  let retryAfterAuthRefresh = false;
  let syncSucceeded = false;
  let syncStage = 'init';
  let lastRootPayload: Record<string, unknown> | null = null;
  let failureBackoff: { pauseMs: number; scheduleAutoRetry: boolean } | null =
    null;

  try {
    const firestore = getFirestoreDb();
    if (!firestore) throw new Error('Firestore প্রস্তুত নয়।');

    // Proactively refresh the Firebase Auth ID token on manual syncs so stale
    // tokens (e.g. after 18+ hours or browser sleep) don't trigger permission-denied.
    syncStage = 'auth-refresh';
    if (!options?.silent) {
      await refreshAuthTokenSilently();
    }

    syncStage = 'fetch-snapshot';
    const cloud = await fetchCloudSnapshot(
      activeUser.uid,
      options?.preloadedRoot
    );
    const cachedSurahCount = await db.cachedSurahs.count();
    const localOfflineDownloaded = cachedSurahCount >= 114;
    const todayKey = getTodayDateKey();

    if (mode === 'replace-from-cloud') {
      // Clean switch to the new Gmail account's cloud data without mixing previous account's local data
      const nextCustomDuas = cloud.customDuas
        .filter((c) => !c.deleted)
        .map((c) => normalizeStoredCustomDua({ ...c, updatedAt: c.updatedAtMs }))
        .filter((d): d is CustomDua => d !== null)
        .sort((a, b) => a.createdAt - b.createdAt);

      const { mergedLocal: nextRoutines } = mergeRoutines([], cloud.routines, {});
      const routineIdSet = new Set(nextRoutines.map((r) => r.id));

      const nextProgress = mergeRoutineProgress(
        [],
        cloud.rootDoc?.routineProgress ?? [],
        routineIdSet,
        todayKey
      );
      const nextLastRead = mergeGlobalLastRead(
        [],
        cloud.rootDoc?.globalLastRead ?? []
      );
      const { mergedLocal: nextHistory } = mergeReadingHistory(
        [],
        cloud.readingHistory
      );
      const nextSettings = cloud.rootDoc?.settings
        ? buildSafeLocalSettings(
            { ...DEFAULT_SETTINGS, ...cloud.rootDoc.settings },
            localOfflineDownloaded
          )
        : buildSafeLocalSettings(DEFAULT_SETTINGS, localOfflineDownloaded);
      const nextQaza = sanitizeCloudQazaProfile(cloud.rootDoc?.qaza);

      await runWithoutPersonalSyncHooks(async () => {
        await db.transaction(
          'rw',
          [
            db.customDuas,
            db.routines,
            db.routineProgress,
            db.globalLastRead,
            db.readingHistory,
            db.settings,
            db.qazaProfile,
          ],
          async () => {
            await db.customDuas.clear();
            await db.routines.clear();
            await db.routineProgress.clear();
            await db.globalLastRead.clear();
            await db.readingHistory.clear();
            await db.qazaProfile.clear();

            if (nextCustomDuas.length > 0) {
              await db.customDuas.bulkPut(nextCustomDuas);
            }
            if (nextRoutines.length > 0) {
              await db.routines.bulkPut(nextRoutines);
            }
            if (nextProgress.length > 0) {
              await db.routineProgress.bulkPut(nextProgress);
            }
            if (nextLastRead.length > 0) {
              await db.globalLastRead.bulkPut(nextLastRead);
            }
            if (nextHistory.length > 0) {
              await db.readingHistory.bulkPut(nextHistory);
            }
            if (nextQaza) {
              await db.qazaProfile.put(nextQaza);
            }
            await db.settings.put(nextSettings);
          }
        );
      });

      await hydrateCustomDuasFromDb();

      // Ensure root doc exists for brand-new account
      let nextCloudUpdatedAtMs = cloud.rootUpdatedAtMs;
      if (!cloud.rootDoc) {
        await withSyncTimeout(
          setDoc(doc(firestore, 'userSync', activeUser.uid), {
            uid: activeUser.uid,
            schemaVersion: 1,
            settings: toCloudSettingsPayload(nextSettings),
            globalLastRead: [],
            routineProgress: [],
            updatedAt: serverTimestamp(),
          }),
          'ক্লাউড প্রোফাইল তৈরি করতে সময় বেশি লাগছে।'
        );
        try {
          const freshRoot = await fetchCloudRootDoc(activeUser.uid);
          nextCloudUpdatedAtMs = freshRoot.rootUpdatedAtMs;
        } catch {
          nextCloudUpdatedAtMs = null;
        }
      }

      const syncedAt = Date.now();
      consecutiveSyncFailures = 0;
      syncSucceeded = true;
      dirtyHistoryDatesWhileSynced.clear();
      dirtySettingsListsWhileSynced = false;
      syncMeta = {
        lastSyncedUid: activeUser.uid,
        lastSyncedEmail: activeUser.email,
        lastSyncedAt: syncedAt,
        lastCloudUpdatedAtMs: nextCloudUpdatedAtMs,
        lastAutoCheckAt: syncedAt,
        autoSyncPausedUntilMs: null,
        localDirty: localMutationSeq !== mutationSeqAtStart,
        dirtySettingsLists: false,
        dirtyHistoryDates: [],
        authHintSignedIn: true,
        deletedCustomDuas: {},
        deletedRoutines: {},
      };
      saveSyncMeta(syncMeta);
      updateState({
        syncing: false,
        lastSyncedAt: syncedAt,
        lastSyncedEmail: activeUser.email,
        pendingAccountConflict: null,
        error: null,
      });
      return true;
    }

    // Smart-Merge Mode
    const [
      localCustomDuas,
      localRoutines,
      localProgress,
      localLastRead,
      localHistory,
      localSettings,
      localQaza,
    ] = await Promise.all([
      db.customDuas.toArray(),
      db.routines.toArray(),
      db.routineProgress.toArray(),
      db.globalLastRead.toArray(),
      db.readingHistory.toArray(),
      db.settings.get('app'),
      db.qazaProfile.get('default'),
    ]);

    const customMerge = mergeCustomDuas(
      localCustomDuas,
      cloud.customDuas,
      deletedCustomDuasSnapshot
    );
    const routineMerge = mergeRoutines(
      localRoutines,
      cloud.routines,
      deletedRoutinesSnapshot
    );
    const validRoutineIds = new Set(routineMerge.mergedLocal.map((r) => r.id));

    const mergedProgress = mergeRoutineProgress(
      localProgress,
      cloud.rootDoc?.routineProgress ?? [],
      validRoutineIds,
      todayKey
    );
    const mergedLastRead: GlobalLastRead[] = mergeGlobalLastRead(
      localLastRead,
      cloud.rootDoc?.globalLastRead ?? []
    );
    const historyMerge = mergeReadingHistory(
      localHistory,
      cloud.readingHistory,
      { preferLocalForDates: preferDatesSnapshot }
    );
    const mergedSettings = mergeSettings({
      localSettings,
      cloudSettings: cloud.rootDoc?.settings,
      localOfflineDownloaded,
      preferLocalLists: preferListsSnapshot,
      preferCloudLists: isSameSyncedUser && !preferListsSnapshot,
    });
    const mergedQaza = mergeQazaProfile(localQaza, cloud.rootDoc?.qaza);

    // Apply merged state locally without firing sync loop hooks
    await runWithoutPersonalSyncHooks(async () => {
      await db.transaction(
        'rw',
        [
          db.customDuas,
          db.routines,
          db.routineProgress,
          db.globalLastRead,
          db.readingHistory,
          db.settings,
          db.qazaProfile,
        ],
        async () => {
          await db.customDuas.clear();
          if (customMerge.mergedLocal.length > 0) {
            await db.customDuas.bulkPut(customMerge.mergedLocal);
          }

          await db.routines.clear();
          if (routineMerge.mergedLocal.length > 0) {
            await db.routines.bulkPut(routineMerge.mergedLocal);
          }

          await db.routineProgress.clear();
          if (mergedProgress.length > 0) {
            await db.routineProgress.bulkPut(mergedProgress);
          }

          await db.globalLastRead.clear();
          if (mergedLastRead.length > 0) {
            await db.globalLastRead.bulkPut(mergedLastRead);
          }

          await db.readingHistory.clear();
          if (historyMerge.mergedLocal.length > 0) {
            await db.readingHistory.bulkPut(historyMerge.mergedLocal);
          }

          if (mergedQaza) {
            await db.qazaProfile.put(mergedQaza);
          }

          await db.settings.put(mergedSettings);
        }
      );
    });

    await hydrateCustomDuasFromDb();

    // 1. Queue subcollection delta writes first so we know if cloud needs any update
    const nowMs = Date.now();
    const writeOps: QueuedWriteOp[] = [];

    for (const d of customMerge.toUploadActive) {
      writeOps.push({
        pathSegments: ['userSync', activeUser.uid, 'customDuas', d.id],
        payload: stripUndefinedDeep({
          id: d.id,
          titleBangla: d.titleBangla.slice(0, 300),
          arabic: d.arabic.slice(0, 25000),
          translationBangla: d.translationBangla.slice(0, 25000),
          transliteration: d.transliteration
            ? d.transliteration.slice(0, 25000)
            : undefined,
          repeatCount: Math.max(1, Math.min(10000, Math.floor(d.repeatCount || 1))),
          reference: d.reference ? d.reference.slice(0, 500) : undefined,
          createdAt: Math.max(1, Math.floor(d.createdAt || nowMs)),
          updatedAtMs: Math.max(1, Math.floor(d.updatedAt || nowMs)),
          updatedAt: serverTimestamp(),
        }),
      });
    }

    for (const tomb of customMerge.toUploadTombstones) {
      writeOps.push({
        pathSegments: ['userSync', activeUser.uid, 'customDuas', tomb.id],
        payload: {
          id: tomb.id,
          deleted: true,
          updatedAtMs: Math.max(1, Math.floor(tomb.updatedAtMs || nowMs)),
          updatedAt: serverTimestamp(),
        },
      });
    }

    for (const r of routineMerge.toUploadActive) {
      writeOps.push({
        pathSegments: ['userSync', activeUser.uid, 'routines', r.id],
        payload: stripUndefinedDeep({
          id: r.id,
          title: r.title.slice(0, 200),
          assignedDays: Array.from(
            new Set(
              r.assignedDays.filter(
                (day) => Number.isInteger(day) && day >= 0 && day <= 6
              )
            )
          ).slice(0, 7),
          surahIds: r.surahIds
            .filter((s) => Number.isInteger(s) && s >= 1 && s <= 114)
            .slice(0, 200),
          items: (r.items ?? []).slice(0, 200),
          sourceTemplateId: r.sourceTemplateId
            ? r.sourceTemplateId.slice(0, 120)
            : undefined,
          sourceTemplateVersion:
            typeof r.sourceTemplateVersion === 'number' &&
            Number.isInteger(r.sourceTemplateVersion) &&
            r.sourceTemplateVersion >= 1 &&
            r.sourceTemplateVersion <= 100000
              ? r.sourceTemplateVersion
              : undefined,
          sortOrder:
            typeof r.sortOrder === 'number' &&
            Number.isInteger(r.sortOrder) &&
            r.sortOrder >= 0 &&
            r.sortOrder <= 100000
              ? r.sortOrder
              : undefined,
          createdAt: Math.max(1, Math.floor(r.createdAt || nowMs)),
          updatedAtMs: Math.max(
            1,
            Math.floor(r.updatedAt ?? r.createdAt ?? nowMs)
          ),
          updatedAt: serverTimestamp(),
        }),
      });
    }

    for (const tomb of routineMerge.toUploadTombstones) {
      writeOps.push({
        pathSegments: ['userSync', activeUser.uid, 'routines', tomb.id],
        payload: {
          id: tomb.id,
          deleted: true,
          updatedAtMs: Math.max(1, Math.floor(tomb.updatedAtMs || nowMs)),
          updatedAt: serverTimestamp(),
        },
      });
    }

    for (const h of historyMerge.toUpload) {
      const normalized = normalizeHistoryRecord(h.date, h);
      writeOps.push({
        pathSegments: ['userSync', activeUser.uid, 'readingHistory', normalized.date],
        payload: stripUndefinedDeep({
          date: normalized.date,
          ayahsCount: Math.max(0, Math.min(1000000, normalized.ayahsCount)),
          routinesCompleted: normalized.routinesCompleted.slice(0, 200),
          dhikirCount: Math.max(
            0,
            Math.min(10000000, normalized.dhikirCount ?? 0)
          ),
          dhikirByDua: limitNumberMap(normalized.dhikirByDua ?? {}, 500),
          duasCompleted: (normalized.duasCompleted ?? []).slice(0, 500),
          duaCounts: limitNumberMap(normalized.duaCounts ?? {}, 500),
          checklistCount:
            typeof normalized.checklistCount === 'number' &&
            normalized.checklistCount > 0
              ? Math.min(10000, Math.floor(normalized.checklistCount))
              : undefined,
          readingSeconds: Math.max(
            0,
            Math.min(172800, normalized.readingSeconds ?? 0)
          ),
          goalMinutesTarget:
            typeof normalized.goalMinutesTarget === 'number' &&
            normalized.goalMinutesTarget >= 1 &&
            normalized.goalMinutesTarget <= 1440
              ? Math.floor(normalized.goalMinutesTarget)
              : undefined,
          qazaCompletedCount:
            typeof normalized.qazaCompletedCount === 'number' &&
            normalized.qazaCompletedCount > 0
              ? Math.min(1000, Math.floor(normalized.qazaCompletedCount))
              : undefined,
          qazaByWaqt:
            normalized.qazaByWaqt && Object.keys(normalized.qazaByWaqt).length > 0
              ? normalized.qazaByWaqt
              : undefined,
          updatedAtMs: nowMs,
          updatedAt: serverTimestamp(),
        }),
      });
    }

    // 2. Write root `/userSync/{uid}` + subcollection deltas only when needed
    const shouldWriteToCloud =
      !options?.skipWriteIfClean ||
      hadLocalDirtyAtStart ||
      writeOps.length > 0 ||
      cloud.rootDoc === null;

    let nextCloudUpdatedAtMs = cloud.rootUpdatedAtMs;
    if (shouldWriteToCloud) {
      const rootPayload = stripUndefinedDeep({
        uid: activeUser.uid,
        schemaVersion: 1,
        settings: toCloudSettingsPayload(mergedSettings),
        globalLastRead: mergedLastRead.slice(0, 120),
        routineProgress: sanitizeRoutineProgressForCloud(mergedProgress),
        qaza: mergedQaza ? toCloudQazaPayload(mergedQaza) : undefined,
        updatedAt: serverTimestamp(),
      });
      syncStage = 'root-write';
      lastRootPayload = rootPayload as Record<string, unknown>;
      await withSyncTimeout(
        setDoc(doc(firestore, 'userSync', activeUser.uid), rootPayload),
        'root-setDoc'
      );
      syncStage = 'batch-write';
      await commitBatchedWrites(writeOps);
      syncStage = 'root-verify';
      try {
        const freshRoot = await fetchCloudRootDoc(activeUser.uid);
        nextCloudUpdatedAtMs = freshRoot.rootUpdatedAtMs;
      } catch {
        nextCloudUpdatedAtMs = null;
      }
    }

    for (const d of preferDatesSnapshot) {
      dirtyHistoryDatesWhileSynced.delete(d);
    }
    if (preferListsSnapshot) {
      dirtySettingsListsWhileSynced = false;
    }

    const remainingDeletedCustomDuas: Record<string, number> = {};
    for (const [id, ts] of Object.entries(syncMeta.deletedCustomDuas)) {
      if (!(id in deletedCustomDuasSnapshot) || ts > deletedCustomDuasSnapshot[id]) {
        remainingDeletedCustomDuas[id] = ts;
      }
    }
    const remainingDeletedRoutines: Record<string, number> = {};
    for (const [id, ts] of Object.entries(syncMeta.deletedRoutines)) {
      if (!(id in deletedRoutinesSnapshot) || ts > deletedRoutinesSnapshot[id]) {
        remainingDeletedRoutines[id] = ts;
      }
    }

    const hasMidSyncMutations =
      localMutationSeq !== mutationSeqAtStart ||
      Object.keys(remainingDeletedCustomDuas).length > 0 ||
      Object.keys(remainingDeletedRoutines).length > 0;

    const syncedAt = Date.now();
    consecutiveSyncFailures = 0;
    syncSucceeded = true;
    syncMeta = {
      lastSyncedUid: activeUser.uid,
      lastSyncedEmail: activeUser.email,
      lastSyncedAt: syncedAt,
      lastCloudUpdatedAtMs: nextCloudUpdatedAtMs,
      lastAutoCheckAt: syncedAt,
      autoSyncPausedUntilMs: null,
      localDirty: hasMidSyncMutations,
      dirtySettingsLists: dirtySettingsListsWhileSynced,
      dirtyHistoryDates: Array.from(dirtyHistoryDatesWhileSynced).slice(0, 400),
      authHintSignedIn: true,
      deletedCustomDuas: remainingDeletedCustomDuas,
      deletedRoutines: remainingDeletedRoutines,
    };
    saveSyncMeta(syncMeta);

    updateState({
      syncing: false,
      lastSyncedAt: syncedAt,
      lastSyncedEmail: activeUser.email,
      pendingAccountConflict: null,
      error: null,
    });
    return true;
  } catch (err) {
    const code = getFirebaseErrorCode(err);
    if (import.meta.env.DEV) {
      console.error(`[CloudSync:${syncStage}]`, err);
    } else {
      console.warn(`[CloudSync] failed at ${syncStage} (${code || 'unknown'})`);
    }
    // On silent auto-sync, retry once after forcing an Auth token refresh when a stale token causes auth/permission errors.
    if (
      options?.silent &&
      !options?._retriedAuth &&
      (code === 'permission-denied' || code === 'unauthenticated')
    ) {
      const refreshed = await refreshAuthTokenSilently();
      if (refreshed) {
        retryAfterAuthRefresh = true;
      }
    }
    if (retryAfterAuthRefresh) {
      return false;
    }

    failureBackoff = recordAutoSyncFailure(code);

    let message = 'সিংক সম্পন্ন হয়নি। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।';
    if (code === 'resource-exhausted') {
      message =
        'আজকের ক্লাউড সার্ভার লিমিট পূর্ণ হয়েছে। আপনার সব ডেটা ডিভাইসে সুরক্ষিত আছে; কিছুক্ষণ পর আবার চেষ্টা করুন।';
    } else if (code === 'permission-denied') {
      const detail =
        syncStage === 'root-write' && lastRootPayload
          ? `${syncStage}:${diagnoseRootPayloadForRules(lastRootPayload, activeUser.uid)}`
          : syncStage;
      message = `ক্লাউড সিংক অনুমোদন পাওয়া যায়নি (${detail})। অনুগ্রহ করে পুনরায় লগইন করে চেষ্টা করুন।`;
    } else if (code === 'unauthenticated') {
      message = 'আপনার সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে পুনরায় Gmail দিয়ে লগইন করুন।';
    }

    if (options?.silent) {
      // Surface persistent auth/permission failures even on silent auto-sync so the user isn't left in the dark
      updateState(
        code === 'permission-denied' || code === 'unauthenticated'
          ? { syncing: false, error: message }
          : { syncing: false }
      );
      return false;
    }
    updateState({
      syncing: false,
      error: message,
    });
    return false;
  } finally {
    syncInFlight = false;
    if (retryAfterAuthRefresh) {
      void performCloudSync(mode, { ...options, _retriedAuth: true });
    } else if (syncSucceeded && hasPendingLocalChanges()) {
      scheduleDebouncedDirtyFlush();
    } else if (
      !syncSucceeded &&
      hasPendingLocalChanges() &&
      failureBackoff?.scheduleAutoRetry
    ) {
      scheduleDebouncedDirtyFlush(failureBackoff.pauseMs + 250, true);
    }
  }
}

function limitNumberMap(
  map: Readonly<Record<string, number>>,
  maxEntries: number
): Record<string, number> {
  const out: Record<string, number> = {};
  let count = 0;
  for (const [k, v] of Object.entries(map)) {
    if (!k || k.length > 120) continue;
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
      out[k] = Math.floor(v);
      count += 1;
      if (count >= maxEntries) break;
    }
  }
  return out;
}

let autoCheckInFlight = false;

function handleAuthenticatedUser(fbUser: CloudAuthUser): void {
  const prevUid = state.user?.uid ?? null;
  if (!syncMeta.authHintSignedIn) {
    syncMeta = { ...syncMeta, authHintSignedIn: true };
    saveSyncMeta(syncMeta);
  }
  updateState({
    user: fbUser,
    authReady: true,
    pendingAccountConflict: null,
    error: null,
  });

  if (autoSyncEnabled && prevUid !== fbUser.uid) {
    void triggerAutoCloudSync('startup');
  }
}

export async function ensureCloudAuthReady(): Promise<void> {
  if (!isFirebaseConfigured()) {
    updateState({ configured: false, authReady: true });
    return;
  }
  ensurePersonalMutationObserver();

  if (authInitPromise) return authInitPromise;

  authInitPromise = (async () => {
    try {
      const loaded = await loadFirebaseAuth();
      if (!loaded) {
        updateState({ configured: false, authReady: true });
        return;
      }
      cachedAuthLoaded = loaded;
      const { auth, authModule } = loaded;

      try {
        if (window.sessionStorage.getItem(REDIRECT_PENDING_KEY) === '1') {
          window.sessionStorage.removeItem(REDIRECT_PENDING_KEY);
          await authModule.getRedirectResult(auth);
        }
      } catch {
        // Ignore redirect resolution errors
      }

      authUnsubscribe?.();
      authUnsubscribe = authModule.onAuthStateChanged(auth, (fbUser) => {
        if (!fbUser) {
          dirtyHistoryDatesWhileSynced.clear();
          dirtySettingsListsWhileSynced = false;
          if (
            syncMeta.authHintSignedIn ||
            syncMeta.dirtySettingsLists ||
            syncMeta.dirtyHistoryDates.length > 0
          ) {
            syncMeta = {
              ...syncMeta,
              authHintSignedIn: false,
              dirtySettingsLists: false,
              dirtyHistoryDates: [],
            };
            saveSyncMeta(syncMeta);
          }
          updateState({
            user: null,
            authReady: true,
            syncing: false,
            pendingAccountConflict: null,
          });
          return;
        }

        handleAuthenticatedUser({
          uid: fbUser.uid,
          email: fbUser.email,
          displayName: fbUser.displayName,
          photoURL: fbUser.photoURL,
        });
      });
    } catch {
      updateState({ authReady: true });
    }
  })();

  return authInitPromise;
}

export async function signInWithGoogleForSync(): Promise<{
  ok: boolean;
  cancelled?: boolean;
  error?: string;
}> {
  if (!isFirebaseConfigured()) {
    return {
      ok: false,
      error: 'এই পরিবেশে ক্লাউড সিংক কনফিগার করা নেই।',
    };
  }

  updateState({ signingIn: true, error: null });
  try {
    // Use preloaded auth synchronously so signInWithPopup stays inside the user gesture
    // (critical on iOS/Safari/mobile PWAs to avoid popup-blocked -> cross-origin redirect).
    const loaded = cachedAuthLoaded ?? (await loadFirebaseAuth());
    if (!loaded) {
      updateState({ signingIn: false });
      return { ok: false, error: 'ক্লাউড লগইন প্রস্তুত করা যায়নি।' };
    }
    cachedAuthLoaded = loaded;
    void ensureCloudAuthReady();

    const { auth, authModule } = loaded;
    const provider = new authModule.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });

    try {
      await authModule.signInWithPopup(auth, provider);
      return { ok: true };
    } catch (err: unknown) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        try {
          window.sessionStorage.setItem(REDIRECT_PENDING_KEY, '1');
        } catch {
          // Ignore
        }
        await authModule.signInWithRedirect(auth, provider);
        return { ok: true };
      }
      if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request'
      ) {
        return { ok: false, cancelled: true };
      }
      if (code === 'auth/unauthorized-domain') {
        const msg =
          'এই ডোমেইনটি এখনো Firebase Authorized Domains-এ যুক্ত করা হয়নি।';
        updateState({ error: msg });
        return { ok: false, error: msg };
      }
      throw err;
    }
  } catch (err) {
    if (import.meta.env.DEV) {
      console.error('[CloudSyncSignIn]', err);
    }
    const msg = 'Gmail লগইন সম্পন্ন হয়নি। অনুগ্রহ করে আবার চেষ্টা করুন।';
    updateState({ error: msg });
    return { ok: false, error: msg };
  } finally {
    updateState({ signingIn: false });
  }
}

export async function signOutCloudSync(): Promise<void> {
  clearDirtyFlushTimer();
  consecutiveSyncFailures = 0;
  dirtyHistoryDatesWhileSynced.clear();
  dirtySettingsListsWhileSynced = false;
  if (
    syncMeta.authHintSignedIn ||
    syncMeta.dirtySettingsLists ||
    syncMeta.dirtyHistoryDates.length > 0 ||
    syncMeta.autoSyncPausedUntilMs !== null
  ) {
    syncMeta = {
      ...syncMeta,
      authHintSignedIn: false,
      dirtySettingsLists: false,
      dirtyHistoryDates: [],
      autoSyncPausedUntilMs: null,
    };
    saveSyncMeta(syncMeta);
  }
  const loaded = await loadFirebaseAuth();
  if (loaded) {
    await loaded.authModule.signOut(loaded.auth);
  }
  updateState({
    user: null,
    syncing: false,
    pendingAccountConflict: null,
    error: null,
  });
}

async function resolveSyncDecisionForActiveUser(): Promise<
  'merge' | 'replace-from-cloud' | null
> {
  if (!state.user || state.pendingAccountConflict) return null;
  const [customDuas, routines, readingHistory, globalLastRead, settings, qazaProfile] =
    await Promise.all([
      db.customDuas.toArray(),
      db.routines.toArray(),
      db.readingHistory.toArray(),
      db.globalLastRead.toArray(),
      db.settings.get('app'),
      db.qazaProfile.get('default'),
    ]);

  const decision = determineSignInSyncDecision({
    newUid: state.user.uid,
    lastSyncedUid: syncMeta.lastSyncedUid,
    lastSyncedEmail: syncMeta.lastSyncedEmail,
    hasLocalData: hasMeaningfulLocalPersonalData({
      customDuas,
      routines,
      readingHistory,
      globalLastRead,
      settings,
      qazaProfile,
    }),
  });

  if (decision.action === 'prompt-account-switch') {
    updateState({
      pendingAccountConflict: {
        previousUid: decision.previousUid,
        previousEmail: decision.previousEmail,
        newUid: state.user.uid,
        newEmail: state.user.email,
        newDisplayName: state.user.displayName,
      },
    });
    return null;
  }

  return decision.action;
}

export async function triggerManualCloudSync(): Promise<boolean> {
  const mode = await resolveSyncDecisionForActiveUser();
  if (!mode) return false;
  return performCloudSync(mode);
}

/**
 * Non-realtime lifecycle auto-sync with cooldown + 1-read Firestore root timestamp gate.
 * Costs 0 reads while on cooldown, 1 read + 0 writes when both cloud & local are unchanged,
 * and skips writing back on pure-pull merges when local had zero changes.
 */
export async function triggerAutoCloudSync(
  reason: AutoSyncReason
): Promise<boolean> {
  const activeUser = state.user;
  if (!activeUser || !isFirebaseConfigured() || state.pendingAccountConflict) {
    return false;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  if (syncInFlight || autoCheckInFlight) {
    return false;
  }

  const nowMs = Date.now();
  if (isAutoSyncPaused(nowMs)) {
    if (import.meta.env.DEV) {
      console.info(`[AutoCloudSync] skip (${reason}): failure backoff active`);
    }
    return false;
  }

  const hasLocalDirty = hasPendingLocalChanges();
  const isSameSyncedUser = syncMeta.lastSyncedUid === activeUser.uid;

  // For the same synced user, enforce lifecycle cooldowns; for a newly signed-in user
  // who has never synced on this device, allow immediate startup sync.
  if (
    isSameSyncedUser &&
    !shouldRunAutoSyncCheck({
      reason,
      nowMs,
      lastCheckAtMs: syncMeta.lastAutoCheckAt ?? syncMeta.lastSyncedAt,
      hasLocalDirty,
    })
  ) {
    if (import.meta.env.DEV) {
      console.info(`[AutoCloudSync] skip (${reason}): cooldown active`);
    }
    return false;
  }

  autoCheckInFlight = true;
  let mode: 'merge' | 'replace-from-cloud' | null = null;
  let preloadedRoot: CloudRootFetchResult | undefined;

  try {
    mode = await resolveSyncDecisionForActiveUser();
    if (!mode) return false;

    if (mode === 'merge' && isSameSyncedUser) {
      // 1-read timestamp gate: read ONLY `/userSync/{uid}` root doc first
      try {
        preloadedRoot = await fetchCloudRootDoc(activeUser.uid);
      } catch (rootErr) {
        const code = getFirebaseErrorCode(rootErr);
        if (code === 'permission-denied' || code === 'unauthenticated') {
          const refreshed = await refreshAuthTokenSilently();
          if (refreshed) {
            preloadedRoot = await fetchCloudRootDoc(activeUser.uid);
          } else {
            throw rootErr;
          }
        } else {
          throw rootErr;
        }
      }

      if (
        shouldSkipFullSyncFromRootGate({
          cloudRootExists: preloadedRoot.rootDoc !== null,
          cloudUpdatedAtMs: preloadedRoot.rootUpdatedAtMs,
          lastCloudUpdatedAtMs: syncMeta.lastCloudUpdatedAtMs,
          hasLocalDirty: hasPendingLocalChanges(),
          isSameSyncedUser: true,
        })
      ) {
        const verifiedAt = Date.now();
        consecutiveSyncFailures = 0;
        syncMeta = {
          ...syncMeta,
          lastAutoCheckAt: verifiedAt,
          lastSyncedAt: verifiedAt,
          autoSyncPausedUntilMs: null,
        };
        saveSyncMeta(syncMeta);
        updateState({
          lastSyncedAt: verifiedAt,
          error: null,
        });
        if (import.meta.env.DEV) {
          console.info(
            `[AutoCloudSync] skip (${reason}): 1-read gate up-to-date (cloud=${preloadedRoot.rootUpdatedAtMs})`
          );
        }
        return false;
      }
    }
  } catch (err) {
    const code = getFirebaseErrorCode(err);
    recordAutoSyncFailure(code);
    if (import.meta.env.DEV) {
      console.error('[AutoCloudSyncGate]', err);
    }
    return false;
  } finally {
    autoCheckInFlight = false;
  }

  clearDirtyFlushTimer();
  if (import.meta.env.DEV) {
    console.info(
      `[AutoCloudSync] running (${reason}, mode=${mode}, dirty=${hasPendingLocalChanges()})`
    );
  }
  return performCloudSync(mode, {
    silent: true,
    preloadedRoot,
    skipWriteIfClean: true,
  });
}

/**
 * Starts non-realtime lifecycle auto-sync:
 * - Pull/merge on app startup, tab visibility resume (with cooldown), and network reconnect
 * - Debounced push (15s after last edit) + background flush when leaving the tab/app
 */
export function initAutoCloudSync(): () => void {
  ensurePersonalMutationObserver();
  autoSyncEnabled = true;

  if (isFirebaseConfigured()) {
    if (state.user) {
      void triggerAutoCloudSync('startup');
    } else {
      // Always check existing Firebase Auth session in the background after DB is ready
      // so users already logged in on this browser always get startup auto-sync.
      void ensureCloudAuthReady();
    }
  }

  const handleVisibility = () => {
    if (document.visibilityState === 'hidden') {
      if (state.user && hasPendingLocalChanges()) {
        clearDirtyFlushTimer();
        void triggerAutoCloudSync('dirty-flush');
      }
      return;
    }
    if (document.visibilityState !== 'visible') return;
    if (state.user) {
      void triggerAutoCloudSync('visibility');
    } else if (isFirebaseConfigured()) {
      void ensureCloudAuthReady();
    }
  };

  const handleOnline = () => {
    if (state.user) {
      void triggerAutoCloudSync('online');
    } else if (isFirebaseConfigured()) {
      void ensureCloudAuthReady();
    }
  };

  document.addEventListener('visibilitychange', handleVisibility);
  window.addEventListener('online', handleOnline);

  return () => {
    autoSyncEnabled = false;
    clearDirtyFlushTimer();
    document.removeEventListener('visibilitychange', handleVisibility);
    window.removeEventListener('online', handleOnline);
  };
}

export async function resolveAccountConflict(
  choice: 'replace' | 'merge' | 'cancel'
): Promise<boolean> {
  if (!state.pendingAccountConflict || !state.user) return false;

  if (choice === 'cancel') {
    await signOutCloudSync();
    return true;
  }

  updateState({ pendingAccountConflict: null });
  if (choice === 'replace') {
    return performCloudSync('replace-from-cloud');
  }
  // Reset previous account's deletion tombstones before merging local records into the new account
  syncMeta = {
    ...syncMeta,
    deletedCustomDuas: {},
    deletedRoutines: {},
  };
  saveSyncMeta(syncMeta);
  return performCloudSync('merge');
}
