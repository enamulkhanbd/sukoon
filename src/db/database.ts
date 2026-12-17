import Dexie, { type Table } from 'dexie';
import type {
  CmsSyncMeta,
  RemoteDuaChapterDoc,
  RemoteDuaDoc,
  RemoteFeaturedCardDoc,
  RemoteRoutineTemplateDoc,
  RemoteSurahOverrideDoc,
  RemoteTazkiyahItemDoc,
} from '../data/cmsTypes';
import type { MuhasabahCategoryKey } from '../data/muhasabah';
import { SURAH_MAP } from '../data/surahs';
import {
  normalizeStoredCustomDua,
  resolveDuaById,
  setCustomDuasSnapshot,
  type CustomDua,
} from '../services/customDuaSnapshot';
import {
  DEFAULT_FASTING_LOCATION,
  getCurrentNow,
  getDefaultHijriOffsetDays,
  resolveHijriOffsetSettings,
  type AsrMadhabPreference,
  type FastingCalculationMethod,
  type FastingLocation,
  type HijriOffsetMode,
} from '../utils/fasting';
import { getDuaQuranAyahSpan } from '../utils/duaQuran';
import {
  getIslamicDayKeyForInstant,
  getIslamicWeekdayForInstant,
} from '../utils/islamicTime';
import {
  selectRoutineCreditTargets,
  type CreditableRoutine,
} from '../utils/routineCredit';
import {
  QAZA_WAQT_KEYS,
  createDefaultQazaProfile,
  createEmptyWaqtCounts,
  createQazaLog,
  getActiveWaqtMeta,
  sanitizeQazaLog,
  sanitizeWaqtCount,
  sanitizeWaqtCounts,
  trackQazaChange,
  type QazaProfile,
  type QazaWaqtCounts,
  type QazaWaqtKey,
  type QazaYearBasis,
} from '../utils/qaza';

export interface SurahRoutineItem {
  kind?: 'surah';
  surahId: number;
  startAyah?: number;
  endAyah?: number;
}

export interface DuaRoutineItem {
  kind: 'dua';
  duaId: string;
  targetCount?: number;
}

export interface ChecklistRoutineItem {
  kind: 'checklist';
  checklistId: string;
  titleBangla: string;
  categoryKey?: MuhasabahCategoryKey;
}

export type RoutineItem =
  | SurahRoutineItem
  | DuaRoutineItem
  | ChecklistRoutineItem;

export interface NormalizedSurahRoutineItem {
  kind: 'surah';
  surahId: number;
  startAyah: number;
  endAyah: number;
}

export interface NormalizedDuaRoutineItem {
  kind: 'dua';
  duaId: string;
  targetCount: number;
}

export interface NormalizedChecklistRoutineItem {
  kind: 'checklist';
  checklistId: string;
  titleBangla: string;
  categoryKey?: MuhasabahCategoryKey;
}

export type NormalizedRoutineItem =
  | NormalizedSurahRoutineItem
  | NormalizedDuaRoutineItem
  | NormalizedChecklistRoutineItem;

export function isDuaRoutineItem(
  item: RoutineItem | NormalizedRoutineItem
): item is DuaRoutineItem | NormalizedDuaRoutineItem {
  return item.kind === 'dua' && 'duaId' in item;
}

export function isChecklistRoutineItem(
  item: RoutineItem | NormalizedRoutineItem
): item is ChecklistRoutineItem | NormalizedChecklistRoutineItem {
  return item.kind === 'checklist' && 'checklistId' in item;
}

export interface Routine {
  id: string;
  title: string; // e.g., "জুমুআ রুটিন", "দৈনিক মাগরিব"
  assignedDays: number[]; // 0 = Sun, 5 = Fri, empty = manual
  surahIds: number[]; // Backwards compatibility + surah filter lookup
  items?: RoutineItem[]; // Ordered mixed surah + dua items
  sourceTemplateId?: string; // Set when adopted from an Admin-published Routine Template
  sourceTemplateVersion?: number; // Template version when adopted/last updated
  sortOrder?: number; // User-defined display order (0-based; falls back to createdAt)
  createdAt: number;
  updatedAt?: number;
}

/**
 * Deterministic routine display order: respects user-defined `sortOrder` when set,
 * falling back to `createdAt` ascending so legacy routines keep their original order.
 */
export function sortRoutines<T extends Pick<Routine, 'sortOrder' | 'createdAt' | 'id'>>(
  routines: readonly T[]
): T[] {
  return [...routines].sort((a, b) => {
    const aHas = typeof a.sortOrder === 'number' && Number.isFinite(a.sortOrder);
    const bHas = typeof b.sortOrder === 'number' && Number.isFinite(b.sortOrder);
    if (aHas && bHas && a.sortOrder !== b.sortOrder) {
      return (a.sortOrder as number) - (b.sortOrder as number);
    }
    if (aHas !== bHas) return aHas ? -1 : 1;
    if (a.createdAt !== b.createdAt) return a.createdAt - b.createdAt;
    return a.id.localeCompare(b.id);
  });
}

export function getNextRoutineSortOrder(
  routines: readonly Pick<Routine, 'sortOrder'>[]
): number {
  let maxOrder = -1;
  for (const r of routines) {
    if (typeof r.sortOrder === 'number' && Number.isFinite(r.sortOrder)) {
      if (r.sortOrder > maxOrder) maxOrder = r.sortOrder;
    }
  }
  return maxOrder >= 0 ? maxOrder + 1 : routines.length;
}

export interface RoutineItemManualGrant {
  dhikir?: number;
  duas?: number;
  ayahs?: number;
  checklist?: number;
}

export interface RoutineProgress {
  routineId: string;
  dayKey?: string; // Islamic day key (YYYY-MM-DD, Maghrib-to-Maghrib)
  lastReadSurah: number; // 0 when active item is a Dua
  lastReadAyah: number;
  lastReadDuaId?: string;
  lastReadItemIndex?: number;
  lastItemCompleted?: boolean;
  completedItemIndexes?: number[];
  itemEarnedDhikir?: Record<string, number>;
  itemEarnedDuas?: Record<string, number>;
  itemEarnedAyahs?: Record<string, number>;
  manualGrantedByItem?: Record<string, RoutineItemManualGrant>;
  completedAyahsCount: number; // Stored progress units completed (ayahs + completed duas)
  totalAyahsCount: number; // Stored total progress units (ayahs + duas)
  percentage: number;
  lastUpdated: number;
}

export interface GlobalLastRead {
  id: string; // 'current'
  surahId: number;
  surahNameBangla: string;
  ayahNumber: number;
  pageNumber: number;
  timestamp: number;
}

export interface ReadingHistory {
  date: string; // Islamic day key YYYY-MM-DD (Maghrib-to-Maghrib)
  ayahsCount: number;
  routinesCompleted: string[];
  dhikirCount?: number;
  dhikirByDua?: Record<string, number>;
  duasCompleted?: string[];
  duaCounts?: Record<string, number>;
  checklistCount?: number;
  readingSeconds?: number;
  goalMinutesTarget?: number;
  qazaCompletedCount?: number;
  qazaByWaqt?: Partial<QazaWaqtCounts>;
}

export interface CachedVerse {
  id: number;
  verse_number: number;
  text_indopak: string;
  page_number: number;
  juz_number: number;
}

export interface CachedSurah {
  surahId: number;
  nameArabic: string;
  nameBangla: string;
  totalVerses: number;
  verses: CachedVerse[];
  scriptVersion?: number;
}

export type ThemeMode = 'paper' | 'olive' | 'sky';
export type ColorMode = 'light' | 'dark';

const VALID_THEMES: ReadonlySet<ThemeMode> = new Set([
  'paper',
  'olive',
  'sky',
]);

const VALID_COLOR_MODES: ReadonlySet<ColorMode> = new Set(['light', 'dark']);

/**
 * Normalizes stored or imported theme + light/dark mode settings.
 * Seamlessly migrates the legacy `'black'` theme to `{ theme: 'olive', colorMode: 'dark' }`.
 */
export function normalizeThemeSettings(
  rawTheme: unknown,
  rawMode: unknown
): { theme: ThemeMode; colorMode: ColorMode } {
  if (rawTheme === 'black') {
    return { theme: 'olive', colorMode: 'dark' };
  }
  const theme: ThemeMode =
    typeof rawTheme === 'string' && VALID_THEMES.has(rawTheme as ThemeMode)
      ? (rawTheme as ThemeMode)
      : 'paper';
  const colorMode: ColorMode =
    typeof rawMode === 'string' && VALID_COLOR_MODES.has(rawMode as ColorMode)
      ? (rawMode as ColorMode)
      : 'light';
  return { theme, colorMode };
}

export type GlassMode = 'clear' | 'frosted' | 'solid';

const VALID_GLASS_MODES: ReadonlySet<GlassMode> = new Set([
  'clear',
  'frosted',
  'solid',
]);

export const GLASS_PRESET_OPACITY: Record<GlassMode, number> = {
  clear: 44,
  frosted: 62,
  solid: 94,
};

export function clampGlassOpacity(value: number): number {
  if (!Number.isFinite(value)) return GLASS_PRESET_OPACITY.frosted;
  return Math.min(96, Math.max(20, Math.round(value)));
}

export function inferGlassModeFromOpacity(opacity: number): GlassMode {
  if (opacity <= 52) return 'clear';
  if (opacity <= 82) return 'frosted';
  return 'solid';
}

export interface Settings {
  key: string;
  theme: ThemeMode;
  colorMode?: ColorMode;
  glassMode?: GlassMode;
  glassOpacity?: number; // 20 - 96 (%)
  fontSize: number; // 24px - 44px
  keepScreenAwake: boolean; // Screen Wake Lock API
  autoScrollSpeed: number; // 0 = off, 1 = 1x, 2 = 1.5x, etc.
  offlineDownloaded: boolean;
  showDuaTransliteration?: boolean;
  bookmarkedDuaIds?: string[];
  bookmarkedTazkiyahIds?: string[];
  bookmarkedAsmaIds?: string[];
  memorizedAsmaIds?: string[];
  fastingLocation?: FastingLocation;
  fastingMethod?: FastingCalculationMethod;
  /** Asr juristic method; `auto` = Hanafi for Karachi, Shafi'i otherwise. */
  asrMadhab?: AsrMadhabPreference;
  fastingTimeFormat?: '12h' | '24h';
  hijriOffsetDays?: number;
  hijriOffsetMode?: HijriOffsetMode;
  dailyGoalMinutes?: number; // 0 = disabled, otherwise daily target minutes
  dismissedFeaturedCardIds?: string[]; // Home spotlight cards dismissed by user
  hiddenMuhasabahIds?: string[]; // Built-in muhasabah items hidden by user
  userModifiedAt?: number; // Set only when user modifies settings/bookmarks locally
}

export interface MuhasabahDailyLog {
  date: string; // Islamic day key YYYY-MM-DD (Maghrib-to-Maghrib)
  completedIds: string[];
  updatedAt: number;
}

export interface MuhasabahCustomItem {
  id: string;
  titleBangla: string;
  categoryKey: MuhasabahCategoryKey;
  createdAt: number;
}

export const DEFAULT_SETTINGS: Settings = {
  key: 'app',
  theme: 'paper',
  colorMode: 'light',
  glassMode: 'frosted',
  glassOpacity: GLASS_PRESET_OPACITY.frosted,
  fontSize: 32,
  keepScreenAwake: true,
  autoScrollSpeed: 0,
  offlineDownloaded: false,
  showDuaTransliteration: true,
  bookmarkedDuaIds: [],
  bookmarkedTazkiyahIds: [],
  bookmarkedAsmaIds: [],
  memorizedAsmaIds: [],
  fastingLocation: DEFAULT_FASTING_LOCATION,
  fastingMethod: 'karachi',
  asrMadhab: 'auto',
  fastingTimeFormat: '12h',
  hijriOffsetDays: getDefaultHijriOffsetDays(DEFAULT_FASTING_LOCATION),
  hijriOffsetMode: 'auto',
  dailyGoalMinutes: 0,
  dismissedFeaturedCardIds: [],
  hiddenMuhasabahIds: [],
};

export class SukoonDatabase extends Dexie {
  routines!: Table<Routine, string>;
  routineProgress!: Table<RoutineProgress, string>;
  globalLastRead!: Table<GlobalLastRead, string>;
  readingHistory!: Table<ReadingHistory, string>;
  cachedSurahs!: Table<CachedSurah, number>;
  settings!: Table<Settings, string>;
  customDuas!: Table<CustomDua, string>;
  muhasabahLogs!: Table<MuhasabahDailyLog, string>;
  muhasabahCustomItems!: Table<MuhasabahCustomItem, string>;
  qazaProfile!: Table<QazaProfile, 'default'>;
  remoteDuas!: Table<RemoteDuaDoc, string>;
  remoteDuaChapters!: Table<RemoteDuaChapterDoc, number>;
  remoteRoutineTemplates!: Table<RemoteRoutineTemplateDoc, string>;
  remoteSurahOverrides!: Table<RemoteSurahOverrideDoc, number>;
  remoteFeaturedCards!: Table<RemoteFeaturedCardDoc, string>;
  remoteTazkiyahItems!: Table<RemoteTazkiyahItemDoc, string>;
  cmsSyncMeta!: Table<CmsSyncMeta, string>;

