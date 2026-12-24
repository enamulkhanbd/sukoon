import {
  DEFAULT_SETTINGS,
  GLASS_PRESET_OPACITY,
  clampGlassOpacity,
  isRoutineProgressCurrent,
  normalizeHistoryRecord,
  normalizeThemeSettings,
  type GlobalLastRead,
  type GlassMode,
  type ReadingHistory,
  type Routine,
  type RoutineProgress,
  type Settings,
} from '../db/database';
import {
  DEFAULT_FASTING_LOCATION,
  resolveHijriOffsetSettings,
  type AsrMadhabPreference,
  type FastingCalculationMethod,
} from '../utils/fasting';
import {
  normalizeStoredCustomDua,
  type CustomDua,
} from './customDuaSnapshot';
import {
  QAZA_WAQT_KEYS,
  applyQazaLog,
  mergeQazaLogs,
  sanitizeQazaLog,
  sanitizeWaqtCounts,
  type QazaLog,
  type QazaProfile,
  type QazaWaqtCounts,
} from '../utils/qaza';

export interface CloudCustomDuaDoc {
  id: string;
  deleted?: boolean;
  titleBangla?: string;
  arabic?: string;
  transliteration?: string;
  translationBangla?: string;
  repeatCount?: number;
  reference?: string;
  createdAt?: number;
  updatedAtMs: number;
}

export interface CloudRoutineDoc {
  id: string;
  deleted?: boolean;
  title?: string;
  assignedDays?: number[];
  surahIds?: number[];
  items?: Routine['items'];
  sourceTemplateId?: string;
  sourceTemplateVersion?: number;
  sortOrder?: number;
  createdAt?: number;
  updatedAtMs: number;
}

export interface CloudHistoryDoc extends ReadingHistory {
  updatedAtMs?: number;
}

export interface CloudRootSettingsPayload {
  theme: Settings['theme'];
  colorMode: NonNullable<Settings['colorMode']>;
  glassMode: GlassMode;
  glassOpacity: number;
  fontSize: number;
  keepScreenAwake: boolean;
  autoScrollSpeed: number;
  showDuaTransliteration: boolean;
  bookmarkedDuaIds: string[];
  bookmarkedTazkiyahIds?: string[];
  bookmarkedAsmaIds?: string[];
  memorizedAsmaIds?: string[];
  fastingLocation: NonNullable<Settings['fastingLocation']>;
  fastingMethod: FastingCalculationMethod;
  asrMadhab?: AsrMadhabPreference;
  fastingTimeFormat: '12h' | '24h';
  hijriOffsetDays: number;
  hijriOffsetMode: NonNullable<Settings['hijriOffsetMode']>;
  dailyGoalMinutes: number;
  dismissedFeaturedCardIds: string[];
  userModifiedAt?: number;
}

export interface CloudQazaProfilePayload {
  configured: boolean;
  includeWitr: boolean;
  includeFajrSunnat?: boolean;
  yearBasis: 354 | 365;
  dailyTargetWaqt: number;
  initialCounts: QazaWaqtCounts;
  remainingCounts: QazaWaqtCounts;
  totalCompleted: number;
  totalAddedAfterSetup: number;
  setupDismissedOnHome?: boolean;
  createdAt: number;
  updatedAt: number;
  log?: QazaLog;
}

export interface CloudRootDoc {
  uid: string;
  schemaVersion: number;
  settings?: Partial<CloudRootSettingsPayload>;
  globalLastRead?: GlobalLastRead[];
  routineProgress?: RoutineProgress[];
  qaza?: Partial<CloudQazaProfilePayload>;
  updatedAt?: unknown;
}

export type AutoSyncReason =
  | 'startup'
  | 'visibility'
  | 'online'
  | 'dirty-flush';

export const AUTO_SYNC_COOLDOWN_MS: Readonly<Record<AutoSyncReason, number>> = {
  startup: 5 * 1000, // 5s guard against rapid reload spam
  visibility: 5 * 60 * 1000, // 5m cooldown when returning to an open tab
  online: 60 * 1000, // 1m cooldown on reconnect (bypassed if local changes exist)
  'dirty-flush': 0, // Debounced push of pending local edits (no extra cooldown)
};

export const QUOTA_BACKOFF_MS = 30 * 60 * 1000; // 30m pause on Firestore resource-exhausted
export const AUTH_BACKOFF_MS = 60 * 60 * 1000; // 1h pause on permission-denied / unauthenticated
export const MAX_TRANSIENT_AUTO_RETRIES = 4;
const TRANSIENT_BACKOFF_SCHEDULE_MS = [
  60 * 1000, // 1m after 1st failure
  2 * 60 * 1000, // 2m after 2nd failure
  5 * 60 * 1000, // 5m after 3rd failure
  15 * 60 * 1000, // 15m after 4th failure
] as const;

/**
 * Computes auto-sync backoff after a failed sync so failing clients never enter
 * an infinite retry storm that exhausts Firestore's daily read/write quota.
 */
export function computeAutoSyncFailureBackoff(input: {
  errorCode: string;
  consecutiveFailures: number;
}): { pauseMs: number; scheduleAutoRetry: boolean } {
  if (input.errorCode === 'resource-exhausted') {
    return { pauseMs: QUOTA_BACKOFF_MS, scheduleAutoRetry: false };
  }
  if (
    input.errorCode === 'permission-denied' ||
    input.errorCode === 'unauthenticated'
  ) {
    return { pauseMs: AUTH_BACKOFF_MS, scheduleAutoRetry: false };
  }
  const attempt = Math.max(1, Math.floor(input.consecutiveFailures));
  if (attempt > MAX_TRANSIENT_AUTO_RETRIES) {
    return {
      pauseMs:
        TRANSIENT_BACKOFF_SCHEDULE_MS[TRANSIENT_BACKOFF_SCHEDULE_MS.length - 1],
      scheduleAutoRetry: false,
    };
  }
  const pauseMs =
    TRANSIENT_BACKOFF_SCHEDULE_MS[
      Math.min(attempt - 1, TRANSIENT_BACKOFF_SCHEDULE_MS.length - 1)
    ];
  return { pauseMs, scheduleAutoRetry: true };
}

export type SignInSyncDecision =
  | { action: 'merge' }
  | { action: 'replace-from-cloud' }
  | {
      action: 'prompt-account-switch';
      previousUid: string;
      previousEmail: string | null;
    };

const VALID_METHODS: ReadonlySet<FastingCalculationMethod> = new Set([
  'karachi',
  'mwl',
  'umm_al_qura',
  'isna',
  'egyptian',
]);

const VALID_GLASS: ReadonlySet<GlassMode> = new Set([
  'clear',
  'frosted',
  'solid',
]);

