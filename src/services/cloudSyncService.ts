import { useSyncExternalStore } from 'react';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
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
  type ReadingHistory,
  type Routine,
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
  selectSyncStrategy,
  shouldRunAutoSyncCheck,
  stripUndefinedDeep,
  toCloudQazaPayload,
  toCloudSettingsPayload,
  type AutoSyncReason,
  type CloudCustomDuaDoc,
  type CloudHistoryDoc,
  type CloudRootDoc,
  type CloudRoutineDoc,
  type SyncStrategy,
} from './cloudSyncMerge';
import {
  getFirestoreDb,
  isFirebaseConfigured,
  loadFirebaseAuth,
} from './firebase';

const SYNC_META_STORAGE_KEY = 'sukoon-cloud-sync-meta-v1';
const REDIRECT_PENDING_KEY = 'sukoon-cloud-redirect-pending';
const CROSS_TAB_SYNC_LOCK_NAME = 'sukoon-cloud-sync-v1';
const FIRESTORE_BATCH_LIMIT = 400;
const DIRTY_TRACKING_VERSION = 2;
const MAX_TRACKED_DIRTY_KEYS = 400;
const DELTA_PULL_OVERLAP_MS = 10 * 1000; // 10s safety overlap around serverTimestamp boundary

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
  dirtyTrackingVersion: number;
  dirtyRoot: boolean;
  dirtySettingsLists: boolean;
  dirtyHistoryDates: string[];
  dirtyCustomDuaIds: string[];
  dirtyRoutineIds: string[];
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
    dirtyTrackingVersion: 1,
    dirtyRoot: false,
    dirtySettingsLists: false,
    dirtyHistoryDates: [],
    dirtyCustomDuaIds: [],
    dirtyRoutineIds: [],
    authHintSignedIn: false,
    deletedCustomDuas: {},
    deletedRoutines: {},
  };
}

function sanitizeStringIdList(raw: unknown, maxItems = MAX_TRACKED_DIRTY_KEYS): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= 160)
    .slice(0, maxItems);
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
      dirtyTrackingVersion:
        typeof parsed.dirtyTrackingVersion === 'number' &&
        Number.isInteger(parsed.dirtyTrackingVersion)
          ? parsed.dirtyTrackingVersion
          : 1,
      dirtyRoot: parsed.dirtyRoot === true,
      dirtySettingsLists: parsed.dirtySettingsLists === true,
      dirtyHistoryDates: Array.isArray(parsed.dirtyHistoryDates)
        ? parsed.dirtyHistoryDates
            .filter(
              (d): d is string =>
                typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)
            )
            .slice(0, MAX_TRACKED_DIRTY_KEYS)
        : [],
      dirtyCustomDuaIds: sanitizeStringIdList(parsed.dirtyCustomDuaIds),
      dirtyRoutineIds: sanitizeStringIdList(parsed.dirtyRoutineIds),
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
let activeSyncPromise: Promise<boolean> | null = null;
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

// Track local changes so the next sync prefers those edits and can push/pull deltas (persisted in syncMeta across reloads).
const dirtyHistoryDatesWhileSynced = new Set<string>(syncMeta.dirtyHistoryDates);
const dirtyCustomDuaIdsWhileSynced = new Set<string>(syncMeta.dirtyCustomDuaIds);
const dirtyRoutineIdsWhileSynced = new Set<string>(syncMeta.dirtyRoutineIds);
let dirtySettingsListsWhileSynced = syncMeta.dirtySettingsLists;
let dirtyRootWhileSynced = syncMeta.dirtyRoot;

function hydrateInMemoryDirtySetsFromMeta(meta: StoredSyncMeta): void {
  dirtyHistoryDatesWhileSynced.clear();
  for (const d of meta.dirtyHistoryDates) dirtyHistoryDatesWhileSynced.add(d);
  dirtyCustomDuaIdsWhileSynced.clear();
  for (const id of meta.dirtyCustomDuaIds) dirtyCustomDuaIdsWhileSynced.add(id);
  dirtyRoutineIdsWhileSynced.clear();
  for (const id of meta.dirtyRoutineIds) dirtyRoutineIdsWhileSynced.add(id);
  dirtySettingsListsWhileSynced = meta.dirtySettingsLists;
  dirtyRootWhileSynced = meta.dirtyRoot;
}

function reloadSyncMetaFromStorage(): void {
  if (typeof window === 'undefined') return;
  const fresh = loadSyncMeta();
  syncMeta = fresh;
  hydrateInMemoryDirtySetsFromMeta(fresh);
}