  constructor() {
    super('SukoonQuranDB');
    this.version(1).stores({
      routines: 'id, createdAt',
      routineProgress: 'routineId, lastUpdated',
      globalLastRead: 'id',
      readingHistory: 'date',
      cachedSurahs: 'surahId',
      settings: 'key',
    });
    this.version(2).stores({
      routines: 'id, createdAt',
      routineProgress: 'routineId, lastUpdated',
      globalLastRead: 'id',
      readingHistory: 'date',
      cachedSurahs: 'surahId',
      settings: 'key',
      remoteDuas: 'id, chapterId, updatedAt',
      remoteDuaChapters: 'id, updatedAt',
      remoteRoutineTemplates: 'id, updatedAt',
      remoteSurahOverrides: 'surahId, updatedAt',
      remoteFeaturedCards: 'id, updatedAt',
      cmsSyncMeta: 'collection',
    });
    this.version(3).stores({
      routines: 'id, createdAt, updatedAt',
      routineProgress: 'routineId, lastUpdated',
      globalLastRead: 'id',
      readingHistory: 'date',
      cachedSurahs: 'surahId',
      settings: 'key',
      customDuas: 'id, createdAt, updatedAt',
      remoteDuas: 'id, chapterId, updatedAt',
      remoteDuaChapters: 'id, updatedAt',
      remoteRoutineTemplates: 'id, updatedAt',
      remoteSurahOverrides: 'surahId, updatedAt',
      remoteFeaturedCards: 'id, updatedAt',
      cmsSyncMeta: 'collection',
    });
    this.version(4).stores({
      routines: 'id, createdAt, updatedAt',
      routineProgress: 'routineId, lastUpdated',
      globalLastRead: 'id',
      readingHistory: 'date',
      cachedSurahs: 'surahId',
      settings: 'key',
      customDuas: 'id, createdAt, updatedAt',
      muhasabahLogs: 'date, updatedAt',
      muhasabahCustomItems: 'id, categoryKey, createdAt',
      remoteDuas: 'id, chapterId, updatedAt',
      remoteDuaChapters: 'id, updatedAt',
      remoteRoutineTemplates: 'id, updatedAt',
      remoteSurahOverrides: 'surahId, updatedAt',
      remoteFeaturedCards: 'id, updatedAt',
      cmsSyncMeta: 'collection',
    });
    this.version(5).stores({
      routines: 'id, createdAt, updatedAt',
      routineProgress: 'routineId, lastUpdated',
      globalLastRead: 'id',
      readingHistory: 'date',
      cachedSurahs: 'surahId',
      settings: 'key',
      customDuas: 'id, createdAt, updatedAt',
      muhasabahLogs: 'date, updatedAt',
      muhasabahCustomItems: 'id, categoryKey, createdAt',
      remoteDuas: 'id, chapterId, updatedAt',
      remoteDuaChapters: 'id, updatedAt',
      remoteRoutineTemplates: 'id, updatedAt',
      remoteSurahOverrides: 'surahId, updatedAt',
      remoteFeaturedCards: 'id, updatedAt',
      remoteTazkiyahItems: 'id, section, categoryId, updatedAt',
      cmsSyncMeta: 'collection',
    });
    this.version(6).stores({
      routines: 'id, createdAt, updatedAt',
      routineProgress: 'routineId, lastUpdated',
      globalLastRead: 'id',
      readingHistory: 'date',
      cachedSurahs: 'surahId',
      settings: 'key',
      customDuas: 'id, createdAt, updatedAt',
      muhasabahLogs: 'date, updatedAt',
      muhasabahCustomItems: 'id, categoryKey, createdAt',
      qazaProfile: 'key',
      remoteDuas: 'id, chapterId, updatedAt',
      remoteDuaChapters: 'id, updatedAt',
      remoteRoutineTemplates: 'id, updatedAt',
      remoteSurahOverrides: 'surahId, updatedAt',
      remoteFeaturedCards: 'id, updatedAt',
      remoteTazkiyahItems: 'id, section, categoryId, updatedAt',
      cmsSyncMeta: 'collection',
    });
  }
}

export const db = new SukoonDatabase();

export type PersonalDataTableName =
  | 'customDuas'
  | 'routines'
  | 'routineProgress'
  | 'readingHistory'
  | 'globalLastRead'
  | 'settings'
  | 'qazaProfile';

export interface PersonalDataChangeEvent {
  table: PersonalDataTableName;
  op: 'write' | 'delete';
  key: string;
}

type PersonalDataChangeListener = (event: PersonalDataChangeEvent) => void;

const personalDataListeners = new Set<PersonalDataChangeListener>();
let suppressPersonalHooksDepth = 0;

export function subscribePersonalDataChanges(
  listener: PersonalDataChangeListener
): () => void {
  personalDataListeners.add(listener);
  return () => personalDataListeners.delete(listener);
}

export async function runWithoutPersonalSyncHooks<T>(
  fn: () => Promise<T>
): Promise<T> {
  suppressPersonalHooksDepth += 1;
  try {
    return await fn();
  } finally {
    suppressPersonalHooksDepth = Math.max(0, suppressPersonalHooksDepth - 1);
  }
}

function emitPersonalChange(event: PersonalDataChangeEvent): void {
  if (suppressPersonalHooksDepth > 0 || personalDataListeners.size === 0) {
    return;
  }
  queueMicrotask(() => {
    for (const listener of personalDataListeners) {
      listener(event);
    }
  });
}

function attachPersonalSyncHooks(): void {
  const tables: Array<{
    name: PersonalDataTableName;
    table: Table<unknown, string>;
  }> = [
    { name: 'customDuas', table: db.customDuas as Table<unknown, string> },
    { name: 'routines', table: db.routines as Table<unknown, string> },
    {
      name: 'routineProgress',
      table: db.routineProgress as Table<unknown, string>,
    },
    {
      name: 'readingHistory',
      table: db.readingHistory as Table<unknown, string>,
    },
    {
      name: 'globalLastRead',
      table: db.globalLastRead as Table<unknown, string>,
    },
    { name: 'settings', table: db.settings as Table<unknown, string> },
    { name: 'qazaProfile', table: db.qazaProfile as Table<unknown, string> },
  ];

  for (const { name, table } of tables) {
    table.hook('creating', function (primKey, obj) {
      if (suppressPersonalHooksDepth > 0) return;
      const resolvedKey =
        typeof primKey === 'string'
          ? primKey
          : obj && typeof obj === 'object' && 'id' in obj
            ? String((obj as { id: unknown }).id)
            : obj && typeof obj === 'object' && 'key' in obj
              ? String((obj as { key: unknown }).key)
              : obj && typeof obj === 'object' && 'date' in obj
                ? String((obj as { date: unknown }).date)
                : obj && typeof obj === 'object' && 'routineId' in obj
                  ? String((obj as { routineId: unknown }).routineId)
                  : '';
      emitPersonalChange({ table: name, op: 'write', key: resolvedKey });
    });
    table.hook('updating', function (_mods, primKey) {
      if (suppressPersonalHooksDepth > 0) return;
      emitPersonalChange({
        table: name,
        op: 'write',
        key: String(primKey ?? ''),
      });
    });
    table.hook('deleting', function (primKey) {
      if (suppressPersonalHooksDepth > 0) return;
      emitPersonalChange({
        table: name,
        op: 'delete',
        key: String(primKey ?? ''),
      });
    });
  }
}

attachPersonalSyncHooks();

let activeIslamicLocation: FastingLocation = DEFAULT_FASTING_LOCATION;
let activeIslamicMethod: FastingCalculationMethod = 'karachi';

/** Keeps DB date-key calculations synced with the user's prayer location & method. */
export function syncIslamicClockSettings(
  settings?: Pick<Settings, 'fastingLocation' | 'fastingMethod'> | null
): void {
  activeIslamicLocation = settings?.fastingLocation ?? DEFAULT_FASTING_LOCATION;
  activeIslamicMethod = settings?.fastingMethod ?? 'karachi';
}

/**
 * Returns the active Islamic day key (YYYY-MM-DD, Maghrib-to-Maghrib).
 * After Maghrib, this immediately advances to the next calendar date key.
 */
export function getTodayDateKey(
  now: Date = getCurrentNow(),
  location: FastingLocation = activeIslamicLocation,
  method: FastingCalculationMethod = activeIslamicMethod
): string {
  return getIslamicDayKeyForInstant(now, location, method);
}

/** Checks whether a stored RoutineProgress belongs to the current Islamic day. */
export function isRoutineProgressCurrent(
  progress: RoutineProgress | undefined,
  currentDayKey: string = getTodayDateKey(),
  location: FastingLocation = activeIslamicLocation,
  method: FastingCalculationMethod = activeIslamicMethod
): boolean {
  if (!progress) return false;
  if (typeof progress.dayKey === 'string' && progress.dayKey.length > 0) {
    return progress.dayKey === currentDayKey;
  }
  if (!Number.isFinite(progress.lastUpdated) || progress.lastUpdated <= 0) {
    return false;
  }
  return (
    getIslamicDayKeyForInstant(
      new Date(progress.lastUpdated),
      location,
      method
    ) === currentDayKey
  );
}

/**
 * Clears any routineProgress entries from previous Islamic days when Maghrib rolls over.
 * Historical daily records in `readingHistory` remain untouched for statistics.
 */
export async function resetStaleRoutineProgressIfNeeded(
  currentDayKey: string = getTodayDateKey(),
  location: FastingLocation = activeIslamicLocation,
  method: FastingCalculationMethod = activeIslamicMethod
): Promise<number> {
  const all = await db.routineProgress.toArray();
  const staleIds = all
    .filter((p) => !isRoutineProgressCurrent(p, currentDayKey, location, method))
    .map((p) => p.routineId);

  if (staleIds.length > 0) {
    await db.routineProgress.bulkDelete(staleIds);
  }
  return staleIds.length;
}

/** Manually resets a single routine's progress for today and keeps today's history consistent. */
export async function resetRoutineProgressForToday(
  routineId: string,
  todayKey: string = getTodayDateKey()
): Promise<void> {
  await db.transaction(
    'rw',
    [db.routineProgress, db.readingHistory],
    async () => {
      await db.routineProgress.delete(routineId);
      const existingHistory = await db.readingHistory.get(todayKey);
      if (existingHistory?.routinesCompleted?.includes(routineId)) {
        const record = normalizeHistoryRecord(todayKey, existingHistory);
        await db.readingHistory.put({
          ...record,
          routinesCompleted: record.routinesCompleted.filter(
            (id) => id !== routineId
          ),
        });
      }
    }
  );
}

export function normalizeHistoryRecord(
  date: string,
  existing?: Partial<ReadingHistory>
): ReadingHistory {
  const duaCounts: Record<string, number> = { ...(existing?.duaCounts ?? {}) };
  if (Array.isArray(existing?.duasCompleted)) {
    for (const id of existing.duasCompleted) {
      if (typeof id === 'string' && id && !(id in duaCounts)) {
        duaCounts[id] = 1;
      }
    }
  }
  const cleanDuaCounts: Record<string, number> = {};
  for (const [id, count] of Object.entries(duaCounts)) {
    if (typeof count === 'number' && Number.isFinite(count) && count > 0) {
      cleanDuaCounts[id] = Math.floor(count);
    }
  }

  const cleanDhikirByDua: Record<string, number> = {};
  if (existing?.dhikirByDua && typeof existing.dhikirByDua === 'object') {
    for (const [id, count] of Object.entries(existing.dhikirByDua)) {
      if (typeof count === 'number' && Number.isFinite(count) && count > 0) {
        cleanDhikirByDua[id] = Math.floor(count);
      }
    }
  }

  const routinesCompleted = Array.isArray(existing?.routinesCompleted)
    ? Array.from(
        new Set(
          existing.routinesCompleted.filter(
            (id): id is string => typeof id === 'string' && id.length > 0
          )
        )
      )
    : [];

  const cleanQazaByWaqt: Partial<QazaWaqtCounts> = {};
  let qazaByWaqtSum = 0;
  if (existing?.qazaByWaqt && typeof existing.qazaByWaqt === 'object') {
    for (const waqt of QAZA_WAQT_KEYS) {
      const val = existing.qazaByWaqt[waqt];
      if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
        const clamped = Math.min(1000, Math.floor(val));
        cleanQazaByWaqt[waqt] = clamped;
        qazaByWaqtSum += clamped;
      }
    }
  }
  const cleanQazaCompletedCount = Math.min(
    1000,
    Math.max(
      qazaByWaqtSum,
      typeof existing?.qazaCompletedCount === 'number' &&
        Number.isFinite(existing.qazaCompletedCount)
        ? Math.max(0, Math.floor(existing.qazaCompletedCount))
        : 0
    )
  );

  return {
    date,
    ayahsCount:
      typeof existing?.ayahsCount === 'number' && Number.isFinite(existing.ayahsCount)
        ? Math.max(0, Math.floor(existing.ayahsCount))
        : 0,
    routinesCompleted,
    dhikirCount:
      typeof existing?.dhikirCount === 'number' && Number.isFinite(existing.dhikirCount)
        ? Math.max(0, Math.floor(existing.dhikirCount))
        : 0,
    dhikirByDua: cleanDhikirByDua,
    duasCompleted: Object.keys(cleanDuaCounts),
    duaCounts: cleanDuaCounts,
    checklistCount:
      typeof existing?.checklistCount === 'number' &&
      Number.isFinite(existing.checklistCount)
        ? Math.max(0, Math.floor(existing.checklistCount))
        : 0,
    readingSeconds:
      typeof existing?.readingSeconds === 'number' &&
      Number.isFinite(existing.readingSeconds)
        ? Math.max(0, Math.floor(existing.readingSeconds))
        : 0,
    ...(typeof existing?.goalMinutesTarget === 'number' &&
    Number.isFinite(existing.goalMinutesTarget) &&
    existing.goalMinutesTarget > 0
      ? { goalMinutesTarget: Math.floor(existing.goalMinutesTarget) }
      : {}),
    ...(cleanQazaCompletedCount > 0
      ? { qazaCompletedCount: cleanQazaCompletedCount }
      : {}),
    ...(Object.keys(cleanQazaByWaqt).length > 0
      ? { qazaByWaqt: cleanQazaByWaqt }
      : {}),
  };
}