/**
 * Recursively strips `undefined` properties so Firestore SDK writes never throw
 * `Unsupported field value: undefined`.
 */
export function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((v) => v !== undefined)
      .map((v) => stripUndefinedDeep(v)) as unknown as T;
  }
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

export function hasMeaningfulLocalPersonalData(params: {
  customDuas: readonly CustomDua[];
  routines: readonly Routine[];
  readingHistory: readonly ReadingHistory[];
  globalLastRead: readonly GlobalLastRead[];
  settings?: Settings;
  qazaProfile?: QazaProfile;
}): boolean {
  if (params.customDuas.length > 0) return true;
  if (params.routines.length > 0) return true;
  if (params.globalLastRead.length > 0) return true;
  if (params.qazaProfile?.configured) return true;
  const hasActiveHistory = params.readingHistory.some(
    (h) =>
      h.ayahsCount > 0 ||
      (h.dhikirCount ?? 0) > 0 ||
      (h.readingSeconds ?? 0) > 0 ||
      (h.routinesCompleted?.length ?? 0) > 0 ||
      (h.duasCompleted?.length ?? 0) > 0 ||
      (h.qazaCompletedCount ?? 0) > 0
  );
  if (hasActiveHistory) return true;
  if ((params.settings?.bookmarkedDuaIds?.length ?? 0) > 0) return true;
  if ((params.settings?.bookmarkedTazkiyahIds?.length ?? 0) > 0) return true;
  if ((params.settings?.bookmarkedAsmaIds?.length ?? 0) > 0) return true;
  if ((params.settings?.memorizedAsmaIds?.length ?? 0) > 0) return true;
  if (typeof params.settings?.userModifiedAt === 'number' && params.settings.userModifiedAt > 0) {
    return true;
  }
  return false;
}

/**
 * Decides whether an explicit sync should merge, replace clean local data, or
 * prompt because a different Gmail account was previously synced on this device.
 */
export function determineSignInSyncDecision(params: {
  newUid: string;
  lastSyncedUid: string | null;
  lastSyncedEmail: string | null;
  hasLocalData: boolean;
}): SignInSyncDecision {
  const { newUid, lastSyncedUid, lastSyncedEmail, hasLocalData } = params;
  if (!lastSyncedUid || lastSyncedUid === newUid) {
    return { action: 'merge' };
  }
  if (!hasLocalData) {
    return { action: 'replace-from-cloud' };
  }
  return {
    action: 'prompt-account-switch',
    previousUid: lastSyncedUid,
    previousEmail: lastSyncedEmail,
  };
}

export function mergeCustomDuas(
  localList: readonly CustomDua[],
  cloudDocs: readonly CloudCustomDuaDoc[],
  localDeletedMap: Readonly<Record<string, number>> = {},
  options?: {
    isDeltaCloud?: boolean;
    dirtyLocalIds?: ReadonlySet<string>;
  }
): {
  mergedLocal: CustomDua[];
  toUploadActive: CustomDua[];
  toUploadTombstones: Array<{ id: string; updatedAtMs: number }>;
  remainingLocalDeleted: Record<string, number>;
} {
  const isDeltaCloud = options?.isDeltaCloud === true;
  const dirtyLocalIds = options?.dirtyLocalIds;

  const localById = new Map<string, CustomDua>();
  for (const d of localList) {
    localById.set(d.id, d);
  }

  const cloudById = new Map<string, CloudCustomDuaDoc>();
  for (const c of cloudDocs) {
    if (c && typeof c.id === 'string') {
      cloudById.set(c.id, c);
    }
  }

  const allIds = new Set<string>([
    ...localById.keys(),
    ...cloudById.keys(),
    ...Object.keys(localDeletedMap),
  ]);

  const mergedLocal: CustomDua[] = [];
  const toUploadActive: CustomDua[] = [];
  const toUploadTombstones: Array<{ id: string; updatedAtMs: number }> = [];
  const remainingLocalDeleted: Record<string, number> = {};

  for (const id of allIds) {
    const local = localById.get(id);
    const cloud = cloudById.get(id);
    const localDelTs = localDeletedMap[id];

    if (localDelTs && !local) {
      // Deleted locally since last sync
      const cloudTs = cloud?.updatedAtMs ?? 0;
      if (!cloud) {
        if (isDeltaCloud) {
          // Under delta pull, absence from the delta only means cloud did not edit it recently;
          // propagate the deletion tombstone so the untouched cloud copy is removed.
          toUploadTombstones.push({ id, updatedAtMs: localDelTs });
        }
        // Under full pull, !cloud means it never existed in cloud; drop tombstone cleanly.
        continue;
      }
      if (cloud.deleted) {
        // Already tombstoned in cloud
        continue;
      }
      if (localDelTs >= cloudTs) {
        toUploadTombstones.push({ id, updatedAtMs: localDelTs });
        continue;
      }
      // Cloud was edited more recently than local delete -> restore cloud
      const restored = normalizeStoredCustomDua({
        ...cloud,
        updatedAt: cloud.updatedAtMs,
      });
      if (restored) mergedLocal.push(restored);
      continue;
    }

    if (local && !cloud) {
      mergedLocal.push(local);
      if (!isDeltaCloud || dirtyLocalIds?.has(id)) {
        toUploadActive.push(local);
      }
      continue;
    }

    if (!local && cloud) {
      if (cloud.deleted) continue;
      const normalized = normalizeStoredCustomDua({
        ...cloud,
        updatedAt: cloud.updatedAtMs,
      });
      if (normalized) {
        mergedLocal.push(normalized);
      }
      continue;
    }

    if (local && cloud) {
      if (cloud.deleted) {
        if ((cloud.updatedAtMs ?? 0) >= local.updatedAt) {
          // Deleted on another device more recently -> delete locally
          continue;
        }
        // Local was edited after cloud deletion -> resurrect in cloud
        mergedLocal.push(local);
        toUploadActive.push(local);
        continue;
      }

      const normalizedCloud = normalizeStoredCustomDua({
        ...cloud,
        updatedAt: cloud.updatedAtMs,
      });
      if (!normalizedCloud) {
        mergedLocal.push(local);
        toUploadActive.push(local);
        continue;
      }

      if (local.updatedAt > normalizedCloud.updatedAt) {
        mergedLocal.push(local);
        toUploadActive.push(local);
      } else if (normalizedCloud.updatedAt > local.updatedAt) {
        mergedLocal.push(normalizedCloud);
      } else {
        mergedLocal.push(local);
      }
    }
  }

  mergedLocal.sort((a, b) =>
    a.createdAt !== b.createdAt
      ? a.createdAt - b.createdAt
      : a.id.localeCompare(b.id)
  );

  return {
    mergedLocal,
    toUploadActive,
    toUploadTombstones,
    remainingLocalDeleted,
  };
}