async function runWithCrossTabSyncLock<T>(
  fn: () => Promise<T>,
  options?: { waitIfBusy?: boolean }
): Promise<{ acquired: boolean; value?: T }> {
  const locks =
    typeof navigator !== 'undefined' &&
    navigator.locks &&
    typeof navigator.locks.request === 'function'
      ? navigator.locks
      : null;

  if (!locks) {
    const value = await fn();
    return { acquired: true, value };
  }

  return locks.request(
    CROSS_TAB_SYNC_LOCK_NAME,
    options?.waitIfBusy
      ? { mode: 'exclusive' }
      : { mode: 'exclusive', ifAvailable: true },
    async (lock) => {
      if (!lock) {
        return { acquired: false };
      }
      const value = await fn();
      return { acquired: true, value };
    }
  );
}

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
    dirtyRootWhileSynced ||
    dirtyHistoryDatesWhileSynced.size > 0 ||
    dirtyCustomDuaIdsWhileSynced.size > 0 ||
    dirtyRoutineIdsWhileSynced.size > 0 ||
    dirtySettingsListsWhileSynced ||
    Object.keys(syncMeta.deletedCustomDuas).length > 0 ||
    Object.keys(syncMeta.deletedRoutines).length > 0
  );
}

function isDirtyTrackingComplete(): boolean {
  return (
    syncMeta.dirtyTrackingVersion >= DIRTY_TRACKING_VERSION &&
    dirtyHistoryDatesWhileSynced.size < MAX_TRACKED_DIRTY_KEYS &&
    dirtyCustomDuaIdsWhileSynced.size < MAX_TRACKED_DIRTY_KEYS &&
    dirtyRoutineIdsWhileSynced.size < MAX_TRACKED_DIRTY_KEYS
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

    const markDirtyTrackingIncomplete = () => {
      if (nextMeta.dirtyTrackingVersion !== 1) {
        nextMeta = { ...nextMeta, dirtyTrackingVersion: 1 };
        metaChanged = true;
      }
    };

    const markRootDirty = () => {
      dirtyRootWhileSynced = true;
      if (!nextMeta.dirtyRoot) {
        nextMeta = { ...nextMeta, dirtyRoot: true };
        metaChanged = true;
      }
    };

    if (event.op === 'delete') {
      if (event.table === 'customDuas' && isCustomDuaId(event.key)) {
        if (dirtyCustomDuaIdsWhileSynced.delete(event.key)) {
          nextMeta = {
            ...nextMeta,
            dirtyCustomDuaIds: Array.from(dirtyCustomDuaIdsWhileSynced).slice(
              0,
              MAX_TRACKED_DIRTY_KEYS
            ),
          };
        }
        nextMeta = {
          ...nextMeta,
          deletedCustomDuas: { ...nextMeta.deletedCustomDuas, [event.key]: now },
        };
        metaChanged = true;
      } else if (event.table === 'routines' && event.key) {
        if (dirtyRoutineIdsWhileSynced.delete(event.key)) {
          nextMeta = {
            ...nextMeta,
            dirtyRoutineIds: Array.from(dirtyRoutineIdsWhileSynced).slice(
              0,
              MAX_TRACKED_DIRTY_KEYS
            ),
          };
        }
        nextMeta = {
          ...nextMeta,
          deletedRoutines: { ...nextMeta.deletedRoutines, [event.key]: now },
        };
        metaChanged = true;
      } else if (event.table === 'readingHistory') {
        markDirtyTrackingIncomplete();
      } else {
        markRootDirty();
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
            if (dirtyHistoryDatesWhileSynced.size >= MAX_TRACKED_DIRTY_KEYS) {
              markDirtyTrackingIncomplete();
            } else {
              dirtyHistoryDatesWhileSynced.add(event.key);
              nextMeta = {
                ...nextMeta,
                dirtyHistoryDates: Array.from(dirtyHistoryDatesWhileSynced).slice(
                  0,
                  MAX_TRACKED_DIRTY_KEYS
                ),
              };
              metaChanged = true;
            }
          }
        } else if (event.table === 'customDuas' && isCustomDuaId(event.key)) {
          if (!dirtyCustomDuaIdsWhileSynced.has(event.key)) {
            if (dirtyCustomDuaIdsWhileSynced.size >= MAX_TRACKED_DIRTY_KEYS) {
              markDirtyTrackingIncomplete();
            } else {
              dirtyCustomDuaIdsWhileSynced.add(event.key);
              nextMeta = {
                ...nextMeta,
                dirtyCustomDuaIds: Array.from(dirtyCustomDuaIdsWhileSynced).slice(
                  0,
                  MAX_TRACKED_DIRTY_KEYS
                ),
              };
              metaChanged = true;
            }
          }
        } else if (event.table === 'routines' && event.key) {
          if (!dirtyRoutineIdsWhileSynced.has(event.key)) {
            if (dirtyRoutineIdsWhileSynced.size >= MAX_TRACKED_DIRTY_KEYS) {
              markDirtyTrackingIncomplete();
            } else {
              dirtyRoutineIdsWhileSynced.add(event.key);
              nextMeta = {
                ...nextMeta,
                dirtyRoutineIds: Array.from(dirtyRoutineIdsWhileSynced).slice(
                  0,
                  MAX_TRACKED_DIRTY_KEYS
                ),
              };
              metaChanged = true;
            }
          }
        } else if (event.table === 'settings') {
          dirtySettingsListsWhileSynced = true;
          markRootDirty();
          if (!nextMeta.dirtySettingsLists) {
            nextMeta = { ...nextMeta, dirtySettingsLists: true };
            metaChanged = true;
          }
        } else {
          markRootDirty();
        }
      } else {
        // Offline/signed-out edits: trigger a safe full reconciliation on next sign-in
        markDirtyTrackingIncomplete();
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

interface CloudSnapshotResult {
  rootDoc: CloudRootDoc | null;
  rootUpdatedAtMs: number | null;
  customDuas: CloudCustomDuaDoc[];
  routines: CloudRoutineDoc[];
  readingHistory: CloudHistoryDoc[];
  isDelta: boolean;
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

function parseCloudSubcollectionSnaps(
  customDuasSnap: Awaited<ReturnType<typeof getDocs>>,
  routinesSnap: Awaited<ReturnType<typeof getDocs>>,
  historySnap: Awaited<ReturnType<typeof getDocs>>
): {
  customDuas: CloudCustomDuaDoc[];
  routines: CloudRoutineDoc[];
  readingHistory: CloudHistoryDoc[];
} {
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

  return { customDuas, routines, readingHistory };
}

async function fetchCloudSnapshot(
  uid: string,
  preloadedRoot?: CloudRootFetchResult
): Promise<CloudSnapshotResult> {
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
  const parsed = parseCloudSubcollectionSnaps(
    customDuasSnap,
    routinesSnap,
    historySnap
  );

  return { rootDoc, rootUpdatedAtMs, ...parsed, isDelta: false };
}

/**
 * Incremental delta pull: fetches only subcollection documents whose server
 * `updatedAt` timestamp is newer than `sinceMs - DELTA_PULL_OVERLAP_MS`.
 * Falls back cleanly to a full snapshot if Firestore rejects the query.
 */
async function fetchCloudDeltaSnapshot(
  uid: string,
  sinceMs: number,
  preloadedRoot?: CloudRootFetchResult
): Promise<CloudSnapshotResult> {
  const firestore = getFirestoreDb();
  if (!firestore) {
    throw new Error('ক্লাউড সংযোগ প্রস্তুত নয়।');
  }

  const cursorTs = Timestamp.fromMillis(
    Math.max(0, Math.floor(sinceMs - DELTA_PULL_OVERLAP_MS))
  );
  const customDuasQ = query(
    collection(firestore, 'userSync', uid, 'customDuas'),
    where('updatedAt', '>', cursorTs)
  );
  const routinesQ = query(
    collection(firestore, 'userSync', uid, 'routines'),
    where('updatedAt', '>', cursorTs)
  );
  const historyQ = query(
    collection(firestore, 'userSync', uid, 'readingHistory'),
    where('updatedAt', '>', cursorTs)
  );

  try {
    const [rootResult, customDuasSnap, routinesSnap, historySnap] =
      await withSyncTimeout(
        Promise.all([
          preloadedRoot ? Promise.resolve(preloadedRoot) : fetchCloudRootDoc(uid),
          getDocs(customDuasQ),
          getDocs(routinesQ),
          getDocs(historyQ),
        ]),
        'fetch-delta-snapshot'
      );

    const { rootDoc, rootUpdatedAtMs } = rootResult;
    const parsed = parseCloudSubcollectionSnaps(
      customDuasSnap,
      routinesSnap,
      historySnap
    );

    return { rootDoc, rootUpdatedAtMs, ...parsed, isDelta: true };
  } catch (err) {
    const code = getFirebaseErrorCode(err);
    if (code === 'failed-precondition') {
      return fetchCloudSnapshot(uid, preloadedRoot);
    }
    throw err;
  }
}

type QueuedWriteOp = {
  pathSegments: [string, string, string, string];
  payload: Record<string, unknown>;
};

function buildCustomDuaWriteOp(
  uid: string,
  d: CustomDua,
  nowMs: number
): QueuedWriteOp {
  return {
    pathSegments: ['userSync', uid, 'customDuas', d.id],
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
  };
}

function buildTombstoneWriteOp(
  uid: string,
  subcollection: 'customDuas' | 'routines',
  tomb: { id: string; updatedAtMs: number },
  nowMs: number
): QueuedWriteOp {
  return {
    pathSegments: ['userSync', uid, subcollection, tomb.id],
    payload: {
      id: tomb.id,
      deleted: true,
      updatedAtMs: Math.max(1, Math.floor(tomb.updatedAtMs || nowMs)),
      updatedAt: serverTimestamp(),
    },
  };
}

function buildRoutineWriteOp(
  uid: string,
  r: Routine,
  nowMs: number
): QueuedWriteOp {
  return {
    pathSegments: ['userSync', uid, 'routines', r.id],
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
  };
}

function buildHistoryWriteOp(
  uid: string,
  h: ReadingHistory,
  nowMs: number
): QueuedWriteOp {
  const normalized = normalizeHistoryRecord(h.date, h);
  return {
    pathSegments: ['userSync', uid, 'readingHistory', normalized.date],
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
  };
}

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
  strategy?: Exclude<SyncStrategy, 'skip'>;
  _retriedAuth?: boolean;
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

  const isSilent = Boolean(options?.silent);
  syncInFlight = true;
  if (!isSilent) {
    updateState({ syncing: true, error: null });
  }

  let resolveActiveSync!: (ok: boolean) => void;
  activeSyncPromise = new Promise<boolean>((resolve) => {
    resolveActiveSync = resolve;
  });

  const mutationSeqAtStart = localMutationSeq;
  const hadLocalDirtyAtStart = hasPendingLocalChanges();
  const preferDatesSnapshot = new Set(dirtyHistoryDatesWhileSynced);
  const dirtyCustomDuaIdsSnapshot = new Set(dirtyCustomDuaIdsWhileSynced);
  const dirtyRoutineIdsSnapshot = new Set(dirtyRoutineIdsWhileSynced);
  const preferListsSnapshot = dirtySettingsListsWhileSynced;
  const dirtyRootSnapshot = dirtyRootWhileSynced;
  const deletedCustomDuasSnapshot = { ...syncMeta.deletedCustomDuas };
  const deletedRoutinesSnapshot = { ...syncMeta.deletedRoutines };
  const isSameSyncedUser = syncMeta.lastSyncedUid === activeUser.uid;
  const strategy: Exclude<SyncStrategy, 'skip'> =
    mode === 'replace-from-cloud' ? 'full-merge' : (options?.strategy ?? 'full-merge');
  let retryAfterAuthRefresh = false;
  let syncSucceeded = false;
  let syncStage = 'init';
  let failureBackoff: { pauseMs: number; scheduleAutoRetry: boolean } | null =
    null;

  const finalizeDirtyTrackingAfterSync = (params: {
    nextCloudUpdatedAtMs: number | null;
    clearedAll: boolean;
  }): number => {
    if (params.clearedAll) {
      dirtyHistoryDatesWhileSynced.clear();
      dirtyCustomDuaIdsWhileSynced.clear();
      dirtyRoutineIdsWhileSynced.clear();
      dirtySettingsListsWhileSynced = false;
      dirtyRootWhileSynced = false;
    } else {
      for (const d of preferDatesSnapshot) {
        dirtyHistoryDatesWhileSynced.delete(d);
      }
      for (const id of dirtyCustomDuaIdsSnapshot) {
        dirtyCustomDuaIdsWhileSynced.delete(id);
      }
      for (const id of dirtyRoutineIdsSnapshot) {
        dirtyRoutineIdsWhileSynced.delete(id);
      }
      if (preferListsSnapshot && localMutationSeq === mutationSeqAtStart) {
        dirtySettingsListsWhileSynced = false;
      }
      if (dirtyRootSnapshot && localMutationSeq === mutationSeqAtStart) {
        dirtyRootWhileSynced = false;
      }
    }

    const remainingDeletedCustomDuas: Record<string, number> = {};
    if (!params.clearedAll) {
      for (const [id, ts] of Object.entries(syncMeta.deletedCustomDuas)) {
        if (!(id in deletedCustomDuasSnapshot) || ts > deletedCustomDuasSnapshot[id]) {
          remainingDeletedCustomDuas[id] = ts;
        }
      }
    }
    const remainingDeletedRoutines: Record<string, number> = {};
    if (!params.clearedAll) {
      for (const [id, ts] of Object.entries(syncMeta.deletedRoutines)) {
        if (!(id in deletedRoutinesSnapshot) || ts > deletedRoutinesSnapshot[id]) {
          remainingDeletedRoutines[id] = ts;
        }
      }
    }

    const hasMidSyncMutations =
      localMutationSeq !== mutationSeqAtStart ||
      dirtyHistoryDatesWhileSynced.size > 0 ||
      dirtyCustomDuaIdsWhileSynced.size > 0 ||
      dirtyRoutineIdsWhileSynced.size > 0 ||
      dirtySettingsListsWhileSynced ||
      dirtyRootWhileSynced ||
      Object.keys(remainingDeletedCustomDuas).length > 0 ||
      Object.keys(remainingDeletedRoutines).length > 0;

    const syncedAt = Date.now();
    consecutiveSyncFailures = 0;
    syncSucceeded = true;
    syncMeta = {
      lastSyncedUid: activeUser.uid,
      lastSyncedEmail: activeUser.email,
      lastSyncedAt: syncedAt,
      lastCloudUpdatedAtMs: params.nextCloudUpdatedAtMs,
      lastAutoCheckAt: syncedAt,
      autoSyncPausedUntilMs: null,
      localDirty: hasMidSyncMutations,
      dirtyTrackingVersion: DIRTY_TRACKING_VERSION,
      dirtyRoot: dirtyRootWhileSynced,
      dirtySettingsLists: dirtySettingsListsWhileSynced,
      dirtyHistoryDates: Array.from(dirtyHistoryDatesWhileSynced).slice(
        0,
        MAX_TRACKED_DIRTY_KEYS
      ),
      dirtyCustomDuaIds: Array.from(dirtyCustomDuaIdsWhileSynced).slice(
        0,
        MAX_TRACKED_DIRTY_KEYS
      ),
      dirtyRoutineIds: Array.from(dirtyRoutineIdsWhileSynced).slice(
        0,
        MAX_TRACKED_DIRTY_KEYS
      ),
      authHintSignedIn: true,
      deletedCustomDuas: remainingDeletedCustomDuas,
      deletedRoutines: remainingDeletedRoutines,
    };
    saveSyncMeta(syncMeta);

    updateState({
      ...(!isSilent ? { syncing: false } : {}),
      lastSyncedAt: syncedAt,
      lastSyncedEmail: activeUser.email,
      pendingAccountConflict: null,
      error: null,
    });
    return syncedAt;
  };

  try {
    const firestore = getFirestoreDb();
    if (!firestore) throw new Error('Firestore প্রস্তুত নয়।');

    // Proactively refresh the Firebase Auth ID token on manual syncs so stale
    // tokens (e.g. after 18+ hours or browser sleep) don't trigger permission-denied.
    syncStage = 'auth-refresh';
    if (!options?.silent) {
      await refreshAuthTokenSilently();
    }

    // Fast Push-Only Path: Cloud root timestamp is unchanged since our last sync,
    // so skip ALL subcollection reads and push only locally dirtied docs + root doc.
    if (mode === 'merge' && strategy === 'push-only') {
      syncStage = 'push-only-read-local';
      const dirtyCustomIds = Array.from(dirtyCustomDuaIdsSnapshot);
      const dirtyRoutineIds = Array.from(dirtyRoutineIdsSnapshot);
      const dirtyHistoryKeys = Array.from(preferDatesSnapshot);

      const [
        dirtyCustomDocs,
        dirtyRoutineDocs,
        dirtyHistoryDocs,
        localProgress,
        localLastRead,
        localSettings,
        localQaza,
      ] = await Promise.all([
        dirtyCustomIds.length > 0 ? db.customDuas.bulkGet(dirtyCustomIds) : Promise.resolve([]),
        dirtyRoutineIds.length > 0 ? db.routines.bulkGet(dirtyRoutineIds) : Promise.resolve([]),
        dirtyHistoryKeys.length > 0 ? db.readingHistory.bulkGet(dirtyHistoryKeys) : Promise.resolve([]),
        db.routineProgress.toArray(),
        db.globalLastRead.toArray(),
        db.settings.get('app'),
        db.qazaProfile.get('default'),
      ]);

      const nowMs = Date.now();
      const writeOps: QueuedWriteOp[] = [];

      for (const d of dirtyCustomDocs) {
        if (d) writeOps.push(buildCustomDuaWriteOp(activeUser.uid, d, nowMs));
      }
      for (const [id, ts] of Object.entries(deletedCustomDuasSnapshot)) {
        writeOps.push(
          buildTombstoneWriteOp(activeUser.uid, 'customDuas', { id, updatedAtMs: ts }, nowMs)
        );
      }
      for (const r of dirtyRoutineDocs) {
        if (r) writeOps.push(buildRoutineWriteOp(activeUser.uid, r, nowMs));
      }
      for (const [id, ts] of Object.entries(deletedRoutinesSnapshot)) {
        writeOps.push(
          buildTombstoneWriteOp(activeUser.uid, 'routines', { id, updatedAtMs: ts }, nowMs)
        );
      }
      for (const h of dirtyHistoryDocs) {
        if (h) writeOps.push(buildHistoryWriteOp(activeUser.uid, h, nowMs));
      }

      const cachedSurahCount = await db.cachedSurahs.count();
      const safeSettings = buildSafeLocalSettings(
        localSettings ?? DEFAULT_SETTINGS,
        cachedSurahCount >= 114
      );
      const rootPayload = stripUndefinedDeep({
        uid: activeUser.uid,
        schemaVersion: 1,
        settings: toCloudSettingsPayload(safeSettings),
        globalLastRead: localLastRead.slice(0, 120),
        routineProgress: sanitizeRoutineProgressForCloud(localProgress),
        qaza: localQaza ? toCloudQazaPayload(localQaza) : undefined,
        updatedAt: serverTimestamp(),
      });

      // Commit subcollections before updating root timestamp so other devices' delta pulls see them
      syncStage = 'batch-write';
      await commitBatchedWrites(writeOps);
      syncStage = 'root-write';
      await withSyncTimeout(
        setDoc(doc(firestore, 'userSync', activeUser.uid), rootPayload),
        'root-setDoc'
      );
      syncStage = 'root-verify';
      let nextCloudUpdatedAtMs: number | null =
        options?.preloadedRoot?.rootUpdatedAtMs ?? syncMeta.lastCloudUpdatedAtMs;
      try {
        const freshRoot = await fetchCloudRootDoc(activeUser.uid);
        nextCloudUpdatedAtMs = freshRoot.rootUpdatedAtMs;
      } catch {
        nextCloudUpdatedAtMs = null;
      }

      finalizeDirtyTrackingAfterSync({
        nextCloudUpdatedAtMs,
        clearedAll: false,
      });
      return true;
    }

    syncStage = strategy === 'delta-merge' ? 'fetch-delta-snapshot' : 'fetch-snapshot';
    const cloud =
      mode === 'merge' &&
      strategy === 'delta-merge' &&
      syncMeta.lastCloudUpdatedAtMs !== null
        ? await fetchCloudDeltaSnapshot(
            activeUser.uid,
            syncMeta.lastCloudUpdatedAtMs,
            options?.preloadedRoot
          )
        : await fetchCloudSnapshot(activeUser.uid, options?.preloadedRoot);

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

      finalizeDirtyTrackingAfterSync({
        nextCloudUpdatedAtMs,
        clearedAll: true,
      });
      return true;
    }

    // Smart-Merge Mode (Full or Incremental Delta)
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
      deletedCustomDuasSnapshot,
      {
        isDeltaCloud: cloud.isDelta,
        dirtyLocalIds: dirtyCustomDuaIdsSnapshot,
      }
    );
    const routineMerge = mergeRoutines(
      localRoutines,
      cloud.routines,
      deletedRoutinesSnapshot,
      {
        isDeltaCloud: cloud.isDelta,
        dirtyLocalIds: dirtyRoutineIdsSnapshot,
      }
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
      {
        preferLocalForDates: preferDatesSnapshot,
        isDeltaCloud: cloud.isDelta,
        dirtyLocalDates: preferDatesSnapshot,
      }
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
      writeOps.push(buildCustomDuaWriteOp(activeUser.uid, d, nowMs));
    }
    for (const tomb of customMerge.toUploadTombstones) {
      writeOps.push(buildTombstoneWriteOp(activeUser.uid, 'customDuas', tomb, nowMs));
    }
    for (const r of routineMerge.toUploadActive) {
      writeOps.push(buildRoutineWriteOp(activeUser.uid, r, nowMs));
    }
    for (const tomb of routineMerge.toUploadTombstones) {
      writeOps.push(buildTombstoneWriteOp(activeUser.uid, 'routines', tomb, nowMs));
    }
    for (const h of historyMerge.toUpload) {
      writeOps.push(buildHistoryWriteOp(activeUser.uid, h, nowMs));
    }

    // 2. Write subcollection deltas BEFORE root `/userSync/{uid}` timestamp bump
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
      syncStage = 'batch-write';
      await commitBatchedWrites(writeOps);
      syncStage = 'root-write';
      await withSyncTimeout(
        setDoc(doc(firestore, 'userSync', activeUser.uid), rootPayload),
        'root-setDoc'
      );
      syncStage = 'root-verify';
      try {
        const freshRoot = await fetchCloudRootDoc(activeUser.uid);
        nextCloudUpdatedAtMs = freshRoot.rootUpdatedAtMs;
      } catch {
        nextCloudUpdatedAtMs = null;
      }
    }

    finalizeDirtyTrackingAfterSync({
      nextCloudUpdatedAtMs,
      clearedAll: false,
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
      message = 'ক্লাউড সিংক অনুমোদন পাওয়া যায়নি। অনুগ্রহ করে পুনরায় লগইন করে চেষ্টা করুন।';
    } else if (code === 'unauthenticated') {
      message = 'আপনার সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে পুনরায় Gmail দিয়ে লগইন করুন।';
    }

    if (isSilent) {
      // Background auto-sync stays 100% invisible in UI (no spinner, no unexpected error text).
      // Backoff & console.warn diagnostics remain active per sukoon-sync-audit.
      return false;
    }
    updateState({
      syncing: false,
      error: message,
    });
    return false;
  } finally {
    syncInFlight = false;
    activeSyncPromise = null;
    resolveActiveSync(syncSucceeded);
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
          dirtyCustomDuaIdsWhileSynced.clear();
          dirtyRoutineIdsWhileSynced.clear();
          dirtySettingsListsWhileSynced = false;
          dirtyRootWhileSynced = false;
          if (
            syncMeta.authHintSignedIn ||
            syncMeta.dirtySettingsLists ||
            syncMeta.dirtyRoot ||
            syncMeta.dirtyHistoryDates.length > 0 ||
            syncMeta.dirtyCustomDuaIds.length > 0 ||
            syncMeta.dirtyRoutineIds.length > 0 ||
            syncMeta.dirtyTrackingVersion !== 1
          ) {
            syncMeta = {
              ...syncMeta,
              authHintSignedIn: false,
              dirtyTrackingVersion: 1,
              dirtyRoot: false,
              dirtySettingsLists: false,
              dirtyHistoryDates: [],
              dirtyCustomDuaIds: [],
              dirtyRoutineIds: [],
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
  dirtyCustomDuaIdsWhileSynced.clear();
  dirtyRoutineIdsWhileSynced.clear();
  dirtySettingsListsWhileSynced = false;
  dirtyRootWhileSynced = false;
  if (
    syncMeta.authHintSignedIn ||
    syncMeta.dirtySettingsLists ||
    syncMeta.dirtyRoot ||
    syncMeta.dirtyHistoryDates.length > 0 ||
    syncMeta.dirtyCustomDuaIds.length > 0 ||
    syncMeta.dirtyRoutineIds.length > 0 ||
    syncMeta.dirtyTrackingVersion !== 1 ||
    syncMeta.autoSyncPausedUntilMs !== null
  ) {
    syncMeta = {
      ...syncMeta,
      authHintSignedIn: false,
      dirtyTrackingVersion: 1,
      dirtyRoot: false,
      dirtySettingsLists: false,
      dirtyHistoryDates: [],
      dirtyCustomDuaIds: [],
      dirtyRoutineIds: [],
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

/**
 * Permanently deletes the signed-in user's cloud copy (root document and the
 * customDuas / routines / readingHistory sub-collections), then signs out so
 * auto-sync cannot upload the local data again. Local data on this device is
 * kept. The Google account itself is not deleted.
 */
export async function deleteCloudDataForActiveUser(): Promise<{
  ok: boolean;
  error?: string;
}> {
  const activeUser = state.user;
  const firestore = getFirestoreDb();
  if (!activeUser || !firestore || !isFirebaseConfigured()) {
    return { ok: false, error: 'ক্লাউড ডেটা মুছতে আগে Gmail দিয়ে সাইন-ইন করুন।' };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, error: 'ইন্টারনেট সংযোগ নেই। অনলাইনে এসে আবার চেষ্টা করুন।' };
  }
  if (syncInFlight || autoCheckInFlight) {
    return { ok: false, error: 'সিংক চলছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।' };
  }

  syncInFlight = true;
  clearDirtyFlushTimer();
  updateState({ syncing: true, error: null });
  try {
    const uid = activeUser.uid;
    for (const sub of ['customDuas', 'routines', 'readingHistory'] as const) {
      const snap = await withSyncTimeout(
        getDocs(collection(firestore, 'userSync', uid, sub)),
        `delete-list-${sub}`
      );
      for (let i = 0; i < snap.docs.length; i += 400) {
        const batch = writeBatch(firestore);
        for (const d of snap.docs.slice(i, i + 400)) {
          batch.delete(d.ref);
        }
        await withSyncTimeout(batch.commit(), `delete-batch-${sub}`);
      }
    }
    await withSyncTimeout(
      deleteDoc(doc(firestore, 'userSync', uid)),
      'delete-root'
    );
  } catch (err) {
    const code = getFirebaseErrorCode(err);
    syncInFlight = false;
    updateState({
      syncing: false,
      error: 'ক্লাউড ডেটা মোছা সম্পূর্ণ হয়নি। আবার চেষ্টা করুন।',
    });
    return {
      ok: false,
      error: `ক্লাউড ডেটা মোছা সম্পূর্ণ হয়নি (${code})। আবার চেষ্টা করুন।`,
    };
  }

  // Forget everything about the deleted cloud copy, then stop syncing.
  syncMeta = defaultSyncMeta();
  saveSyncMeta(syncMeta);
  syncInFlight = false;
  await signOutCloudSync();
  updateState({ lastSyncedAt: null, lastSyncedEmail: null });
  return { ok: true };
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
  if (activeSyncPromise) {
    await activeSyncPromise.catch(() => false);
  }
  const locked = await runWithCrossTabSyncLock(
    async () => {
      reloadSyncMetaFromStorage();
      const mode = await resolveSyncDecisionForActiveUser();
      if (!mode) return false;
      // Explicit manual sync always runs full reconciliation so users can repair/verify everything
      return performCloudSync(mode, { strategy: 'full-merge' });
    },
    { waitIfBusy: true }
  );
  return locked.value === true;
}

/**
 * Non-realtime lifecycle auto-sync with cross-tab lock, cooldown, 1-read root gate,
 * push-only fast path (0 subcollection reads when cloud is unchanged), and
 * incremental delta pull (`updatedAt > cursor`) when another device updated cloud.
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

  const locked = await runWithCrossTabSyncLock(
    async () => {
      // Pick up any sync completed moments ago by another open tab
      reloadSyncMetaFromStorage();
      const currentUser = state.user;
      if (!currentUser || state.pendingAccountConflict) {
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
      const isSameSyncedUser = syncMeta.lastSyncedUid === currentUser.uid;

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
      let strategy: SyncStrategy = 'full-merge';

      try {
        mode = await resolveSyncDecisionForActiveUser();
        if (!mode) return false;

        if (mode === 'merge' && isSameSyncedUser) {
          // 1-read timestamp gate: read ONLY `/userSync/{uid}` root doc first
          try {
            preloadedRoot = await fetchCloudRootDoc(currentUser.uid);
          } catch (rootErr) {
            const code = getFirebaseErrorCode(rootErr);
            if (code === 'permission-denied' || code === 'unauthenticated') {
              const refreshed = await refreshAuthTokenSilently();
              if (refreshed) {
                preloadedRoot = await fetchCloudRootDoc(currentUser.uid);
              } else {
                throw rootErr;
              }
            } else {
              throw rootErr;
            }
          }

          strategy = selectSyncStrategy({
            cloudRootExists: preloadedRoot.rootDoc !== null,
            cloudUpdatedAtMs: preloadedRoot.rootUpdatedAtMs,
            lastCloudUpdatedAtMs: syncMeta.lastCloudUpdatedAtMs,
            hasLocalDirty: hasPendingLocalChanges(),
            isSameSyncedUser: true,
            dirtyTrackingComplete: isDirtyTrackingComplete(),
          });

          if (strategy === 'skip') {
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
          `[AutoCloudSync] running (${reason}, mode=${mode}, strategy=${strategy}, dirty=${hasPendingLocalChanges()})`
        );
      }
      return performCloudSync(mode, {
        silent: true,
        preloadedRoot,
        skipWriteIfClean: true,
        strategy,
      });
    },
    { waitIfBusy: false }
  );

  if (!locked.acquired && import.meta.env.DEV) {
    console.info(`[AutoCloudSync] skip (${reason}): another tab holds sync lock`);
  }
  return locked.value === true;
}

/**
 * Starts non-realtime lifecycle auto-sync:
 * - Pull/merge on app startup, tab visibility resume (with cooldown), and network reconnect
 * - Debounced push (60s after last edit) + background flush when leaving the tab/app
 * - Cross-tab Web Locks + storage sync so multiple open tabs never race or duplicate reads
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

  const handleStorage = (e: StorageEvent) => {
    if (e.key !== SYNC_META_STORAGE_KEY || syncInFlight || autoCheckInFlight) {
      return;
    }
    reloadSyncMetaFromStorage();
    updateState({
      lastSyncedAt: syncMeta.lastSyncedAt,
      lastSyncedEmail: syncMeta.lastSyncedEmail,
    });
  };

  document.addEventListener('visibilitychange', handleVisibility);
  window.addEventListener('online', handleOnline);
  window.addEventListener('storage', handleStorage);

  return () => {
    autoSyncEnabled = false;
    clearDirtyFlushTimer();
    document.removeEventListener('visibilitychange', handleVisibility);
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('storage', handleStorage);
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
  const locked = await runWithCrossTabSyncLock(
    async () => {
      reloadSyncMetaFromStorage();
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
      return performCloudSync('merge', { strategy: 'full-merge' });
    },
    { waitIfBusy: true }
  );
  return locked.value === true;
}