/**
 * Adds active Quran recitation seconds to the current Islamic day's history.
 * Returns whether this increment caused the daily goal to be crossed for the first time today.
 */
export async function addReadingSeconds(params: {
  deltaSeconds: number;
  dailyGoalMinutes?: number;
  dateKey?: string;
}): Promise<{
  totalSeconds: number;
  justReachedGoal: boolean;
}> {
  const delta = Math.max(0, Math.floor(params.deltaSeconds));
  const goalMinutes = Math.max(0, Math.floor(params.dailyGoalMinutes ?? 0));
  const dateKey = params.dateKey ?? getTodayDateKey();
  if (delta <= 0) {
    return { totalSeconds: 0, justReachedGoal: false };
  }

  let totalSeconds = 0;
  let justReachedGoal = false;

  await db.transaction('rw', db.readingHistory, async () => {
    const existing = await db.readingHistory.get(dateKey);
    const record = normalizeHistoryRecord(dateKey, existing);
    const prevSeconds = record.readingSeconds ?? 0;
    const nextSeconds = prevSeconds + delta;
    totalSeconds = nextSeconds;

    if (goalMinutes > 0) {
      const targetSec = goalMinutes * 60;
      if (prevSeconds < targetSec && nextSeconds >= targetSec) {
        justReachedGoal = true;
      }
    }

    await db.readingHistory.put({
      ...record,
      readingSeconds: nextSeconds,
      ...(goalMinutes > 0 ? { goalMinutesTarget: goalMinutes } : {}),
    });
  });

  return { totalSeconds, justReachedGoal };
}

export function applyDuaCountDelta(
  record: ReadingHistory,
  duaId: string,
  delta: number
): ReadingHistory {
  if (!duaId || delta === 0) return record;
  const nextCounts = { ...(record.duaCounts ?? {}) };
  const nextVal = Math.max(0, (nextCounts[duaId] ?? 0) + delta);
  if (nextVal > 0) {
    nextCounts[duaId] = nextVal;
  } else {
    delete nextCounts[duaId];
  }
  return {
    ...record,
    duaCounts: nextCounts,
    duasCompleted: Object.keys(nextCounts),
  };
}

export function applyDhikirDeltaToRecord(
  record: ReadingHistory,
  duaId: string,
  delta: number
): { record: ReadingHistory; appliedDelta: number } {
  if (!duaId || delta === 0) {
    return { record, appliedDelta: 0 };
  }
  const nextByDua = { ...(record.dhikirByDua ?? {}) };
  const currentForDua = nextByDua[duaId] ?? 0;
  const nextForDua = Math.max(0, currentForDua + delta);
  const actualDelta = nextForDua - currentForDua;

  if (nextForDua > 0) {
    nextByDua[duaId] = nextForDua;
  } else {
    delete nextByDua[duaId];
  }

  const nextTotal = Math.max(
    0,
    (record.dhikirCount ?? 0) + (delta > 0 ? delta : actualDelta)
  );

  return {
    record: {
      ...record,
      dhikirCount: nextTotal,
      dhikirByDua: nextByDua,
    },
    appliedDelta: delta > 0 ? delta : actualDelta,
  };
}

export function applyAyahsDeltaToRecord(
  record: ReadingHistory,
  delta: number
): ReadingHistory {
  if (delta === 0) return record;
  return {
    ...record,
    ayahsCount: Math.max(0, (record.ayahsCount ?? 0) + delta),
  };
}

export function getRoutineItemTargetDhikirCount(
  item: NormalizedDuaRoutineItem
): number {
  const dua = resolveDuaById(item.duaId);
  if (dua?.parts && dua.parts.length > 0) {
    return dua.parts.reduce(
      (sum, part) =>
        sum + Math.max(1, item.targetCount ?? part.repeatCount ?? dua.repeatCount ?? 1),
      0
    );
  }
  return Math.max(1, item.targetCount ?? dua?.repeatCount ?? 1);
}

/**
 * Computes the remaining counts (dhikir + dua, or surah ayahs) to grant when a
 * routine item is marked complete without full in-reader tapping/reading.
 */
export function computeItemGrantOnComplete(params: {
  item: NormalizedRoutineItem;
  itemIndex: number;
  existingProgress?: RoutineProgress;
  extraEarnedAyahs?: number;
  skipDuaHistoryLog?: boolean;
}): {
  grant: RoutineItemManualGrant;
  hasAnyGrant: boolean;
} {
  const {
    item,
    itemIndex,
    existingProgress,
    extraEarnedAyahs = 0,
    skipDuaHistoryLog = false,
  } = params;
  const key = String(itemIndex);

  if (item.kind === 'checklist') {
    return { grant: { checklist: 1 }, hasAnyGrant: true };
  }

  if (item.kind === 'dua') {
    const quranSpan = getDuaQuranAyahSpan(resolveDuaById(item.duaId));
    if (quranSpan > 0) {
      // Quranic duas are read in the Surah view: grant tilawat ayahs + 1 dua,
      // never auto-dhikir (dhikir only comes from explicit tasbih taps).
      const earnedAyahs =
        (existingProgress?.itemEarnedAyahs?.[key] ?? 0) + Math.max(0, extraEarnedAyahs);
      const earnedDuas = existingProgress?.itemEarnedDuas?.[key] ?? 0;
      const ayahs = Math.max(0, quranSpan - earnedAyahs);
      const duas = skipDuaHistoryLog || earnedDuas > 0 ? 0 : 1;
      const grant: RoutineItemManualGrant = {};
      if (ayahs > 0) grant.ayahs = ayahs;
      if (duas > 0) grant.duas = duas;
      return { grant, hasAnyGrant: ayahs > 0 || duas > 0 };
    }
    const targetDhikir = getRoutineItemTargetDhikirCount(item);
    const earnedDhikir = existingProgress?.itemEarnedDhikir?.[key] ?? 0;
    const earnedDuas = existingProgress?.itemEarnedDuas?.[key] ?? 0;
    const dhikir = Math.max(0, targetDhikir - earnedDhikir);
    const duas = skipDuaHistoryLog || earnedDuas > 0 ? 0 : 1;
    const grant: RoutineItemManualGrant = {};
    if (dhikir > 0) grant.dhikir = dhikir;
    if (duas > 0) grant.duas = duas;
    return { grant, hasAnyGrant: dhikir > 0 || duas > 0 };
  }

  const span = Math.max(0, item.endAyah - item.startAyah + 1);
  const earnedAyahs =
    (existingProgress?.itemEarnedAyahs?.[key] ?? 0) + Math.max(0, extraEarnedAyahs);
  const ayahs = Math.max(0, span - earnedAyahs);
  const grant: RoutineItemManualGrant = {};
  if (ayahs > 0) grant.ayahs = ayahs;
  return { grant, hasAnyGrant: ayahs > 0 };
}

/**
 * Computes the exact reversal delta when unchecking a previously completed routine item.
 * Only subtracts counts that were granted by marking the item complete (preserving reader taps).
 */
export function computeItemReversalOnUncheck(params: {
  item: NormalizedRoutineItem;
  itemIndex: number;
  wasCompleted: boolean;
  existingProgress?: RoutineProgress;
}): RoutineItemManualGrant {
  const { item, itemIndex, wasCompleted, existingProgress } = params;
  if (!wasCompleted) return {};
  const key = String(itemIndex);
  const recorded = existingProgress?.manualGrantedByItem?.[key];
  if (recorded) {
    return {
      ...(recorded.dhikir && recorded.dhikir > 0 ? { dhikir: recorded.dhikir } : {}),
      ...(recorded.duas && recorded.duas > 0 ? { duas: recorded.duas } : {}),
      ...(recorded.ayahs && recorded.ayahs > 0 ? { ayahs: recorded.ayahs } : {}),
      ...(recorded.checklist && recorded.checklist > 0
        ? { checklist: recorded.checklist }
        : {}),
    };
  }
  // Backwards-compatible fallback for legacy dua checks stored before manualGrantedByItem
  if (item.kind === 'checklist') {
    return { checklist: 1 };
  }

  if (item.kind === 'dua') {
    const earnedDuas = existingProgress?.itemEarnedDuas?.[key] ?? 0;
    return earnedDuas > 0 ? {} : { duas: 1 };
  }
  return {};
}

function resolveDuaItemIndex(
  items: NormalizedRoutineItem[],
  duaId: string,
  routineItemIndex?: number
): number {
  const indexed =
    routineItemIndex !== undefined ? items[routineItemIndex] : undefined;
  if (indexed && isDuaRoutineItem(indexed) && indexed.duaId === duaId) {
    return routineItemIndex!;
  }
  return items.findIndex((it) => isDuaRoutineItem(it) && it.duaId === duaId);
}

export async function recordDhikirDelta(params: {
  duaId: string;
  delta: number;
  dateKey?: string;
  routineId?: string;
  routineItemIndex?: number;
}): Promise<void> {
  const {
    duaId,
    delta,
    dateKey = getTodayDateKey(),
    routineId,
    routineItemIndex,
  } = params;
  if (!duaId || delta === 0) return;

  await db.transaction(
    'rw',
    [db.readingHistory, db.routineProgress, db.routines],
    async () => {
      const existing = await db.readingHistory.get(dateKey);
      const record = normalizeHistoryRecord(dateKey, existing);
      const { record: nextRecord, appliedDelta } = applyDhikirDeltaToRecord(
        record,
        duaId,
        delta
      );
      await db.readingHistory.put(nextRecord);

      if (routineId && appliedDelta !== 0) {
        const routine = await db.routines.get(routineId);
        if (!routine) return;
        const items = getRoutineItems(routine);
        const resolvedIdx = resolveDuaItemIndex(items, duaId, routineItemIndex);
        if (resolvedIdx === -1) return;

        const rawProgress = await db.routineProgress.get(routineId);
        const existingProgress = isRoutineProgressCurrent(rawProgress, dateKey)
          ? rawProgress
          : undefined;
        const idxKey = String(resolvedIdx);
        const prevEarned = existingProgress?.itemEarnedDhikir?.[idxKey] ?? 0;
        const nextEarned = Math.max(0, prevEarned + appliedDelta);
        const nextEarnedMap = { ...(existingProgress?.itemEarnedDhikir ?? {}) };
        if (nextEarned > 0) {
          nextEarnedMap[idxKey] = nextEarned;
        } else {
          delete nextEarnedMap[idxKey];
        }

        if (existingProgress) {
          await db.routineProgress.put({
            ...existingProgress,
            itemEarnedDhikir: nextEarnedMap,
            lastUpdated: Date.now(),
          });
        } else {
          const { totalUnits } = computeRoutineProgressMetrics(routine, []);
          await db.routineProgress.put({
            routineId,
            dayKey: dateKey,
            lastReadSurah: 0,
            lastReadAyah: 0,
            lastReadDuaId: duaId,
            lastReadItemIndex: resolvedIdx,
            lastItemCompleted: false,
            completedItemIndexes: [],
            itemEarnedDhikir: nextEarnedMap,
            completedAyahsCount: 0,
            totalAyahsCount: totalUnits,
            percentage: 0,
            lastUpdated: Date.now(),
          });
        }
      }
    }
  );
}