function normalizeCloudRoutine(doc: CloudRoutineDoc): Routine | null {
  if (!doc || doc.deleted || typeof doc.id !== 'string' || !doc.id.trim()) {
    return null;
  }
  const title = typeof doc.title === 'string' ? doc.title.trim() : '';
  if (!title || title.length > 200) return null;
  const assignedDays = Array.isArray(doc.assignedDays)
    ? Array.from(
        new Set(
          doc.assignedDays.filter(
            (d): d is number => Number.isInteger(d) && d >= 0 && d <= 6
          )
        )
      ).sort((a, b) => a - b)
    : [];
  const surahIds = Array.isArray(doc.surahIds)
    ? doc.surahIds.filter(
        (s): s is number => Number.isInteger(s) && s >= 1 && s <= 114
      )
    : [];
  const createdAt =
    typeof doc.createdAt === 'number' && Number.isFinite(doc.createdAt) && doc.createdAt > 0
      ? Math.floor(doc.createdAt)
      : Math.floor(doc.updatedAtMs || Date.now());
  const updatedAt =
    typeof doc.updatedAtMs === 'number' && Number.isFinite(doc.updatedAtMs) && doc.updatedAtMs > 0
      ? Math.floor(doc.updatedAtMs)
      : createdAt;

  return stripUndefinedDeep({
    id: doc.id,
    title,
    assignedDays,
    surahIds,
    items: Array.isArray(doc.items) ? doc.items : undefined,
    sourceTemplateId:
      typeof doc.sourceTemplateId === 'string' && doc.sourceTemplateId
        ? doc.sourceTemplateId
        : undefined,
    sourceTemplateVersion:
      typeof doc.sourceTemplateVersion === 'number' &&
      Number.isInteger(doc.sourceTemplateVersion)
        ? doc.sourceTemplateVersion
        : undefined,
    sortOrder:
      typeof doc.sortOrder === 'number' &&
      Number.isInteger(doc.sortOrder) &&
      doc.sortOrder >= 0
        ? doc.sortOrder
        : undefined,
    createdAt,
    updatedAt,
  });
}

export function mergeRoutines(
  localList: readonly Routine[],
  cloudDocs: readonly CloudRoutineDoc[],
  localDeletedMap: Readonly<Record<string, number>> = {},
  options?: {
    isDeltaCloud?: boolean;
    dirtyLocalIds?: ReadonlySet<string>;
  }
): {
  mergedLocal: Routine[];
  toUploadActive: Routine[];
  toUploadTombstones: Array<{ id: string; updatedAtMs: number }>;
} {
  const isDeltaCloud = options?.isDeltaCloud === true;
  const dirtyLocalIds = options?.dirtyLocalIds;

  const localById = new Map<string, Routine>();
  for (const r of localList) {
    localById.set(r.id, r);
  }
  const cloudById = new Map<string, CloudRoutineDoc>();
  for (const c of cloudDocs) {
    if (c && typeof c.id === 'string') {
      cloudById.set(c.id, c);
    }
  }

  const allIds = new Set<string>([
    ...localById.keys(),
    ...cloudById.keys(),
    ...Object.keys(localDeletedMap),
  ]);

  const candidates: Routine[] = [];
  const toUploadMap = new Map<string, Routine>();
  const toUploadTombstones: Array<{ id: string; updatedAtMs: number }> = [];

  for (const id of allIds) {
    const local = localById.get(id);
    const cloud = cloudById.get(id);
    const localDelTs = localDeletedMap[id];
    const localTs = local ? (local.updatedAt ?? local.createdAt) : 0;

    if (localDelTs && !local) {
      if (!cloud) {
        if (isDeltaCloud) {
          toUploadTombstones.push({ id, updatedAtMs: localDelTs });
        }
        continue;
      }
      if (cloud.deleted) continue;
      if (localDelTs >= (cloud.updatedAtMs ?? 0)) {
        toUploadTombstones.push({ id, updatedAtMs: localDelTs });
      } else {
        const restored = normalizeCloudRoutine(cloud);
        if (restored) candidates.push(restored);
      }
      continue;
    }

    if (local && !cloud) {
      candidates.push(local);
      if (!isDeltaCloud || dirtyLocalIds?.has(id)) {
        toUploadMap.set(local.id, local);
      }
      continue;
    }

    if (!local && cloud) {
      const normalized = normalizeCloudRoutine(cloud);
      if (normalized) candidates.push(normalized);
      continue;
    }

    if (local && cloud) {
      if (cloud.deleted) {
        if ((cloud.updatedAtMs ?? 0) >= localTs) {
          continue;
        }
        candidates.push(local);
        toUploadMap.set(local.id, local);
        continue;
      }

      const normalizedCloud = normalizeCloudRoutine(cloud);
      if (!normalizedCloud) {
        candidates.push(local);
        toUploadMap.set(local.id, local);
        continue;
      }

      const cloudTs = normalizedCloud.updatedAt ?? normalizedCloud.createdAt;
      if (localTs > cloudTs) {
        candidates.push(local);
        toUploadMap.set(local.id, local);
      } else if (cloudTs > localTs) {
        candidates.push(normalizedCloud);
      } else {
        candidates.push(local);
      }
    }
  }

  // Deduplicate routines adopted from the same Admin Routine Template on two devices offline
  const seenTemplateMap = new Map<string, Routine>();
  const mergedLocal: Routine[] = [];

  for (const r of candidates) {
    if (!r.sourceTemplateId) {
      mergedLocal.push(r);
      continue;
    }
    const prev = seenTemplateMap.get(r.sourceTemplateId);
    if (!prev) {
      seenTemplateMap.set(r.sourceTemplateId, r);
      mergedLocal.push(r);
      continue;
    }
    const prevTs = prev.updatedAt ?? prev.createdAt;
    const currTs = r.updatedAt ?? r.createdAt;
    if (currTs > prevTs) {
      // Replace older duplicate template routine and tombstone the duplicate ID if it was in cloud
      const idx = mergedLocal.indexOf(prev);
      if (idx !== -1) mergedLocal[idx] = r;
      seenTemplateMap.set(r.sourceTemplateId, r);
      toUploadMap.delete(prev.id);
      if (
        cloudById.has(prev.id) ||
        (isDeltaCloud && !dirtyLocalIds?.has(prev.id))
      ) {
        toUploadTombstones.push({ id: prev.id, updatedAtMs: currTs });
      }
    } else {
      toUploadMap.delete(r.id);
      if (
        cloudById.has(r.id) ||
        (isDeltaCloud && !dirtyLocalIds?.has(r.id))
      ) {
        toUploadTombstones.push({ id: r.id, updatedAtMs: prevTs });
      }
    }
  }

  mergedLocal.sort((a, b) => a.createdAt - b.createdAt);

  return {
    mergedLocal,
    toUploadActive: Array.from(toUploadMap.values()),
    toUploadTombstones,
  };
}