/**
 * Records tilawat ayahs read from a Quranic dua inside the Surah view.
 * Intentionally does NOT touch `globalLastRead` (so nightly Baqarah 285–286
 * never overwrites the user's khatm resume point). Inside a routine it also
 * tracks `itemEarnedAyahs` for the dua item so completion never double-counts.
 */
export async function recordDuaPassageAyahs(params: {
  duaId: string;
  delta: number;
  routineId?: string;
  routineItemIndex?: number;
}): Promise<void> {
  const { duaId, delta, routineId, routineItemIndex } = params;
  if (!duaId || !Number.isFinite(delta) || delta <= 0) return;
  const dateKey = getTodayDateKey();

  await db.transaction(
    'rw',
    [db.readingHistory, db.routineProgress, db.routines],
    async () => {
      const existing = await db.readingHistory.get(dateKey);
      const record = normalizeHistoryRecord(dateKey, existing);
      await db.readingHistory.put(applyAyahsDeltaToRecord(record, delta));

      if (!routineId) return;
      const routine = await db.routines.get(routineId);
      if (!routine) return;
      const items = getRoutineItems(routine);
      const resolvedIdx = resolveDuaItemIndex(items, duaId, routineItemIndex);
      if (resolvedIdx === -1) return;

      const rawProgress = await db.routineProgress.get(routineId);
      const existingProgress = isRoutineProgressCurrent(rawProgress, dateKey)
        ? rawProgress
        : undefined;
      const idxKey = String(resolvedIdx);
      const nextEarnedMap = { ...(existingProgress?.itemEarnedAyahs ?? {}) };
      nextEarnedMap[idxKey] = (nextEarnedMap[idxKey] ?? 0) + delta;

      if (existingProgress) {
        await db.routineProgress.put({
          ...existingProgress,
          itemEarnedAyahs: nextEarnedMap,
          lastUpdated: Date.now(),
        });
      } else {
        const { totalUnits } = computeRoutineProgressMetrics(routine, []);
        await db.routineProgress.put({
          routineId,
          dayKey: dateKey,
          lastReadSurah: 0,
          lastReadAyah: 0,
          lastReadDuaId: duaId,
          lastReadItemIndex: resolvedIdx,
          lastItemCompleted: false,
          completedItemIndexes: [],
          itemEarnedAyahs: nextEarnedMap,
          completedAyahsCount: 0,
          totalAyahsCount: totalUnits,
          percentage: 0,
          lastUpdated: Date.now(),
        });
      }
    }
  );
}

export async function recordDuaCompleted(params: {
  duaId: string;
  delta?: number;
  dateKey?: string;
  routineId?: string;
  routineItemIndex?: number;
}): Promise<void> {
  const {
    duaId,
    delta = 1,
    dateKey = getTodayDateKey(),
    routineId,
    routineItemIndex,
  } = params;
  if (!duaId || delta === 0) return;

  await db.transaction(
    'rw',
    [db.readingHistory, db.routineProgress, db.routines],
    async () => {
      const existing = await db.readingHistory.get(dateKey);
      const record = normalizeHistoryRecord(dateKey, existing);
      const next = applyDuaCountDelta(record, duaId, delta);
      await db.readingHistory.put(next);

      if (routineId) {
        const routine = await db.routines.get(routineId);
        if (!routine) return;
        const items = getRoutineItems(routine);
        const resolvedIdx = resolveDuaItemIndex(items, duaId, routineItemIndex);
        if (resolvedIdx === -1) return;

        const rawProgress = await db.routineProgress.get(routineId);
        const existingProgress = isRoutineProgressCurrent(rawProgress, dateKey)
          ? rawProgress
          : undefined;
        const idxKey = String(resolvedIdx);
        const prevEarned = existingProgress?.itemEarnedDuas?.[idxKey] ?? 0;
        const nextEarned = Math.max(0, prevEarned + delta);
        const nextEarnedMap = { ...(existingProgress?.itemEarnedDuas ?? {}) };
        if (nextEarned > 0) {
          nextEarnedMap[idxKey] = nextEarned;
        } else {
          delete nextEarnedMap[idxKey];
        }

        if (existingProgress) {
          await db.routineProgress.put({
            ...existingProgress,
            itemEarnedDuas: nextEarnedMap,
            lastUpdated: Date.now(),
          });
        } else {
          const { totalUnits } = computeRoutineProgressMetrics(routine, []);
          await db.routineProgress.put({
            routineId,
            dayKey: dateKey,
            lastReadSurah: 0,
            lastReadAyah: 0,
            lastReadDuaId: duaId,
            lastReadItemIndex: resolvedIdx,
            lastItemCompleted: false,
            completedItemIndexes: [],
            itemEarnedDuas: nextEarnedMap,
            completedAyahsCount: 0,
            totalAyahsCount: totalUnits,
            percentage: 0,
            lastUpdated: Date.now(),
          });
        }
      }
    }
  );
}

export function getRoutineItems(
  routine: Pick<Routine, 'surahIds' | 'items'>
): NormalizedRoutineItem[] {
  const source: RoutineItem[] =
    routine.items && routine.items.length > 0
      ? routine.items
      : routine.surahIds.map((id) => ({ kind: 'surah', surahId: id }));

  const normalized: NormalizedRoutineItem[] = [];
  for (const item of source) {
    if (isChecklistRoutineItem(item)) {
      const title = item.titleBangla?.trim();
      if (!title) continue;
      normalized.push({
        kind: 'checklist',
        checklistId: item.checklistId,
        titleBangla: title,
        categoryKey: item.categoryKey,
      });
    } else if (isDuaRoutineItem(item)) {
      const dua = resolveDuaById(item.duaId);
      if (!dua) continue;
      normalized.push({
        kind: 'dua',
        duaId: item.duaId,
        targetCount: Math.max(1, item.targetCount ?? dua.repeatCount ?? 1),
      });
    } else {
      const meta = SURAH_MAP[item.surahId];
      if (!meta) continue;
      const total = meta.versesCount;
      const start = Math.min(Math.max(item.startAyah ?? 1, 1), total);
      const end = Math.min(Math.max(item.endAyah ?? total, start), total);
      normalized.push({
        kind: 'surah',
        surahId: item.surahId,
        startAyah: start,
        endAyah: end,
      });
    }
  }
  return normalized;
}

export function getRoutineItemUnits(item: NormalizedRoutineItem): number {
  return item.kind === 'surah' ? item.endAyah - item.startAyah + 1 : 1;
}

export function getRoutineSummaryCounts(
  input: Pick<Routine, 'surahIds' | 'items'> | RoutineItem[]
): {
  totalUnits: number;
  totalAyahs: number;
  duaCount: number;
  surahCount: number;
  checklistCount: number;
} {
  const items = Array.isArray(input)
    ? getRoutineItems({ surahIds: [], items: input })
    : getRoutineItems(input);

  let totalAyahs = 0;
  let duaCount = 0;
  let surahCount = 0;
  let checklistCount = 0;
  for (const item of items) {
    if (item.kind === 'checklist') {
      checklistCount += 1;
    } else if (item.kind === 'dua') {
      duaCount += 1;
    } else {
      surahCount += 1;
      totalAyahs += item.endAyah - item.startAyah + 1;
    }
  }
  return {
    totalUnits: totalAyahs + duaCount + checklistCount,
    totalAyahs,
    duaCount,
    surahCount,
    checklistCount,
  };
}

export function computeRoutineTotalAyahs(
  input: Pick<Routine, 'surahIds' | 'items'> | RoutineItem[] | number[]
): number {
  if (Array.isArray(input)) {
    if (input.length === 0) return 0;
    if (typeof input[0] === 'number') {
      return (input as number[]).reduce(
        (sum, id) => sum + (SURAH_MAP[id]?.versesCount ?? 0),
        0
      );
    }
    return getRoutineItems({ surahIds: [], items: input as RoutineItem[] }).reduce(
      (sum, item) => sum + getRoutineItemUnits(item),
      0
    );
  }
  return getRoutineItems(input).reduce(
    (sum, item) => sum + getRoutineItemUnits(item),
    0
  );
}

export function computeRoutineCompletedAyahs(
  routine: Pick<Routine, 'surahIds' | 'items'>,
  lastReadSurah: number,
  lastReadAyah: number,
  itemIndex?: number
): number {
  const items = getRoutineItems(routine);
  let completed = 0;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item.kind === 'dua' || item.kind === 'checklist') {
      completed += 1;
      continue;
    }
    const span = item.endAyah - item.startAyah + 1;
    const matchesItem =
      itemIndex !== undefined
        ? i === itemIndex && item.surahId === lastReadSurah
        : item.surahId === lastReadSurah &&
          lastReadAyah >= item.startAyah &&
          lastReadAyah <= item.endAyah;

    if (matchesItem || (itemIndex === undefined && item.surahId === lastReadSurah)) {
      const within = Math.min(Math.max(lastReadAyah - item.startAyah + 1, 0), span);
      completed += within;
      break;
    }
    completed += span;
  }
  return completed;
}

export function computeRoutineCompletedUnitsForDua(
  routine: Pick<Routine, 'surahIds' | 'items'>,
  duaId: string,
  itemIndex: number | undefined,
  completed: boolean
): number {
  const items = getRoutineItems(routine);
  let units = 0;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const isMatch =
      item.kind === 'dua' &&
      (itemIndex !== undefined ? i === itemIndex && item.duaId === duaId : item.duaId === duaId);
    if (isMatch) {
      if (completed) units += 1;
      break;
    }
    units += getRoutineItemUnits(item);
  }
  return units;
}

export function getCompletedItemIndexes(
  routine: Pick<Routine, 'surahIds' | 'items'>,
  progress?: RoutineProgress
): number[] {
  if (!progress) return [];
  const items = getRoutineItems(routine);
  if (items.length === 0) return [];

  if (Array.isArray(progress.completedItemIndexes)) {
    return Array.from(
      new Set(
        progress.completedItemIndexes.filter(
          (idx) => Number.isInteger(idx) && idx >= 0 && idx < items.length
        )
      )
    ).sort((a, b) => a - b);
  }

  let lastIdx =
    progress.lastReadItemIndex !== undefined &&
    progress.lastReadItemIndex >= 0 &&
    progress.lastReadItemIndex < items.length
      ? progress.lastReadItemIndex
      : -1;

  if (lastIdx === -1) {
    if (progress.lastReadDuaId) {
      lastIdx = items.findIndex(
        (it) => it.kind === 'dua' && it.duaId === progress.lastReadDuaId
      );
    } else if (progress.lastReadSurah > 0) {
      lastIdx = items.findIndex(
        (it) =>
          it.kind === 'surah' &&
          it.surahId === progress.lastReadSurah &&
          progress.lastReadAyah >= it.startAyah &&
          progress.lastReadAyah <= it.endAyah
      );
      if (lastIdx === -1) {
        lastIdx = items.findIndex(
          (it) => it.kind === 'surah' && it.surahId === progress.lastReadSurah
        );
      }
    }
  }

  if (lastIdx === -1) {
    return (progress.percentage ?? 0) >= 100
      ? items.map((_, idx) => idx)
      : [];
  }

  const indexes: number[] = [];
  for (let i = 0; i < lastIdx; i++) {
    indexes.push(i);
  }
  const activeItem = items[lastIdx];
  const isActiveDone =
    Boolean(progress.lastItemCompleted) ||
    (progress.percentage ?? 0) >= 100 ||
    (activeItem.kind === 'surah' && progress.lastReadAyah >= activeItem.endAyah);
  if (isActiveDone) {
    indexes.push(lastIdx);
  }
  return indexes;
}

export function computeRoutineProgressMetrics(
  routine: Pick<Routine, 'surahIds' | 'items'>,
  completedIndexes: number[],
  partialSurah?: { itemIndex: number; ayahNumber: number }
): { completedUnits: number; totalUnits: number; percentage: number } {
  const items = getRoutineItems(routine);
  const completedSet = new Set(completedIndexes);
  let totalUnits = 0;
  let completedUnits = 0;
  let completedFraction = 0;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const span = getRoutineItemUnits(item);
    totalUnits += span;
    if (completedSet.has(i)) {
      completedUnits += span;
      completedFraction += 1;
    } else if (
      partialSurah &&
      partialSurah.itemIndex === i &&
      item.kind === 'surah'
    ) {
      const within = Math.min(
        Math.max(partialSurah.ayahNumber - item.startAyah + 1, 0),
        span
      );
      completedUnits += within;
      if (span > 0) {
        completedFraction += Math.min(within / span, 0.99);
      }
    }
  }

  let percentage = 0;
  if (items.length > 0) {
    if (completedSet.size >= items.length) {
      percentage = 100;
    } else {
      percentage = Math.min(
        99,
        Math.round((completedFraction / items.length) * 100)
      );
    }
  }

  return { completedUnits, totalUnits, percentage };
}

/**
 * Pure helper that remaps today's RoutineProgress (completed indexes, earned counts,
 * manual grants, and last-read pointer) after a routine's item list changes via
 * user editing or applying a published template update.
 */
export function computeRemappedRoutineProgress(params: {
  prevRoutine: Pick<Routine, 'surahIds' | 'items'>;
  nextRoutine: Pick<Routine, 'id' | 'surahIds' | 'items'>;
  existingProg: RoutineProgress;
  now?: number;
}): RoutineProgress | null {
  const { prevRoutine, nextRoutine, existingProg, now = Date.now() } = params;
  const oldItems = getRoutineItems(prevRoutine);
  const normalized = getRoutineItems(nextRoutine);
  const oldCompletedSet = new Set(
    getCompletedItemIndexes(prevRoutine, existingProg)
  );

  const remappedCompleted: number[] = [];
  const remappedEarnedDhikir: Record<string, number> = {};
  const remappedEarnedDuas: Record<string, number> = {};
  const remappedEarnedAyahs: Record<string, number> = {};
  const remappedManualGranted: Record<string, RoutineItemManualGrant> = {};
  const usedNew = new Set<number>();

  for (let oldIdx = 0; oldIdx < oldItems.length; oldIdx++) {
    const oldIt = oldItems[oldIdx];
    if (!oldIt) continue;
    const matchedNewIdx = normalized.findIndex((newIt, idx) => {
      if (usedNew.has(idx)) return false;
      if (oldIt.kind === 'checklist' && newIt.kind === 'checklist') {
        return oldIt.checklistId === newIt.checklistId;
      }
      if (oldIt.kind === 'dua' && newIt.kind === 'dua') {
        return oldIt.duaId === newIt.duaId;
      }
      if (oldIt.kind === 'surah' && newIt.kind === 'surah') {
        return (
          oldIt.surahId === newIt.surahId &&
          oldIt.startAyah === newIt.startAyah &&
          oldIt.endAyah === newIt.endAyah
        );
      }
      return false;
    });
    if (matchedNewIdx === -1) continue;
    usedNew.add(matchedNewIdx);
    const oldKey = String(oldIdx);
    const newKey = String(matchedNewIdx);
    if (oldCompletedSet.has(oldIdx)) {
      remappedCompleted.push(matchedNewIdx);
    }
    if (existingProg.itemEarnedDhikir?.[oldKey]) {
      remappedEarnedDhikir[newKey] = existingProg.itemEarnedDhikir[oldKey];
    }
    if (existingProg.itemEarnedDuas?.[oldKey]) {
      remappedEarnedDuas[newKey] = existingProg.itemEarnedDuas[oldKey];
    }
    if (existingProg.itemEarnedAyahs?.[oldKey]) {
      remappedEarnedAyahs[newKey] = existingProg.itemEarnedAyahs[oldKey];
    }
    if (existingProg.manualGrantedByItem?.[oldKey]) {
      remappedManualGranted[newKey] = existingProg.manualGrantedByItem[oldKey];
    }
  }
  remappedCompleted.sort((a, b) => a - b);

  let matchedLastIdx = -1;
  if (existingProg.lastReadDuaId) {
    matchedLastIdx = normalized.findIndex(
      (it) => it.kind === 'dua' && it.duaId === existingProg.lastReadDuaId
    );
  } else if (existingProg.lastReadSurah > 0) {
    matchedLastIdx = normalized.findIndex(
      (it) =>
        it.kind === 'surah' &&
        it.surahId === existingProg.lastReadSurah &&
        existingProg.lastReadAyah >= it.startAyah &&
        existingProg.lastReadAyah <= it.endAyah
    );
  }

  const hasAnyEarned =
    Object.keys(remappedEarnedDhikir).length > 0 ||
    Object.keys(remappedEarnedDuas).length > 0 ||
    Object.keys(remappedEarnedAyahs).length > 0 ||
    Object.keys(remappedManualGranted).length > 0;

  if (matchedLastIdx === -1 && remappedCompleted.length === 0 && !hasAnyEarned) {
    return null;
  }

  const partialSurah =
    matchedLastIdx !== -1 &&
    normalized[matchedLastIdx]?.kind === 'surah' &&
    !remappedCompleted.includes(matchedLastIdx)
      ? { itemIndex: matchedLastIdx, ayahNumber: existingProg.lastReadAyah }
      : undefined;
  const { completedUnits, totalUnits, percentage } =
    computeRoutineProgressMetrics(nextRoutine, remappedCompleted, partialSurah);

  return {
    routineId: nextRoutine.id,
    dayKey: existingProg.dayKey,
    lastReadItemIndex: matchedLastIdx !== -1 ? matchedLastIdx : undefined,
    lastReadSurah: matchedLastIdx !== -1 ? existingProg.lastReadSurah : 0,
    lastReadAyah: matchedLastIdx !== -1 ? existingProg.lastReadAyah : 0,
    lastReadDuaId: matchedLastIdx !== -1 ? existingProg.lastReadDuaId : undefined,
    lastItemCompleted:
      matchedLastIdx !== -1 && remappedCompleted.includes(matchedLastIdx),
    completedItemIndexes: remappedCompleted,
    itemEarnedDhikir: remappedEarnedDhikir,
    itemEarnedDuas: remappedEarnedDuas,
    itemEarnedAyahs: remappedEarnedAyahs,
    manualGrantedByItem: remappedManualGranted,
    completedAyahsCount: completedUnits,
    totalAyahsCount: totalUnits,
    percentage,
    lastUpdated: now,
  };
}

/**
 * Remaps or clears `routineProgress` and reconciles today's `readingHistory.routinesCompleted`
 * whenever an existing routine's items change (user edit or template update).
 */
export async function remapRoutineProgressAfterItemUpdate(params: {
  prevRoutine?: Routine;
  nextRoutine: Routine;
  currentDayKey?: string;
  location?: FastingLocation;
  method?: FastingCalculationMethod;
}): Promise<void> {
  const {
    prevRoutine,
    nextRoutine,
    currentDayKey = getTodayDateKey(),
    location = activeIslamicLocation,
    method = activeIslamicMethod,
  } = params;

  await db.transaction(
    'rw',
    [db.routineProgress, db.readingHistory],
    async () => {
      const existingProg = await db.routineProgress.get(nextRoutine.id);
      if (!existingProg) return;

      if (
        !prevRoutine ||
        !isRoutineProgressCurrent(existingProg, currentDayKey, location, method)
      ) {
        await db.routineProgress.delete(nextRoutine.id);
        return;
      }

      const remapped = computeRemappedRoutineProgress({
        prevRoutine,
        nextRoutine,
        existingProg,
      });

      if (!remapped) {
        await db.routineProgress.delete(nextRoutine.id);
      } else {
        await db.routineProgress.put({
          ...remapped,
          dayKey: existingProg.dayKey ?? currentDayKey,
        });
      }

      const newPercentage = remapped?.percentage ?? 0;
      const existingHistory = await db.readingHistory.get(currentDayKey);
      const hasRoutineLogged = Boolean(
        existingHistory?.routinesCompleted?.includes(nextRoutine.id)
      );
      if (newPercentage >= 100 && !hasRoutineLogged) {
        const record = normalizeHistoryRecord(currentDayKey, existingHistory);
        await db.readingHistory.put({
          ...record,
          routinesCompleted: [...record.routinesCompleted, nextRoutine.id],
        });
      } else if (newPercentage < 100 && hasRoutineLogged && existingHistory) {
        const record = normalizeHistoryRecord(currentDayKey, existingHistory);
        await db.readingHistory.put({
          ...record,
          routinesCompleted: record.routinesCompleted.filter(
            (id) => id !== nextRoutine.id
          ),
        });
      }
    }
  );
}

export async function toggleRoutineItemCompleted(params: {
  routineId: string;
  itemIndex: number;
  completed: boolean;
}): Promise<RoutineProgress | undefined> {
  const { routineId, itemIndex, completed } = params;
  const now = Date.now();
  const todayKey = getTodayDateKey();
  let updated: RoutineProgress | undefined;

  await db.transaction(
    'rw',
    [db.routineProgress, db.routines, db.readingHistory],
    async () => {
      const routine = await db.routines.get(routineId);
      if (!routine) return;

      const items = getRoutineItems(routine);
      if (itemIndex < 0 || itemIndex >= items.length) return;

      const rawExisting = await db.routineProgress.get(routineId);
      const existing = isRoutineProgressCurrent(rawExisting, todayKey)
        ? rawExisting
        : undefined;
      const completedSet = new Set(getCompletedItemIndexes(routine, existing));
      const wasCompleted = completedSet.has(itemIndex);
      if (completed) {
        completedSet.add(itemIndex);
      } else {
        completedSet.delete(itemIndex);
      }
      const nextCompletedIndexes = Array.from(completedSet).sort((a, b) => a - b);

      const clearedActive = !completed && existing?.lastReadItemIndex === itemIndex;
      const partialSurah =
        !clearedActive &&
        existing?.lastReadItemIndex !== undefined &&
        existing.lastReadItemIndex !== itemIndex &&
        !completedSet.has(existing.lastReadItemIndex) &&
        items[existing.lastReadItemIndex]?.kind === 'surah' &&
        existing.lastReadAyah > 0
          ? { itemIndex: existing.lastReadItemIndex, ayahNumber: existing.lastReadAyah }
          : undefined;

      const { completedUnits, totalUnits, percentage } =
        computeRoutineProgressMetrics(routine, nextCompletedIndexes, partialSurah);

      const idxKey = String(itemIndex);
      const toggledItem = items[itemIndex];
      const nextManualGranted = { ...(existing?.manualGrantedByItem ?? {}) };
      let dhikirDelta = 0;
      let duaDelta = 0;
      let ayahsDelta = 0;
      let checklistDelta = 0;

      if (completed && !wasCompleted) {
        const { grant, hasAnyGrant } = computeItemGrantOnComplete({
          item: toggledItem,
          itemIndex,
          existingProgress: existing,
        });
        if (hasAnyGrant) {
          nextManualGranted[idxKey] = grant;
          dhikirDelta = grant.dhikir ?? 0;
          duaDelta = grant.duas ?? 0;
          ayahsDelta = grant.ayahs ?? 0;
          checklistDelta = grant.checklist ?? 0;
        }
      } else if (!completed && wasCompleted) {
        const reversal = computeItemReversalOnUncheck({
          item: toggledItem,
          itemIndex,
          wasCompleted,
          existingProgress: existing,
        });
        dhikirDelta = -(reversal.dhikir ?? 0);
        duaDelta = -(reversal.duas ?? 0);
        ayahsDelta = -(reversal.ayahs ?? 0);
        checklistDelta = -(reversal.checklist ?? 0);
        delete nextManualGranted[idxKey];
      }

      updated = {
        routineId,
        dayKey: todayKey,
        lastReadSurah: clearedActive ? 0 : existing?.lastReadSurah ?? 0,
        lastReadAyah: clearedActive ? 0 : existing?.lastReadAyah ?? 0,
        lastReadDuaId: clearedActive ? undefined : existing?.lastReadDuaId,
        lastReadItemIndex: clearedActive ? undefined : existing?.lastReadItemIndex,
        lastItemCompleted:
          clearedActive
            ? false
            : existing?.lastReadItemIndex !== undefined
              ? completedSet.has(existing.lastReadItemIndex)
              : completed,
        completedItemIndexes: nextCompletedIndexes,
        itemEarnedDhikir: existing?.itemEarnedDhikir,
        itemEarnedDuas: existing?.itemEarnedDuas,
        itemEarnedAyahs: existing?.itemEarnedAyahs,
        manualGrantedByItem: nextManualGranted,
        completedAyahsCount: completedUnits,
        totalAyahsCount: totalUnits,
        percentage,
        lastUpdated: now,
      };

      await db.routineProgress.put(updated);

      const existingHistory = await db.readingHistory.get(todayKey);
      const hasRoutineLogged = Boolean(
        existingHistory?.routinesCompleted?.includes(routineId)
      );
      const shouldAddRoutine = percentage >= 100 && !hasRoutineLogged;
      const shouldRemoveRoutine = percentage < 100 && hasRoutineLogged;

      if (
        dhikirDelta !== 0 ||
        duaDelta !== 0 ||
        ayahsDelta !== 0 ||
        checklistDelta !== 0 ||
        shouldAddRoutine ||
        shouldRemoveRoutine
      ) {
        let nextRecord = normalizeHistoryRecord(todayKey, existingHistory);
        if (toggledItem.kind === 'checklist') {
          if (checklistDelta !== 0) {
            nextRecord = {
              ...nextRecord,
              checklistCount: Math.max(
                0,
                (nextRecord.checklistCount ?? 0) + checklistDelta
              ),
            };
          }
        } else if (toggledItem.kind === 'dua') {
          if (dhikirDelta !== 0) {
            nextRecord = applyDhikirDeltaToRecord(
              nextRecord,
              toggledItem.duaId,
              dhikirDelta
            ).record;
          }
          if (duaDelta !== 0) {
            nextRecord = applyDuaCountDelta(
              nextRecord,
              toggledItem.duaId,
              duaDelta
            );
          }
          // Quranic duas also grant/reverse tilawat ayahs
          if (ayahsDelta !== 0) {
            nextRecord = applyAyahsDeltaToRecord(nextRecord, ayahsDelta);
          }
        } else if (ayahsDelta !== 0) {
          nextRecord = applyAyahsDeltaToRecord(nextRecord, ayahsDelta);
        }

        if (shouldAddRoutine) {
          nextRecord = {
            ...nextRecord,
            routinesCompleted: [...nextRecord.routinesCompleted, routineId],
          };
        } else if (shouldRemoveRoutine) {
          nextRecord = {
            ...nextRecord,
            routinesCompleted: nextRecord.routinesCompleted.filter(
              (id) => id !== routineId
            ),
          };
        }
        await db.readingHistory.put(nextRecord);
      }
    }
  );

  return updated;
}