function sortNumberRecord(
  rec: Readonly<Record<string, number>>
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const key of Object.keys(rec).sort()) {
    out[key] = rec[key];
  }
  return out;
}

function canonicalizeHistoryRecord(rec: ReadingHistory): ReadingHistory {
  const norm = normalizeHistoryRecord(rec.date, rec);
  const sortedDuaCounts = sortNumberRecord(norm.duaCounts ?? {});
  const sortedDhikirByDua = sortNumberRecord(norm.dhikirByDua ?? {});
  return {
    ...norm,
    routinesCompleted: [...norm.routinesCompleted].sort(),
    duasCompleted: Object.keys(sortedDuaCounts),
    duaCounts: sortedDuaCounts,
    dhikirByDua: sortedDhikirByDua,
  };
}

/**
 * Commutative, idempotent smart-merge for daily ReadingHistory records.
 * Preserves every active day, routine, dua, dhikir, ayah, and reading second
 * without ever inflating counts across repeated syncs.
 */
export function mergeSingleHistoryRecord(
  date: string,
  a: Partial<ReadingHistory>,
  b: Partial<ReadingHistory>
): ReadingHistory {
  const normA = normalizeHistoryRecord(date, a);
  const normB = normalizeHistoryRecord(date, b);

  const rawDuaCounts: Record<string, number> = { ...(normA.duaCounts ?? {}) };
  for (const [duaId, count] of Object.entries(normB.duaCounts ?? {})) {
    rawDuaCounts[duaId] = Math.max(rawDuaCounts[duaId] ?? 0, count);
  }
  const mergedDuaCounts = sortNumberRecord(rawDuaCounts);

  const rawDhikirByDua: Record<string, number> = {
    ...(normA.dhikirByDua ?? {}),
  };
  for (const [duaId, count] of Object.entries(normB.dhikirByDua ?? {})) {
    rawDhikirByDua[duaId] = Math.max(rawDhikirByDua[duaId] ?? 0, count);
  }
  const mergedDhikirByDua = sortNumberRecord(rawDhikirByDua);

  const sumByDua = Object.values(mergedDhikirByDua).reduce((s, v) => s + v, 0);
  const mergedDhikirCount = Math.max(
    normA.dhikirCount ?? 0,
    normB.dhikirCount ?? 0,
    sumByDua
  );

  const routinesCompleted = Array.from(
    new Set([...normA.routinesCompleted, ...normB.routinesCompleted])
  ).sort();

  const goalTarget =
    normA.goalMinutesTarget !== undefined && normB.goalMinutesTarget !== undefined
      ? Math.max(normA.goalMinutesTarget, normB.goalMinutesTarget)
      : (normA.goalMinutesTarget ?? normB.goalMinutesTarget);

  const rawQazaByWaqt: Partial<QazaWaqtCounts> = {};
  let mergedQazaByWaqtSum = 0;
  for (const waqt of QAZA_WAQT_KEYS) {
    const val = Math.max(
      normA.qazaByWaqt?.[waqt] ?? 0,
      normB.qazaByWaqt?.[waqt] ?? 0
    );
    if (val > 0) {
      rawQazaByWaqt[waqt] = Math.min(1000, Math.floor(val));
      mergedQazaByWaqtSum += rawQazaByWaqt[waqt]!;
    }
  }
  const mergedQazaCompletedCount = Math.min(
    1000,
    Math.max(
      normA.qazaCompletedCount ?? 0,
      normB.qazaCompletedCount ?? 0,
      mergedQazaByWaqtSum
    )
  );

  return canonicalizeHistoryRecord({
    date,
    ayahsCount: Math.max(normA.ayahsCount, normB.ayahsCount),
    routinesCompleted,
    dhikirCount: mergedDhikirCount,
    dhikirByDua: mergedDhikirByDua,
    duasCompleted: Object.keys(mergedDuaCounts),
    duaCounts: mergedDuaCounts,
    checklistCount: Math.max(
      normA.checklistCount ?? 0,
      normB.checklistCount ?? 0
    ),
    readingSeconds: Math.max(
      normA.readingSeconds ?? 0,
      normB.readingSeconds ?? 0
    ),
    ...(goalTarget ? { goalMinutesTarget: goalTarget } : {}),
    ...(mergedQazaCompletedCount > 0
      ? { qazaCompletedCount: mergedQazaCompletedCount }
      : {}),
    ...(Object.keys(rawQazaByWaqt).length > 0
      ? { qazaByWaqt: rawQazaByWaqt }
      : {}),
  });
}

function historyRecordsEqual(a: ReadingHistory, b: ReadingHistory): boolean {
  return (
    JSON.stringify(canonicalizeHistoryRecord(a)) ===
    JSON.stringify(canonicalizeHistoryRecord(b))
  );
}

export function mergeReadingHistory(
  localList: readonly ReadingHistory[],
  cloudDocs: readonly CloudHistoryDoc[],
  options?: {
    preferLocalForDates?: ReadonlySet<string>;
    isDeltaCloud?: boolean;
    dirtyLocalDates?: ReadonlySet<string>;
  }
): {
  mergedLocal: ReadingHistory[];
  toUpload: ReadingHistory[];
} {
  const isDeltaCloud = options?.isDeltaCloud === true;
  const dirtyLocalDates = options?.dirtyLocalDates;

  const localMap = new Map<string, ReadingHistory>();
  for (const row of localList) {
    if (row?.date && /^\d{4}-\d{2}-\d{2}$/.test(row.date)) {
      localMap.set(row.date, normalizeHistoryRecord(row.date, row));
    }
  }

  const cloudMap = new Map<string, ReadingHistory>();
  for (const row of cloudDocs) {
    if (row?.date && /^\d{4}-\d{2}-\d{2}$/.test(row.date)) {
      cloudMap.set(row.date, normalizeHistoryRecord(row.date, row));
    }
  }

  const allDates = new Set<string>([...localMap.keys(), ...cloudMap.keys()]);
  const mergedLocal: ReadingHistory[] = [];
  const toUpload: ReadingHistory[] = [];

  for (const date of allDates) {
    const local = localMap.get(date);
    const cloud = cloudMap.get(date);

    if (local && !cloud) {
      mergedLocal.push(local);
      if (
        !isDeltaCloud ||
        dirtyLocalDates?.has(date) ||
        options?.preferLocalForDates?.has(date)
      ) {
        toUpload.push(local);
      }
      continue;
    }
    if (!local && cloud) {
      mergedLocal.push(cloud);
      continue;
    }
    if (local && cloud) {
      if (options?.preferLocalForDates?.has(date)) {
        mergedLocal.push(local);
        if (!historyRecordsEqual(local, cloud)) {
          toUpload.push(local);
        }
      } else {
        const merged = mergeSingleHistoryRecord(date, local, cloud);
        mergedLocal.push(merged);
        if (!historyRecordsEqual(merged, cloud)) {
          toUpload.push(merged);
        }
      }
    }
  }

  mergedLocal.sort((a, b) => a.date.localeCompare(b.date));
  return { mergedLocal, toUpload };
}