let initPromise: Promise<void> | null = null;

export function ensureDatabaseInitialized(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      const existingSettings = await db.settings.get('app');
      if (!existingSettings) {
        await db.settings.put(DEFAULT_SETTINGS);
        syncIslamicClockSettings(DEFAULT_SETTINGS);
      } else {
        const normalized = normalizeThemeSettings(
          existingSettings.theme,
          existingSettings.colorMode
        );
        const existingLocation =
          existingSettings.fastingLocation ?? DEFAULT_FASTING_LOCATION;
        const resolvedHijri = resolveHijriOffsetSettings(
          existingLocation,
          existingSettings.hijriOffsetDays,
          existingSettings.hijriOffsetMode
        );
        const needsMigration =
          (existingSettings.theme as string) !== normalized.theme ||
          existingSettings.colorMode !== normalized.colorMode ||
          existingSettings.hijriOffsetMode !== resolvedHijri.hijriOffsetMode ||
          existingSettings.hijriOffsetDays !== resolvedHijri.hijriOffsetDays;
        if (needsMigration) {
          const migrated: Settings = {
            ...DEFAULT_SETTINGS,
            ...existingSettings,
            theme: normalized.theme,
            colorMode: normalized.colorMode,
            hijriOffsetMode: resolvedHijri.hijriOffsetMode,
            hijriOffsetDays: resolvedHijri.hijriOffsetDays,
            key: 'app',
          };
          await db.settings.put(migrated);
          syncIslamicClockSettings(migrated);
        } else {
          syncIslamicClockSettings(existingSettings);
        }
      }
      await resetStaleRoutineProgressIfNeeded();
    })();
  }
  return initPromise;
}

export async function updateReadingProgress(params: {
  surahId: number;
  ayahNumber: number;
  pageNumber: number;
  routineId?: string;
  routineItemIndex?: number;
  incrementTodayAyahs?: number;
  markItemCompleted?: boolean;
}): Promise<void> {
  const {
    surahId,
    ayahNumber,
    pageNumber,
    routineId,
    routineItemIndex,
    incrementTodayAyahs = 0,
    markItemCompleted = false,
  } = params;
  const surah = SURAH_MAP[surahId];
  if (!surah) return;

  const now = Date.now();
  const todayKey = getTodayDateKey();

  await db.transaction(
    'rw',
    [db.globalLastRead, db.routineProgress, db.routines, db.readingHistory],
    async () => {
      await db.globalLastRead.put({
        id: 'current',
        surahId,
        surahNameBangla: surah.nameBangla,
        ayahNumber,
        pageNumber,
        timestamp: now,
      });
      if (ayahNumber >= surah.versesCount) {
        await db.globalLastRead.delete(`surah-${surahId}`);
      } else {
        await db.globalLastRead.put({
          id: `surah-${surahId}`,
          surahId,
          surahNameBangla: surah.nameBangla,
          ayahNumber,
          pageNumber,
          timestamp: now,
        });
      }

      let extraManualAyahs = 0;
      const completedRoutineIds: string[] = [];

      const allRoutines = await db.routines.toArray();
      const routinesById = new Map(allRoutines.map((r) => [r.id, r]));
      const creditable: CreditableRoutine[] = allRoutines.map((r) => ({
        id: r.id,
        assignedDays: r.assignedDays ?? [],
        surahItems: getRoutineItems(r).flatMap((it, index) =>
          it.kind === 'surah'
            ? [
                {
                  index,
                  surahId: it.surahId,
                  startAyah: it.startAyah,
                  endAyah: it.endAyah,
                },
              ]
            : []
        ),
      }));
      const targets = selectRoutineCreditTargets({
        routines: creditable,
        surahId,
        ayahNumber,
        islamicWeekday: getIslamicWeekdayForInstant(
          getCurrentNow(),
          activeIslamicLocation,
          activeIslamicMethod
        ),
        explicitRoutineId: routineId,
        explicitItemIndex: routineItemIndex,
      });

      for (const target of targets) {
        const routine = routinesById.get(target.routineId);
        if (!routine) continue;
        const items = getRoutineItems(routine);
        const resolvedIdx = target.itemIndex;
        const matchedItem = items[resolvedIdx];
        if (!matchedItem || matchedItem.kind !== 'surah') continue;
        const isExplicit = target.routineId === routineId;
        const targetRoutineId = routine.id;

        const rawExistingProgress = await db.routineProgress.get(targetRoutineId);
        const existingProgress = isRoutineProgressCurrent(
          rawExistingProgress,
          todayKey
        )
          ? rawExistingProgress
          : undefined;
        const completedSet = new Set(
          getCompletedItemIndexes(routine, existingProgress)
        );
        const wasAlreadyCompleted = completedSet.has(resolvedIdx);
        const itemDone =
          (isExplicit && markItemCompleted) || ayahNumber >= matchedItem.endAyah;
        if (itemDone) {
          completedSet.add(resolvedIdx);
        }
        const nextCompletedIndexes = Array.from(completedSet).sort((a, b) => a - b);

        const idxKey = String(resolvedIdx);
        const nextItemEarnedAyahs = { ...(existingProgress?.itemEarnedAyahs ?? {}) };
        if (incrementTodayAyahs > 0) {
          nextItemEarnedAyahs[idxKey] =
            (nextItemEarnedAyahs[idxKey] ?? 0) + incrementTodayAyahs;
        }

        const nextManualGranted = { ...(existingProgress?.manualGrantedByItem ?? {}) };
        if (itemDone && !wasAlreadyCompleted) {
          const { grant, hasAnyGrant } = computeItemGrantOnComplete({
            item: matchedItem,
            itemIndex: resolvedIdx,
            existingProgress,
            extraEarnedAyahs: incrementTodayAyahs,
          });
          if (hasAnyGrant && grant.ayahs) {
            // Daily ayah total is counted once even when several routines are credited.
            extraManualAyahs = Math.max(extraManualAyahs, grant.ayahs);
            nextManualGranted[idxKey] = grant;
          }
        }

        const { completedUnits, totalUnits, percentage } =
          computeRoutineProgressMetrics(routine, nextCompletedIndexes, {
            itemIndex: resolvedIdx,
            ayahNumber,
          });

        await db.routineProgress.put({
          routineId: targetRoutineId,
          dayKey: todayKey,
          lastReadSurah: surahId,
          lastReadAyah: ayahNumber,
          lastReadDuaId: undefined,
          lastReadItemIndex: resolvedIdx,
          lastItemCompleted: completedSet.has(resolvedIdx),
          completedItemIndexes: nextCompletedIndexes,
          itemEarnedDhikir: existingProgress?.itemEarnedDhikir,
          itemEarnedDuas: existingProgress?.itemEarnedDuas,
          itemEarnedAyahs: nextItemEarnedAyahs,
          manualGrantedByItem: nextManualGranted,
          completedAyahsCount: completedUnits,
          totalAyahsCount: totalUnits,
          percentage,
          lastUpdated: now,
        });

        if (percentage >= 100) {
          completedRoutineIds.push(targetRoutineId);
        }
      }

      const totalAyahsIncrement = incrementTodayAyahs + extraManualAyahs;
      if (totalAyahsIncrement > 0 || completedRoutineIds.length > 0) {
        const existingHistory = await db.readingHistory.get(todayKey);
        const todayRecord = normalizeHistoryRecord(todayKey, existingHistory);
        const updatedRoutines = [...todayRecord.routinesCompleted];
        for (const completedId of completedRoutineIds) {
          if (!updatedRoutines.includes(completedId)) {
            updatedRoutines.push(completedId);
          }
        }
        await db.readingHistory.put({
          ...todayRecord,
          ayahsCount: todayRecord.ayahsCount + totalAyahsIncrement,
          routinesCompleted: updatedRoutines,
        });
      }
    }
  );
}

export async function getSurahResumeAyah(surahId: number): Promise<number> {
  const surah = SURAH_MAP[surahId];
  if (!surah) return 1;

  const [perSurah, current] = await Promise.all([
    db.globalLastRead.get(`surah-${surahId}`),
    db.globalLastRead.get('current'),
  ]);

  let latest: GlobalLastRead | undefined = perSurah;
  if (
    current &&
    current.surahId === surahId &&
    (!latest || current.timestamp >= latest.timestamp)
  ) {
    latest = current;
  }

  if (!latest) return 1;
  if (latest.ayahNumber <= 1 || latest.ayahNumber >= surah.versesCount) {
    return 1;
  }
  return latest.ayahNumber;
}

export async function updateDuaRoutineProgress(params: {
  routineId: string;
  routineItemIndex?: number;
  duaId: string;
  completed: boolean;
  skipDuaHistoryLog?: boolean;
}): Promise<void> {
  const {
    routineId,
    routineItemIndex,
    duaId,
    completed,
    skipDuaHistoryLog = false,
  } = params;
  if (!resolveDuaById(duaId)) return;

  const now = Date.now();
  const todayKey = getTodayDateKey();

  await db.transaction(
    'rw',
    [db.routineProgress, db.routines, db.readingHistory],
    async () => {
      const routine = await db.routines.get(routineId);
      if (!routine) return;

      const items = getRoutineItems(routine);
      const indexedItem =
        routineItemIndex !== undefined ? items[routineItemIndex] : undefined;
      const resolvedIdx =
        indexedItem && isDuaRoutineItem(indexedItem) && indexedItem.duaId === duaId
          ? routineItemIndex!
          : items.findIndex((it) => isDuaRoutineItem(it) && it.duaId === duaId);

      if (resolvedIdx === -1) return;

      const rawExistingProgress = await db.routineProgress.get(routineId);
      const existingProgress = isRoutineProgressCurrent(
        rawExistingProgress,
        todayKey
      )
        ? rawExistingProgress
        : undefined;
      const completedSet = new Set(
        getCompletedItemIndexes(routine, existingProgress)
      );
      const wasAlreadyCompleted = completedSet.has(resolvedIdx);
      if (completed) {
        completedSet.add(resolvedIdx);
      }
      const nextCompletedIndexes = Array.from(completedSet).sort((a, b) => a - b);

      const partialSurah =
        existingProgress?.lastReadItemIndex !== undefined &&
        existingProgress.lastReadItemIndex !== resolvedIdx &&
        !completedSet.has(existingProgress.lastReadItemIndex) &&
        items[existingProgress.lastReadItemIndex]?.kind === 'surah' &&
        existingProgress.lastReadAyah > 0
          ? {
              itemIndex: existingProgress.lastReadItemIndex,
              ayahNumber: existingProgress.lastReadAyah,
            }
          : undefined;

      const idxKey = String(resolvedIdx);
      const matchedItem = items[resolvedIdx];
      const nextManualGranted = { ...(existingProgress?.manualGrantedByItem ?? {}) };
      let dhikirGrant = 0;
      let duaGrant = 0;
      let ayahsGrant = 0;

      if (completed && !wasAlreadyCompleted) {
        const { grant, hasAnyGrant } = computeItemGrantOnComplete({
          item: matchedItem,
          itemIndex: resolvedIdx,
          existingProgress,
          skipDuaHistoryLog,
        });
        if (hasAnyGrant) {
          nextManualGranted[idxKey] = grant;
          dhikirGrant = grant.dhikir ?? 0;
          duaGrant = grant.duas ?? 0;
          ayahsGrant = grant.ayahs ?? 0;
        }
      }

      const { completedUnits, totalUnits, percentage } =
        computeRoutineProgressMetrics(routine, nextCompletedIndexes, partialSurah);

      await db.routineProgress.put({
        routineId,
        dayKey: todayKey,
        lastReadSurah: 0,
        lastReadAyah: 0,
        lastReadDuaId: duaId,
        lastReadItemIndex: resolvedIdx,
        lastItemCompleted: completedSet.has(resolvedIdx),
        completedItemIndexes: nextCompletedIndexes,
        itemEarnedDhikir: existingProgress?.itemEarnedDhikir,
        itemEarnedDuas: existingProgress?.itemEarnedDuas,
        itemEarnedAyahs: existingProgress?.itemEarnedAyahs,
        manualGrantedByItem: nextManualGranted,
        completedAyahsCount: completedUnits,
        totalAyahsCount: totalUnits,
        percentage,
        lastUpdated: now,
      });

      if (dhikirGrant > 0 || duaGrant > 0 || ayahsGrant > 0 || percentage >= 100) {
        const existingHistory = await db.readingHistory.get(todayKey);
        let todayRecord = normalizeHistoryRecord(todayKey, existingHistory);
        if (ayahsGrant > 0) {
          todayRecord = applyAyahsDeltaToRecord(todayRecord, ayahsGrant);
        }
        if (dhikirGrant > 0) {
          todayRecord = applyDhikirDeltaToRecord(
            todayRecord,
            duaId,
            dhikirGrant
          ).record;
        }
        if (duaGrant > 0) {
          todayRecord = applyDuaCountDelta(todayRecord, duaId, duaGrant);
        }
        if (percentage >= 100 && !todayRecord.routinesCompleted.includes(routineId)) {
          todayRecord = {
            ...todayRecord,
            routinesCompleted: [...todayRecord.routinesCompleted, routineId],
          };
        }
        await db.readingHistory.put(todayRecord);
      }
    }
  );
}