export function mergeGlobalLastRead(
  localList: readonly GlobalLastRead[],
  cloudList: readonly GlobalLastRead[] = []
): GlobalLastRead[] {
  const byId = new Map<string, GlobalLastRead>();
  for (const item of [...cloudList, ...localList]) {
    if (
      !item ||
      typeof item.id !== 'string' ||
      (item.id !== 'current' && !/^surah-\d{1,3}$/.test(item.id)) ||
      typeof item.surahId !== 'number' ||
      item.surahId < 1 ||
      item.surahId > 114
    ) {
      continue;
    }
    const existing = byId.get(item.id);
    if (!existing || (item.timestamp ?? 0) >= (existing.timestamp ?? 0)) {
      byId.set(item.id, {
        id: item.id,
        surahId: Math.floor(item.surahId),
        surahNameBangla: String(item.surahNameBangla ?? '').slice(0, 80) || 'সূরা',
        ayahNumber: Math.max(1, Math.min(286, Math.floor(item.ayahNumber || 1))),
        pageNumber: Math.max(1, Math.min(604, Math.floor(item.pageNumber || 1))),
        timestamp: Math.max(0, Math.floor(item.timestamp || 0)),
      });
    }
  }
  return Array.from(byId.values());
}

function mergeItemCountMaps(
  a?: Readonly<Record<string, number>>,
  b?: Readonly<Record<string, number>>
): Record<string, number> | undefined {
  if (!a && !b) return undefined;
  const out: Record<string, number> = {};
  for (const src of [a, b]) {
    if (!src) continue;
    for (const [k, v] of Object.entries(src)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        out[k] = Math.max(out[k] ?? 0, Math.floor(v));
      }
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export function mergeRoutineProgress(
  localList: readonly RoutineProgress[],
  cloudList: readonly RoutineProgress[] = [],
  validRoutineIds: ReadonlySet<string>,
  currentDayKey: string
): RoutineProgress[] {
  const byRoutine = new Map<string, RoutineProgress>();

  const consider = (p: RoutineProgress) => {
    if (!p || !validRoutineIds.has(p.routineId)) return;
    if (!isRoutineProgressCurrent(p, currentDayKey)) return;

    const existing = byRoutine.get(p.routineId);
    if (!existing) {
      byRoutine.set(p.routineId, {
        ...p,
        dayKey: currentDayKey,
      });
      return;
    }

    const mergedCompleted = Array.from(
      new Set([
        ...(existing.completedItemIndexes ?? []),
        ...(p.completedItemIndexes ?? []),
      ])
    )
      .filter((i) => Number.isInteger(i) && i >= 0)
      .sort((a, b) => a - b);

    const newer = (p.lastUpdated ?? 0) >= (existing.lastUpdated ?? 0) ? p : existing;
    const older = newer === p ? existing : p;
    const mergedManual = {
      ...(older.manualGrantedByItem ?? {}),
      ...(newer.manualGrantedByItem ?? {}),
    };

    byRoutine.set(p.routineId, {
      ...newer,
      dayKey: currentDayKey,
      completedItemIndexes: mergedCompleted,
      itemEarnedDhikir: mergeItemCountMaps(existing.itemEarnedDhikir, p.itemEarnedDhikir),
      itemEarnedDuas: mergeItemCountMaps(existing.itemEarnedDuas, p.itemEarnedDuas),
      itemEarnedAyahs: mergeItemCountMaps(existing.itemEarnedAyahs, p.itemEarnedAyahs),
      ...(Object.keys(mergedManual).length > 0
        ? { manualGrantedByItem: mergedManual }
        : {}),
      completedAyahsCount: Math.max(
        existing.completedAyahsCount ?? 0,
        p.completedAyahsCount ?? 0
      ),
      totalAyahsCount: Math.max(
        existing.totalAyahsCount ?? 0,
        p.totalAyahsCount ?? 0
      ),
      percentage: Math.min(
        100,
        Math.max(existing.percentage ?? 0, p.percentage ?? 0)
      ),
      lastUpdated: Math.max(existing.lastUpdated ?? 0, p.lastUpdated ?? 0),
    });
  };

  for (const c of cloudList) consider(c);
  for (const l of localList) consider(l);

  return Array.from(byRoutine.values());
}

/**
 * Smart-merges local Settings with Cloud Settings.
 * Ensures untouched fresh-install defaults NEVER overwrite existing Cloud settings/bookmarks,
 * while unioning bookmarks during merge mode.
 */
export function mergeSettings(params: {
  localSettings: Settings | undefined;
  cloudSettings: Partial<CloudRootSettingsPayload> | undefined;
  localOfflineDownloaded: boolean;
  preferLocalLists?: boolean;
  preferCloudLists?: boolean;
}): Settings {
  const {
    localSettings,
    cloudSettings,
    localOfflineDownloaded,
    preferLocalLists = false,
    preferCloudLists = false,
  } = params;
  const local = localSettings ?? DEFAULT_SETTINGS;

  if (!cloudSettings) {
    return buildSafeLocalSettings(local, localOfflineDownloaded);
  }

  const localModifiedAt =
    typeof local.userModifiedAt === 'number' && local.userModifiedAt > 0
      ? local.userModifiedAt
      : 0;
  const cloudModifiedAt =
    typeof cloudSettings.userModifiedAt === 'number' &&
    cloudSettings.userModifiedAt > 0
      ? cloudSettings.userModifiedAt
      : 1; // Non-empty cloud settings always beat an untouched fresh install (0)

  const winnerSource =
    localModifiedAt >= cloudModifiedAt
      ? local
      : { ...DEFAULT_SETTINGS, ...cloudSettings };

  const useCloudLists =
    !preferLocalLists && preferCloudLists && cloudModifiedAt > localModifiedAt;

  const bookmarkedDuaIds = preferLocalLists
    ? dedupeStringList(local.bookmarkedDuaIds ?? [], 1000)
    : useCloudLists
      ? dedupeStringList(cloudSettings.bookmarkedDuaIds ?? [], 1000)
      : dedupeStringList(
          [
            ...(cloudSettings.bookmarkedDuaIds ?? []),
            ...(local.bookmarkedDuaIds ?? []),
          ],
          1000
        );

  const bookmarkedTazkiyahIds = preferLocalLists
    ? dedupeStringList(local.bookmarkedTazkiyahIds ?? [], 1000)
    : useCloudLists && Array.isArray(cloudSettings.bookmarkedTazkiyahIds)
      ? dedupeStringList(cloudSettings.bookmarkedTazkiyahIds, 1000)
      : dedupeStringList(
          [
            ...(cloudSettings.bookmarkedTazkiyahIds ?? []),
            ...(local.bookmarkedTazkiyahIds ?? []),
          ],
          1000
        );

  const bookmarkedAsmaIds = preferLocalLists
    ? dedupeStringList(local.bookmarkedAsmaIds ?? [], 120)
    : useCloudLists && Array.isArray(cloudSettings.bookmarkedAsmaIds)
      ? dedupeStringList(cloudSettings.bookmarkedAsmaIds, 120)
      : dedupeStringList(
          [
            ...(cloudSettings.bookmarkedAsmaIds ?? []),
            ...(local.bookmarkedAsmaIds ?? []),
          ],
          120
        );

  const memorizedAsmaIds = preferLocalLists
    ? dedupeStringList(local.memorizedAsmaIds ?? [], 120)
    : useCloudLists && Array.isArray(cloudSettings.memorizedAsmaIds)
      ? dedupeStringList(cloudSettings.memorizedAsmaIds, 120)
      : dedupeStringList(
          [
            ...(cloudSettings.memorizedAsmaIds ?? []),
            ...(local.memorizedAsmaIds ?? []),
          ],
          120
        );

  const dismissedFeaturedCardIds = preferLocalLists
    ? dedupeStringList(local.dismissedFeaturedCardIds ?? [], 500)
    : useCloudLists
      ? dedupeStringList(cloudSettings.dismissedFeaturedCardIds ?? [], 500)
      : dedupeStringList(
          [
            ...(cloudSettings.dismissedFeaturedCardIds ?? []),
            ...(local.dismissedFeaturedCardIds ?? []),
          ],
          500
        );

  const mergedModifiedAt =
    preferLocalLists && cloudModifiedAt >= localModifiedAt
      ? cloudModifiedAt + 1
      : Math.max(localModifiedAt, cloudModifiedAt);

  return buildSafeLocalSettings(
    {
      ...winnerSource,
      bookmarkedDuaIds,
      bookmarkedTazkiyahIds,
      bookmarkedAsmaIds,
      memorizedAsmaIds,
      dismissedFeaturedCardIds,
      ...(mergedModifiedAt > 0 ? { userModifiedAt: mergedModifiedAt } : {}),
    },
    localOfflineDownloaded
  );
}

function dedupeStringList(items: readonly unknown[], maxItems: number): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of items) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.length > 120 || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
    if (out.length >= maxItems) break;
  }
  return out;
}

export function buildSafeLocalSettings(
  raw: Partial<Settings>,
  offlineDownloaded: boolean
): Settings {
  const { theme, colorMode } = normalizeThemeSettings(raw.theme, raw.colorMode);
  const glassMode: GlassMode =
    raw.glassMode && VALID_GLASS.has(raw.glassMode)
      ? raw.glassMode
      : 'frosted';
  const glassOpacity =
    typeof raw.glassOpacity === 'number' && Number.isFinite(raw.glassOpacity)
      ? clampGlassOpacity(raw.glassOpacity)
      : GLASS_PRESET_OPACITY[glassMode];

  const rawLoc = raw.fastingLocation;
  const safeLocation =
    rawLoc &&
    typeof rawLoc === 'object' &&
    typeof rawLoc.id === 'string' &&
    rawLoc.id.trim().length > 0 &&
    typeof rawLoc.nameBn === 'string' &&
    rawLoc.nameBn.trim().length > 0 &&
    typeof rawLoc.latitude === 'number' &&
    Number.isFinite(rawLoc.latitude) &&
    rawLoc.latitude >= -90 &&
    rawLoc.latitude <= 90 &&
    typeof rawLoc.longitude === 'number' &&
    Number.isFinite(rawLoc.longitude) &&
    rawLoc.longitude >= -180 &&
    rawLoc.longitude <= 180
      ? {
          id: rawLoc.id.trim().slice(0, 80),
          nameBn: rawLoc.nameBn.trim().slice(0, 120),
          latitude: rawLoc.latitude,
          longitude: rawLoc.longitude,
          ...(typeof rawLoc.timeZone === 'string' && rawLoc.timeZone.trim()
            ? { timeZone: rawLoc.timeZone.trim().slice(0, 80) }
            : {}),
        }
      : DEFAULT_FASTING_LOCATION;

  const fastingMethod: FastingCalculationMethod =
    raw.fastingMethod && VALID_METHODS.has(raw.fastingMethod)
      ? raw.fastingMethod
      : 'karachi';

  const asrMadhab: AsrMadhabPreference =
    raw.asrMadhab === 'hanafi' || raw.asrMadhab === 'shafi'
      ? raw.asrMadhab
      : 'auto';

  const fastingTimeFormat: '12h' | '24h' =
    raw.fastingTimeFormat === '24h' ? '24h' : '12h';

  const resolvedHijri = resolveHijriOffsetSettings(
    safeLocation,
    raw.hijriOffsetDays,
    raw.hijriOffsetMode
  );

  const fontSize =
    typeof raw.fontSize === 'number' && Number.isFinite(raw.fontSize)
      ? Math.min(80, Math.max(14, Math.round(raw.fontSize)))
      : DEFAULT_SETTINGS.fontSize;

  const autoScrollSpeed =
    typeof raw.autoScrollSpeed === 'number' && Number.isFinite(raw.autoScrollSpeed)
      ? Math.min(10, Math.max(0, Math.round(raw.autoScrollSpeed)))
      : 0;

  const dailyGoalMinutes =
    typeof raw.dailyGoalMinutes === 'number' && Number.isFinite(raw.dailyGoalMinutes)
      ? Math.min(1440, Math.max(0, Math.floor(raw.dailyGoalMinutes)))
      : 0;

  return stripUndefinedDeep({
    key: 'app',
    theme,
    colorMode,
    glassMode,
    glassOpacity,
    fontSize,
    keepScreenAwake:
      typeof raw.keepScreenAwake === 'boolean'
        ? raw.keepScreenAwake
        : DEFAULT_SETTINGS.keepScreenAwake,
    autoScrollSpeed,
    offlineDownloaded,
    showDuaTransliteration:
      typeof raw.showDuaTransliteration === 'boolean'
        ? raw.showDuaTransliteration
        : true,
    bookmarkedDuaIds: dedupeStringList(raw.bookmarkedDuaIds ?? [], 1000),
    bookmarkedTazkiyahIds: dedupeStringList(raw.bookmarkedTazkiyahIds ?? [], 1000),
    bookmarkedAsmaIds: dedupeStringList(raw.bookmarkedAsmaIds ?? [], 120),
    memorizedAsmaIds: dedupeStringList(raw.memorizedAsmaIds ?? [], 120),
    fastingLocation: safeLocation,
    fastingMethod,
    asrMadhab,
    fastingTimeFormat,
    hijriOffsetDays: resolvedHijri.hijriOffsetDays,
    hijriOffsetMode: resolvedHijri.hijriOffsetMode,
    dailyGoalMinutes,
    dismissedFeaturedCardIds: dedupeStringList(
      raw.dismissedFeaturedCardIds ?? [],
      500
    ),
    userModifiedAt:
      typeof raw.userModifiedAt === 'number' &&
      Number.isFinite(raw.userModifiedAt) &&
      raw.userModifiedAt > 0
        ? Math.floor(raw.userModifiedAt)
        : undefined,
  });
}