export interface BackupPayload {
  version: 1;
  exportedAt: string;
  app: 'sukoon-quran';
  data: {
    routines: Routine[];
    routineProgress: RoutineProgress[];
    globalLastRead: GlobalLastRead[];
    readingHistory: ReadingHistory[];
    settings: Settings | undefined;
    customDuas?: CustomDua[];
    qazaProfile?: QazaProfile;
  };
}

export async function exportUserData(): Promise<BackupPayload> {
  const [
    routines,
    routineProgress,
    globalLastRead,
    readingHistory,
    settings,
    customDuas,
    qazaProfile,
  ] = await Promise.all([
    db.routines.toArray(),
    db.routineProgress.toArray(),
    db.globalLastRead.toArray(),
    db.readingHistory.toArray(),
    db.settings.get('app'),
    db.customDuas.orderBy('createdAt').toArray(),
    db.qazaProfile.get('default'),
  ]);

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    app: 'sukoon-quran',
    data: {
      routines,
      routineProgress,
      globalLastRead,
      readingHistory,
      settings,
      customDuas,
      ...(qazaProfile ? { qazaProfile } : {}),
    },
  };
}

export async function importUserData(raw: unknown): Promise<{
  routinesCount: number;
  historyDays: number;
  customDuasCount: number;
}> {
  if (!raw || typeof raw !== 'object') {
    throw new Error('অবৈধ ব্যাকআপ ফাইল।');
  }
  const payload = raw as Partial<BackupPayload>;
  if (payload.app !== 'sukoon-quran' || !payload.data) {
    throw new Error('এটি সুকূন অ্যাপের বৈধ JSON ব্যাকআপ নয়।');
  }

  const {
    routines = [],
    routineProgress = [],
    globalLastRead = [],
    readingHistory = [],
    settings,
    customDuas = [],
    qazaProfile,
  } = payload.data;

  if (
    !Array.isArray(routines) ||
    !Array.isArray(readingHistory) ||
    !Array.isArray(customDuas)
  ) {
    throw new Error('ব্যাকআপ ফাইলের কাঠামো সঠিক নয়।');
  }

  const validCustomDuas = customDuas
    .map((d) => normalizeStoredCustomDua(d))
    .filter((d): d is CustomDua => d !== null);

  await db.transaction(
    'rw',
    [
      db.routines,
      db.routineProgress,
      db.globalLastRead,
      db.readingHistory,
      db.cachedSurahs,
      db.settings,
      db.customDuas,
      db.qazaProfile,
    ],
    async () => {
      await db.routines.clear();
      await db.routineProgress.clear();
      await db.globalLastRead.clear();
      await db.readingHistory.clear();
      await db.customDuas.clear();
      await db.qazaProfile.clear();

      if (qazaProfile && typeof qazaProfile === 'object' && typeof qazaProfile.configured === 'boolean') {
        const now = Date.now();
        await db.qazaProfile.put({
          key: 'default',
          configured: qazaProfile.configured,
          includeWitr: qazaProfile.includeWitr !== false,
          includeFajrSunnat: qazaProfile.includeFajrSunnat === true,
          yearBasis: qazaProfile.yearBasis === 354 ? 354 : 365,
          dailyTargetWaqt:
            typeof qazaProfile.dailyTargetWaqt === 'number' && Number.isFinite(qazaProfile.dailyTargetWaqt)
              ? Math.max(1, Math.min(60, Math.floor(qazaProfile.dailyTargetWaqt)))
              : 6,
          initialCounts: sanitizeWaqtCounts(qazaProfile.initialCounts),
          remainingCounts: sanitizeWaqtCounts(qazaProfile.remainingCounts),
          totalCompleted:
            typeof qazaProfile.totalCompleted === 'number' && Number.isFinite(qazaProfile.totalCompleted)
              ? Math.max(0, Math.min(1000000, Math.floor(qazaProfile.totalCompleted)))
              : 0,
          totalAddedAfterSetup:
            typeof qazaProfile.totalAddedAfterSetup === 'number' && Number.isFinite(qazaProfile.totalAddedAfterSetup)
              ? Math.max(0, Math.min(1000000, Math.floor(qazaProfile.totalAddedAfterSetup)))
              : 0,
          setupDismissedOnHome: qazaProfile.setupDismissedOnHome === true,
          createdAt:
            typeof qazaProfile.createdAt === 'number' && qazaProfile.createdAt > 0
              ? Math.floor(qazaProfile.createdAt)
              : now,
          updatedAt: now,
          ...(sanitizeQazaLog(qazaProfile.log) ? { log: sanitizeQazaLog(qazaProfile.log) } : {}),
        });
      }

      if (validCustomDuas.length > 0) {
        await db.customDuas.bulkPut(validCustomDuas);
      }
      if (routines.length > 0) await db.routines.bulkPut(routines);
      if (routineProgress.length > 0) await db.routineProgress.bulkPut(routineProgress);
      if (globalLastRead.length > 0) await db.globalLastRead.bulkPut(globalLastRead);
      if (readingHistory.length > 0) {
        const normalizedHistory = readingHistory
          .filter(
            (h): h is ReadingHistory =>
              Boolean(h) && typeof h === 'object' && typeof h.date === 'string' && h.date.length > 0
          )
          .map((h) => normalizeHistoryRecord(h.date, h));
        if (normalizedHistory.length > 0) {
          await db.readingHistory.bulkPut(normalizedHistory);
        }
      }

      const cachedCount = await db.cachedSurahs.count();
      if (settings && typeof settings === 'object') {
        const sanitizeIdList = (val: unknown, maxLen: number): string[] =>
          Array.isArray(val)
            ? Array.from(
                new Set(
                  val.filter(
                    (id): id is string =>
                      typeof id === 'string' && id.trim().length > 0
                  )
                )
              ).slice(0, maxLen)
            : [];
        const { theme: safeTheme, colorMode: safeColorMode } =
          normalizeThemeSettings(settings.theme, settings.colorMode);
        const safeGlassMode: GlassMode =
          settings.glassMode && VALID_GLASS_MODES.has(settings.glassMode)
            ? settings.glassMode
            : (DEFAULT_SETTINGS.glassMode ?? 'frosted');
        const safeGlassOpacity =
          typeof settings.glassOpacity === 'number' &&
          Number.isFinite(settings.glassOpacity)
            ? clampGlassOpacity(settings.glassOpacity)
            : GLASS_PRESET_OPACITY[safeGlassMode];
        const safeFontSize =
          typeof settings.fontSize === 'number' && Number.isFinite(settings.fontSize)
            ? Math.max(14, Math.min(80, Math.round(settings.fontSize)))
            : DEFAULT_SETTINGS.fontSize;
        const safeAutoScrollSpeed =
          typeof settings.autoScrollSpeed === 'number' &&
          Number.isFinite(settings.autoScrollSpeed)
            ? Math.max(0, Math.min(10, Math.round(settings.autoScrollSpeed)))
            : DEFAULT_SETTINGS.autoScrollSpeed;
        const safeDailyGoal =
          typeof settings.dailyGoalMinutes === 'number' &&
          Number.isFinite(settings.dailyGoalMinutes)
            ? Math.max(0, Math.min(720, Math.round(settings.dailyGoalMinutes)))
            : DEFAULT_SETTINGS.dailyGoalMinutes;
        const safeLocation = settings.fastingLocation ?? DEFAULT_FASTING_LOCATION;
        const resolvedHijri = resolveHijriOffsetSettings(
          safeLocation,
          settings.hijriOffsetDays,
          settings.hijriOffsetMode
        );
        await db.settings.put({
          ...DEFAULT_SETTINGS,
          ...settings,
          theme: safeTheme,
          colorMode: safeColorMode,
          glassMode: safeGlassMode,
          glassOpacity: safeGlassOpacity,
          fontSize: safeFontSize,
          autoScrollSpeed: safeAutoScrollSpeed,
          dailyGoalMinutes: safeDailyGoal,
          bookmarkedDuaIds: sanitizeIdList(settings.bookmarkedDuaIds, 1000),
          bookmarkedTazkiyahIds: sanitizeIdList(settings.bookmarkedTazkiyahIds, 1000),
          bookmarkedAsmaIds: sanitizeIdList(settings.bookmarkedAsmaIds, 120),
          memorizedAsmaIds: sanitizeIdList(settings.memorizedAsmaIds, 120),
          dismissedFeaturedCardIds: sanitizeIdList(settings.dismissedFeaturedCardIds, 500),
          hijriOffsetMode: resolvedHijri.hijriOffsetMode,
          hijriOffsetDays: resolvedHijri.hijriOffsetDays,
          key: 'app',
          offlineDownloaded: cachedCount >= 114,
          userModifiedAt: Date.now(),
        });
      } else {
        await db.settings.put({
          ...DEFAULT_SETTINGS,
          key: 'app',
          offlineDownloaded: cachedCount >= 114,
          userModifiedAt: Date.now(),
        });
      }
    }
  );

  setCustomDuasSnapshot(validCustomDuas);

  return {
    routinesCount: routines.length,
    historyDays: readingHistory.length,
    customDuasCount: validCustomDuas.length,
  };
}


// ============================================================================
// Qaza Namaz (কাজা নামাজ) Persistence Helpers
// ============================================================================

export async function getQazaProfile(): Promise<QazaProfile | undefined> {
  return db.qazaProfile.get('default');
}

export async function saveQazaProfileSetup(params: {
  counts: QazaWaqtCounts;
  includeWitr: boolean;
  includeFajrSunnat?: boolean;
  yearBasis: QazaYearBasis;
  dailyTargetWaqt: number;
  preserveCompletedProgress?: boolean;
}): Promise<QazaProfile> {
  const now = Date.now();
  const includeFajrSunnat = params.includeFajrSunnat === true;
  const safeCounts = sanitizeWaqtCounts(params.counts);
  if (!params.includeWitr) {
    safeCounts.witr = 0;
  }
  if (!includeFajrSunnat) {
    safeCounts.fajrSunnat = 0;
  }
  const safeDailyTarget = Math.max(1, Math.min(60, Math.floor(params.dailyTargetWaqt)));

  return db.transaction('rw', db.qazaProfile, async () => {
    const existing = await db.qazaProfile.get('default');
    const keepProgress = params.preserveCompletedProgress === true && existing?.configured;
    const next: QazaProfile = {
      key: 'default',
      configured: true,
      includeWitr: params.includeWitr,
      includeFajrSunnat,
      yearBasis: params.yearBasis === 354 ? 354 : 365,
      dailyTargetWaqt: safeDailyTarget,
      initialCounts: keepProgress
        ? sanitizeWaqtCounts(existing.initialCounts)
        : { ...safeCounts },
      remainingCounts: { ...safeCounts },
      totalCompleted: keepProgress ? Math.max(0, Math.floor(existing.totalCompleted ?? 0)) : 0,
      totalAddedAfterSetup: keepProgress
        ? Math.max(0, Math.floor(existing.totalAddedAfterSetup ?? 0))
        : 0,
      setupDismissedOnHome: false,
      createdAt: existing?.createdAt && existing.createdAt > 0 ? existing.createdAt : now,
      updatedAt: now,
    };
    const withLog: QazaProfile = { ...next, log: createQazaLog(next, now) };
    await db.qazaProfile.put(withLog);
    return withLog;
  });
}