export function toCloudSettingsPayload(
  settings: Settings
): CloudRootSettingsPayload {
  const safe = buildSafeLocalSettings(settings, false);
  const loc = safe.fastingLocation ?? DEFAULT_FASTING_LOCATION;
  const safeLocation = stripUndefinedDeep({
    id: (loc.id || 'custom').slice(0, 80),
    nameBn: (loc.nameBn || 'ঢাকা').slice(0, 120),
    latitude: Math.max(
      -90,
      Math.min(
        90,
        Number.isFinite(Number(loc.latitude)) ? Number(loc.latitude) : 23.8103
      )
    ),
    longitude: Math.max(
      -180,
      Math.min(
        180,
        Number.isFinite(Number(loc.longitude)) ? Number(loc.longitude) : 90.4125
      )
    ),
    timeZone: loc.timeZone ? loc.timeZone.slice(0, 80) : undefined,
  });
  return stripUndefinedDeep({
    theme: safe.theme,
    colorMode: safe.colorMode ?? 'light',
    glassMode: safe.glassMode ?? 'frosted',
    glassOpacity: Math.max(
      20,
      Math.min(96, Math.round(safe.glassOpacity ?? GLASS_PRESET_OPACITY.frosted))
    ),
    fontSize: Math.max(14, Math.min(80, Math.round(safe.fontSize))),
    keepScreenAwake: Boolean(safe.keepScreenAwake),
    autoScrollSpeed: Math.max(0, Math.min(10, Math.round(safe.autoScrollSpeed))),
    showDuaTransliteration: safe.showDuaTransliteration ?? true,
    bookmarkedDuaIds: (safe.bookmarkedDuaIds ?? []).slice(0, 1000),
    bookmarkedTazkiyahIds: (safe.bookmarkedTazkiyahIds ?? []).slice(0, 1000),
    bookmarkedAsmaIds: (safe.bookmarkedAsmaIds ?? []).slice(0, 120),
    memorizedAsmaIds: (safe.memorizedAsmaIds ?? []).slice(0, 120),
    fastingLocation: safeLocation,
    fastingMethod: safe.fastingMethod ?? 'karachi',
    asrMadhab: safe.asrMadhab ?? 'auto',
    fastingTimeFormat: safe.fastingTimeFormat ?? '12h',
    hijriOffsetDays: Math.max(
      -5,
      Math.min(5, Math.trunc(safe.hijriOffsetDays ?? 0))
    ),
    hijriOffsetMode: safe.hijriOffsetMode ?? 'auto',
    dailyGoalMinutes: Math.max(
      0,
      Math.min(1440, Math.round(safe.dailyGoalMinutes ?? 0))
    ),
    dismissedFeaturedCardIds: (safe.dismissedFeaturedCardIds ?? []).slice(0, 500),
    userModifiedAt:
      typeof safe.userModifiedAt === 'number' &&
      Number.isFinite(safe.userModifiedAt) &&
      safe.userModifiedAt >= 1
        ? Math.floor(safe.userModifiedAt)
        : undefined,
  });
}

/**
 * Extracts epoch milliseconds from a Firestore Timestamp, serialized timestamp object,
 * or finite positive number. Returns null if unavailable.
 */
export function extractFirestoreTimestampMs(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return Math.floor(value);
  }
  if (value && typeof value === 'object') {
    const maybeTs = value as {
      toMillis?: () => number;
      seconds?: unknown;
      nanoseconds?: unknown;
    };
    if (typeof maybeTs.toMillis === 'function') {
      const ms = maybeTs.toMillis();
      return typeof ms === 'number' && Number.isFinite(ms) && ms > 0
        ? Math.floor(ms)
        : null;
    }
    if (typeof maybeTs.seconds === 'number' && Number.isFinite(maybeTs.seconds)) {
      const nanos =
        typeof maybeTs.nanoseconds === 'number' &&
        Number.isFinite(maybeTs.nanoseconds)
          ? maybeTs.nanoseconds
          : 0;
      const ms = Math.floor(maybeTs.seconds * 1000 + nanos / 1_000_000);
      return ms > 0 ? ms : null;
    }
  }
  return null;
}

/**
 * Decides whether a non-realtime lifecycle trigger should perform a 1-read cloud check.
 */
export function shouldRunAutoSyncCheck(input: {
  reason: AutoSyncReason;
  nowMs: number;
  lastCheckAtMs: number | null;
  hasLocalDirty: boolean;
}): boolean {
  if (input.reason === 'dirty-flush') {
    return input.hasLocalDirty;
  }
  if (input.reason === 'online' && input.hasLocalDirty) {
    return true;
  }
  if (input.lastCheckAtMs === null) {
    return true;
  }
  const elapsed = input.nowMs - input.lastCheckAtMs;
  if (elapsed < 0) {
    return true;
  }
  return elapsed >= AUTO_SYNC_COOLDOWN_MS[input.reason];
}

/**
 * 1-read timestamp gate: skips reading subcollections and writing when
 * both cloud (server timestamp) and local device have had zero changes
 * since the last completed sync for this account.
 */
export function shouldSkipFullSyncFromRootGate(input: {
  cloudRootExists: boolean;
  cloudUpdatedAtMs: number | null;
  lastCloudUpdatedAtMs: number | null;
  hasLocalDirty: boolean;
  isSameSyncedUser: boolean;
}): boolean {
  if (!input.isSameSyncedUser) return false;
  if (input.hasLocalDirty) return false;
  if (!input.cloudRootExists) return false;
  if (
    input.cloudUpdatedAtMs === null ||
    input.lastCloudUpdatedAtMs === null
  ) {
    return false;
  }
  return input.cloudUpdatedAtMs <= input.lastCloudUpdatedAtMs;
}