export async function completeQazaWaqt(
  waqt: QazaWaqtKey,
  count = 1,
  dateKey = getTodayDateKey()
): Promise<{ applied: number; profile: QazaProfile | null }> {
  const safeCount = Math.max(1, Math.min(100, Math.floor(count)));
  return db.transaction('rw', [db.qazaProfile, db.readingHistory], async () => {
    const existing = await db.qazaProfile.get('default');
    if (!existing || !existing.configured) {
      return { applied: 0, profile: null };
    }
    const currentRem = sanitizeWaqtCount(existing.remainingCounts[waqt]);
    const applied = Math.min(currentRem, safeCount);
    if (applied <= 0) {
      return { applied: 0, profile: existing };
    }

    const now = Date.now();
    const updatedProfile: QazaProfile = {
      ...existing,
      remainingCounts: {
        ...existing.remainingCounts,
        [waqt]: currentRem - applied,
      },
      totalCompleted: Math.min(1000000, Math.max(0, Math.floor(existing.totalCompleted ?? 0)) + applied),
      updatedAt: now,
    };
    const tracked = trackQazaChange(existing, updatedProfile, 'complete');
    await db.qazaProfile.put(tracked);

    const existingHistory = await db.readingHistory.get(dateKey);
    const record = normalizeHistoryRecord(dateKey, existingHistory);
    const nextQazaByWaqt: Partial<QazaWaqtCounts> = { ...(record.qazaByWaqt ?? {}) };
    nextQazaByWaqt[waqt] = Math.min(1000, (nextQazaByWaqt[waqt] ?? 0) + applied);
    const nextTotal = Math.min(1000, (record.qazaCompletedCount ?? 0) + applied);
    await db.readingHistory.put({
      ...record,
      qazaCompletedCount: nextTotal,
      qazaByWaqt: nextQazaByWaqt,
    });

    return { applied, profile: tracked };
  });
}

export async function undoQazaWaqtCompletion(
  waqt: QazaWaqtKey,
  count: number,
  dateKey = getTodayDateKey()
): Promise<QazaProfile | null> {
  const safeCount = Math.max(1, Math.min(100, Math.floor(count)));
  return db.transaction('rw', [db.qazaProfile, db.readingHistory], async () => {
    const existing = await db.qazaProfile.get('default');
    if (!existing || !existing.configured) return null;

    const existingHistory = await db.readingHistory.get(dateKey);
    const record = existingHistory ? normalizeHistoryRecord(dateKey, existingHistory) : null;
    const prevWaqtVal = record?.qazaByWaqt?.[waqt] ?? 0;
    const applied = Math.min(
      safeCount,
      prevWaqtVal,
      Math.max(0, Math.floor(existing.totalCompleted ?? 0))
    );
    if (applied <= 0 || !record) return existing;

    const now = Date.now();
    const updatedProfile: QazaProfile = {
      ...existing,
      remainingCounts: {
        ...existing.remainingCounts,
        [waqt]: sanitizeWaqtCount((existing.remainingCounts[waqt] ?? 0) + applied),
      },
      totalCompleted: Math.max(0, Math.floor(existing.totalCompleted ?? 0) - applied),
      updatedAt: now,
    };
    const trackedUndo = trackQazaChange(existing, updatedProfile, 'undo');
    await db.qazaProfile.put(trackedUndo);

    const nextQazaByWaqt: Partial<QazaWaqtCounts> = { ...(record.qazaByWaqt ?? {}) };
    const nextWaqtVal = Math.max(0, prevWaqtVal - applied);
    if (nextWaqtVal > 0) {
      nextQazaByWaqt[waqt] = nextWaqtVal;
    } else {
      delete nextQazaByWaqt[waqt];
    }
    const nextTotal = Math.max(0, (record.qazaCompletedCount ?? 0) - applied);
    const nextRecord: ReadingHistory = { ...record };
    if (nextTotal > 0) {
      nextRecord.qazaCompletedCount = nextTotal;
    } else {
      delete nextRecord.qazaCompletedCount;
    }
    if (Object.keys(nextQazaByWaqt).length > 0) {
      nextRecord.qazaByWaqt = nextQazaByWaqt;
    } else {
      delete nextRecord.qazaByWaqt;
    }
    await db.readingHistory.put(nextRecord);

    return trackedUndo;
  });
}

export async function completeFullDayQaza(
  dateKey = getTodayDateKey()
): Promise<{ appliedDeltas: Partial<QazaWaqtCounts>; appliedTotal: number; profile: QazaProfile | null }> {
  return db.transaction('rw', [db.qazaProfile, db.readingHistory], async () => {
    const existing = await db.qazaProfile.get('default');
    if (!existing || !existing.configured) {
      return { appliedDeltas: {}, appliedTotal: 0, profile: null };
    }

    const activeMeta = getActiveWaqtMeta(
      existing.includeWitr,
      existing.includeFajrSunnat === true
    );
    const appliedDeltas: Partial<QazaWaqtCounts> = {};
    const nextRemaining: QazaWaqtCounts = { ...existing.remainingCounts };
    let appliedTotal = 0;

    for (const meta of activeMeta) {
      const rem = sanitizeWaqtCount(nextRemaining[meta.key]);
      if (rem > 0) {
        nextRemaining[meta.key] = rem - 1;
        appliedDeltas[meta.key] = 1;
        appliedTotal += 1;
      }
    }

    if (appliedTotal === 0) {
      return { appliedDeltas: {}, appliedTotal: 0, profile: existing };
    }

    const now = Date.now();
    const updatedProfile: QazaProfile = {
      ...existing,
      remainingCounts: nextRemaining,
      totalCompleted: Math.min(1000000, Math.max(0, Math.floor(existing.totalCompleted ?? 0)) + appliedTotal),
      updatedAt: now,
    };
    const trackedFullDay = trackQazaChange(existing, updatedProfile, 'complete');
    await db.qazaProfile.put(trackedFullDay);

    const existingHistory = await db.readingHistory.get(dateKey);
    const record = normalizeHistoryRecord(dateKey, existingHistory);
    const nextQazaByWaqt: Partial<QazaWaqtCounts> = { ...(record.qazaByWaqt ?? {}) };
    for (const [k, delta] of Object.entries(appliedDeltas) as Array<[QazaWaqtKey, number]>) {
      nextQazaByWaqt[k] = Math.min(1000, (nextQazaByWaqt[k] ?? 0) + delta);
    }
    await db.readingHistory.put({
      ...record,
      qazaCompletedCount: Math.min(1000, (record.qazaCompletedCount ?? 0) + appliedTotal),
      qazaByWaqt: nextQazaByWaqt,
    });

    return { appliedDeltas, appliedTotal, profile: trackedFullDay };
  });
}

export async function undoFullDayQaza(
  appliedDeltas: Partial<QazaWaqtCounts>,
  dateKey = getTodayDateKey()
): Promise<QazaProfile | null> {
  const entries = (Object.entries(appliedDeltas) as Array<[QazaWaqtKey, number]>).filter(
    ([, v]) => typeof v === 'number' && v > 0
  );
  if (entries.length === 0) return null;

  return db.transaction('rw', [db.qazaProfile, db.readingHistory], async () => {
    const existing = await db.qazaProfile.get('default');
    if (!existing || !existing.configured) return null;

    const existingHistory = await db.readingHistory.get(dateKey);
    const record = existingHistory ? normalizeHistoryRecord(dateKey, existingHistory) : null;
    if (!record) return existing;

    const nextRemaining: QazaWaqtCounts = { ...existing.remainingCounts };
    const nextQazaByWaqt: Partial<QazaWaqtCounts> = { ...(record.qazaByWaqt ?? {}) };
    let remainingUndoBudget = Math.max(0, Math.floor(existing.totalCompleted ?? 0));
    let totalUndo = 0;
    for (const [k, delta] of entries) {
      const prevVal = nextQazaByWaqt[k] ?? 0;
      const applied = Math.min(Math.floor(delta), prevVal, remainingUndoBudget);
      if (applied <= 0) continue;
      nextRemaining[k] = sanitizeWaqtCount((nextRemaining[k] ?? 0) + applied);
      const nextVal = prevVal - applied;
      if (nextVal > 0) {
        nextQazaByWaqt[k] = nextVal;
      } else {
        delete nextQazaByWaqt[k];
      }
      remainingUndoBudget -= applied;
      totalUndo += applied;
    }

    if (totalUndo <= 0) return existing;

    const updatedProfile: QazaProfile = {
      ...existing,
      remainingCounts: nextRemaining,
      totalCompleted: Math.max(0, Math.floor(existing.totalCompleted ?? 0) - totalUndo),
      updatedAt: Date.now(),
    };
    const trackedFullUndo = trackQazaChange(existing, updatedProfile, 'undo');
    await db.qazaProfile.put(trackedFullUndo);

    const nextTotal = Math.max(0, (record.qazaCompletedCount ?? 0) - totalUndo);
    const nextRecord: ReadingHistory = { ...record };
    if (nextTotal > 0) {
      nextRecord.qazaCompletedCount = nextTotal;
    } else {
      delete nextRecord.qazaCompletedCount;
    }
    if (Object.keys(nextQazaByWaqt).length > 0) {
      nextRecord.qazaByWaqt = nextQazaByWaqt;
    } else {
      delete nextRecord.qazaByWaqt;
    }
    await db.readingHistory.put(nextRecord);

    return trackedFullUndo;
  });
}

export async function addMissedQaza(
  deltas: Partial<QazaWaqtCounts>
): Promise<{ addedTotal: number; profile: QazaProfile | null }> {
  return db.transaction('rw', db.qazaProfile, async () => {
    const now = Date.now();
    const existing = (await db.qazaProfile.get('default')) ?? createDefaultQazaProfile(now);
    const nextRemaining: QazaWaqtCounts = { ...existing.remainingCounts };
    let addedTotal = 0;

    for (const key of QAZA_WAQT_KEYS) {
      const delta = sanitizeWaqtCount(deltas[key]);
      if (delta > 0) {
        nextRemaining[key] = sanitizeWaqtCount((nextRemaining[key] ?? 0) + delta);
        addedTotal += delta;
      }
    }

    if (addedTotal === 0) {
      return { addedTotal: 0, profile: existing };
    }

    const updatedProfile: QazaProfile = {
      ...existing,
      configured: true,
      includeWitr: existing.includeWitr || (deltas.witr ?? 0) > 0,
      includeFajrSunnat:
        existing.includeFajrSunnat === true || (deltas.fajrSunnat ?? 0) > 0,
      remainingCounts: nextRemaining,
      initialCounts: existing.configured
        ? existing.initialCounts
        : { ...nextRemaining },
      totalAddedAfterSetup: existing.configured
        ? Math.min(1000000, Math.max(0, Math.floor(existing.totalAddedAfterSetup ?? 0)) + addedTotal)
        : 0,
      setupDismissedOnHome: false,
      createdAt: existing.createdAt > 0 ? existing.createdAt : now,
      updatedAt: now,
    };
    const trackedAdd = existing.configured
      ? trackQazaChange(existing, updatedProfile, 'add')
      : { ...updatedProfile, log: createQazaLog(updatedProfile, now) };
    await db.qazaProfile.put(trackedAdd);
    return { addedTotal, profile: trackedAdd };
  });
}

export async function updateQazaSettings(patch: {
  dailyTargetWaqt?: number;
  includeWitr?: boolean;
  includeFajrSunnat?: boolean;
  setupDismissedOnHome?: boolean;
}): Promise<QazaProfile> {
  return db.transaction('rw', db.qazaProfile, async () => {
    const now = Date.now();
    const existing = (await db.qazaProfile.get('default')) ?? createDefaultQazaProfile(now);
    const next: QazaProfile = {
      ...existing,
      ...(typeof patch.dailyTargetWaqt === 'number'
        ? { dailyTargetWaqt: Math.max(1, Math.min(60, Math.floor(patch.dailyTargetWaqt))) }
        : {}),
      ...(typeof patch.includeWitr === 'boolean' ? { includeWitr: patch.includeWitr } : {}),
      ...(typeof patch.includeFajrSunnat === 'boolean'
        ? { includeFajrSunnat: patch.includeFajrSunnat }
        : {}),
      ...(typeof patch.setupDismissedOnHome === 'boolean'
        ? { setupDismissedOnHome: patch.setupDismissedOnHome }
        : {}),
      createdAt: existing.createdAt > 0 ? existing.createdAt : now,
      updatedAt: now,
    };
    await db.qazaProfile.put(next);
    return next;
  });
}

export async function resetQazaProfile(
  dateKey = getTodayDateKey()
): Promise<QazaProfile> {
  return db.transaction('rw', [db.qazaProfile, db.readingHistory], async () => {
    const now = Date.now();
    const empty: QazaProfile = {
      ...createDefaultQazaProfile(now),
      initialCounts: createEmptyWaqtCounts(),
      remainingCounts: createEmptyWaqtCounts(),
      configured: false,
      setupDismissedOnHome: false,
      updatedAt: now,
    };
    await db.qazaProfile.put(empty);

    // Clear today's Qaza log counters so starting fresh on the same day doesn't show stale today progress.
    const existingHistory = await db.readingHistory.get(dateKey);
    if (existingHistory && ((existingHistory.qazaCompletedCount ?? 0) > 0 || existingHistory.qazaByWaqt)) {
      const nextRecord: ReadingHistory = { ...normalizeHistoryRecord(dateKey, existingHistory) };
      delete nextRecord.qazaCompletedCount;
      delete nextRecord.qazaByWaqt;
      await db.readingHistory.put(nextRecord);
    }

    return empty;
  });
}