export type SyncStrategy =
  | 'skip'
  | 'push-only'
  | 'delta-merge'
  | 'full-merge';

/**
 * Chooses the minimal-read sync strategy after the 1-read `/userSync/{uid}` root gate:
 * - `skip`: Cloud unchanged and local clean (1 read, 0 writes).
 * - `push-only`: Cloud unchanged and local has tracked dirty edits (1 root read, 0 subcollection reads).
 * - `delta-merge`: Cloud changed since last sync on an already-hydrated device (1 root read + 3 delta queries).
 * - `full-merge`: First sync on this device, manual reconciliation, or incomplete dirty tracking.
 */
export function selectSyncStrategy(input: {
  cloudRootExists: boolean;
  cloudUpdatedAtMs: number | null;
  lastCloudUpdatedAtMs: number | null;
  hasLocalDirty: boolean;
  isSameSyncedUser: boolean;
  dirtyTrackingComplete: boolean;
  forceFullPull?: boolean;
}): SyncStrategy {
  if (input.forceFullPull) return 'full-merge';
  if (!input.isSameSyncedUser) return 'full-merge';
  if (!input.cloudRootExists) return 'full-merge';
  if (
    input.cloudUpdatedAtMs === null ||
    input.lastCloudUpdatedAtMs === null
  ) {
    return 'full-merge';
  }

  const cloudUnchanged = input.cloudUpdatedAtMs <= input.lastCloudUpdatedAtMs;
  if (cloudUnchanged) {
    if (!input.hasLocalDirty) return 'skip';
    return input.dirtyTrackingComplete ? 'push-only' : 'full-merge';
  }

  // Cloud has newer server timestamp from another device
  return input.dirtyTrackingComplete ? 'delta-merge' : 'full-merge';
}


export function sanitizeCloudQazaProfile(
  raw?: Partial<CloudQazaProfilePayload> | QazaProfile | null
): QazaProfile | null {
  if (!raw || typeof raw !== 'object') return null;
  if (typeof raw.configured !== 'boolean') return null;
  const now = Date.now();
  const createdAt =
    typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) && raw.createdAt > 0
      ? Math.floor(raw.createdAt)
      : now;
  const updatedAt =
    typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) && raw.updatedAt > 0
      ? Math.floor(raw.updatedAt)
      : createdAt;

  return {
    key: 'default',
    configured: raw.configured,
    includeWitr: raw.includeWitr !== false,
    ...(typeof raw.includeFajrSunnat === 'boolean'
      ? { includeFajrSunnat: raw.includeFajrSunnat }
      : {}),
    yearBasis: raw.yearBasis === 354 ? 354 : 365,
    dailyTargetWaqt:
      typeof raw.dailyTargetWaqt === 'number' && Number.isFinite(raw.dailyTargetWaqt)
        ? Math.max(1, Math.min(60, Math.floor(raw.dailyTargetWaqt)))
        : raw.includeWitr === false
          ? 5
          : 6,
    initialCounts: sanitizeWaqtCounts(raw.initialCounts),
    remainingCounts: sanitizeWaqtCounts(raw.remainingCounts),
    totalCompleted:
      typeof raw.totalCompleted === 'number' && Number.isFinite(raw.totalCompleted)
        ? Math.max(0, Math.min(1000000, Math.floor(raw.totalCompleted)))
        : 0,
    totalAddedAfterSetup:
      typeof raw.totalAddedAfterSetup === 'number' && Number.isFinite(raw.totalAddedAfterSetup)
        ? Math.max(0, Math.min(1000000, Math.floor(raw.totalAddedAfterSetup)))
        : 0,
    ...(typeof raw.setupDismissedOnHome === 'boolean'
      ? { setupDismissedOnHome: raw.setupDismissedOnHome }
      : {}),
    createdAt,
    updatedAt,
    ...(sanitizeQazaLog(raw.log) ? { log: sanitizeQazaLog(raw.log) } : {}),
  };
}

export function toCloudQazaPayload(
  profile: QazaProfile
): CloudQazaProfilePayload {
  const safe = sanitizeCloudQazaProfile(profile)!;
  return {
    configured: safe.configured,
    includeWitr: safe.includeWitr,
    ...(typeof safe.includeFajrSunnat === 'boolean'
      ? { includeFajrSunnat: safe.includeFajrSunnat }
      : {}),
    yearBasis: safe.yearBasis,
    dailyTargetWaqt: safe.dailyTargetWaqt,
    initialCounts: safe.initialCounts,
    remainingCounts: safe.remainingCounts,
    totalCompleted: safe.totalCompleted,
    totalAddedAfterSetup: safe.totalAddedAfterSetup,
    ...(typeof safe.setupDismissedOnHome === 'boolean'
      ? { setupDismissedOnHome: safe.setupDismissedOnHome }
      : {}),
    createdAt: Math.max(1, Math.floor(safe.createdAt)),
    updatedAt: Math.max(1, Math.floor(safe.updatedAt)),
    ...(safe.log ? { log: safe.log } : {}),
  };
}

export function mergeQazaProfile(
  local?: QazaProfile | null,
  cloud?: Partial<CloudQazaProfilePayload> | null
): QazaProfile | null {
  const safeLocal = sanitizeCloudQazaProfile(local);
  const safeCloud = sanitizeCloudQazaProfile(cloud);

  if (!safeLocal && !safeCloud) return null;
  if (safeLocal && !safeCloud) return safeLocal;
  if (!safeLocal && safeCloud) return safeCloud;

  // Both exist: prefer configured over unconfigured if one was never set up and older,
  // otherwise last-write-wins by updatedAt (preserving earliest createdAt).
  const winner =
    safeLocal!.updatedAt >= safeCloud!.updatedAt ? safeLocal! : safeCloud!;

  // Same counting period on both sides: merge the per-waqt counters so progress
  // made on either device survives. Settings come from the newer side.
  const mergedLog = mergeQazaLogs(safeLocal!.log, safeCloud!.log);
  if (mergedLog) {
    return {
      ...applyQazaLog(winner, mergedLog),
      createdAt: Math.min(safeLocal!.createdAt, safeCloud!.createdAt),
      updatedAt: Math.max(safeLocal!.updatedAt, safeCloud!.updatedAt),
    };
  }
  return {
    ...winner,
    createdAt: Math.min(safeLocal!.createdAt, safeCloud!.createdAt),
  };
}
