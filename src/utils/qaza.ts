import { toBanglaDigits } from './formatters';
import { MONTH_NAMES_BN } from './stats';

export type QazaWaqtKey =
  | 'fajr'
  | 'fajrSunnat'
  | 'dhuhr'
  | 'asr'
  | 'maghrib'
  | 'isha'
  | 'witr';

export type QazaWaqtCounts = {
  fajr: number;
  fajrSunnat?: number;
  dhuhr: number;
  asr: number;
  maghrib: number;
  isha: number;
  witr: number;
};

export type QazaYearBasis = 365 | 354;

export interface QazaWaqtMeta {
  key: QazaWaqtKey;
  labelBn: string;
  shortLabelBn: string;
  rakat: number;
  isWitr?: boolean;
  isFajrSunnat?: boolean;
}

export const QAZA_WAQT_KEYS: readonly QazaWaqtKey[] = [
  'fajr',
  'fajrSunnat',
  'dhuhr',
  'asr',
  'maghrib',
  'isha',
  'witr',
] as const;

export const QAZA_WAQT_META: readonly QazaWaqtMeta[] = [
  { key: 'fajr', labelBn: 'ফজর', shortLabelBn: 'ফজর', rakat: 2 },
  {
    key: 'fajrSunnat',
    labelBn: 'ফজর (সুন্নত)',
    shortLabelBn: 'ফজর সুন্নত',
    rakat: 2,
    isFajrSunnat: true,
  },
  { key: 'dhuhr', labelBn: 'জোহর', shortLabelBn: 'জোহর', rakat: 4 },
  { key: 'asr', labelBn: 'আসর', shortLabelBn: 'আসর', rakat: 4 },
  { key: 'maghrib', labelBn: 'মাগরিব', shortLabelBn: 'মাগরিব', rakat: 3 },
  { key: 'isha', labelBn: 'এশা', shortLabelBn: 'এশা', rakat: 4 },
  { key: 'witr', labelBn: 'বিতর', shortLabelBn: 'বিতর', rakat: 3, isWitr: true },
] as const;

export const QAZA_WAQT_MAP: Readonly<Record<QazaWaqtKey, QazaWaqtMeta>> = {
  fajr: QAZA_WAQT_META[0],
  fajrSunnat: QAZA_WAQT_META[1],
  dhuhr: QAZA_WAQT_META[2],
  asr: QAZA_WAQT_META[3],
  maghrib: QAZA_WAQT_META[4],
  isha: QAZA_WAQT_META[5],
  witr: QAZA_WAQT_META[6],
};

export interface QazaProfile {
  key: 'default';
  configured: boolean;
  includeWitr: boolean;
  includeFajrSunnat?: boolean;
  yearBasis: QazaYearBasis;
  dailyTargetWaqt: number; // e.g., 6 (1 full day) or custom 1..60
  initialCounts: QazaWaqtCounts;
  remainingCounts: QazaWaqtCounts;
  totalCompleted: number;
  totalAddedAfterSetup: number;
  setupDismissedOnHome?: boolean;
  createdAt: number;
  updatedAt: number;
  /**
   * Per-waqt counters used only so two devices can merge Qaza progress without
   * losing either side's changes. Optional: legacy profiles have none.
   */
  log?: QazaLog;
}

export interface QazaDeviceCounters {
  added: QazaWaqtCounts;
  done: QazaWaqtCounts;
  undone: QazaWaqtCounts;
}

/**
 * Convergent counters for Qaza. All counters only ever grow, so merging two
 * copies from the same epoch never loses either device's offline progress.
 * When `byDevice` is present, each device owns its own monotonic G-Counter and
 * `added`/`done`/`undone` store the sum across devices (for backward compatibility).
 * remaining[w] = base[w] + added[w] - done[w] + undone[w]
 */
export interface QazaLog {
  /** Starts a new counting period (set on setup). Different epochs never merge by counter. */
  epoch: number;
  base: QazaWaqtCounts;
  baseCompleted: number;
  baseAdded: number;
  added: QazaWaqtCounts;
  done: QazaWaqtCounts;
  undone: QazaWaqtCounts;
  /** Optional per-device G-Counter breakdown so concurrent offline edits on the same waqt sum. */
  byDevice?: Record<string, QazaDeviceCounters>;
}

export interface SmartQazaCalculationInput {
  mode: 'quick' | 'smart';
  // Quick mode fields
  years?: number;
  months?: number;
  days?: number;
  // Smart mode fields
  pubertyAge?: number;
  startRegularAge?: number;
  // Shared options
  yearBasis: QazaYearBasis;
  missedPercent: number; // 1..100
  menstruationDaysPerMonth?: number; // 0..15 (optional sisters' exemption)
  includeWitr: boolean;
  includeFajrSunnat?: boolean;
}

export interface SmartQazaCalculationResult {
  rawDays: number;
  exemptDays: number;
  effectiveDays: number;
  counts: QazaWaqtCounts;
  totalWaqt: number;
  totalRakat: number;
}

export interface QazaSummary {
  activeWaqts: readonly QazaWaqtMeta[];
  totalRemainingWaqt: number;
  totalRemainingRakat: number;
  totalInitialWaqt: number;
  totalPlannedWaqt: number;
  totalCompletedWaqt: number;
  progressPercent: number; // 0..100 (integer)
  progressBarPercent: number; // 0..100 (exact, with visible sliver when > 0 completed)
  progressLabelBn: string; // e.g. "০%", "< ০.১%", "০.৩%", "৫০%", "১০০%"
  todayCompleted: number;
  dailyTargetWaqt: number;
  todayGoalPercent: number; // 0..100
  estimatedDaysRemaining: number;
  estimatedCompletionDate: Date | null;
  estimatedCompletionLabelBn: string | null;
  estimatedDurationLabelBn: string | null;
}

export const MAX_QAZA_WAQT_COUNT = 50000;

export function createEmptyWaqtCounts(): QazaWaqtCounts {
  return {
    fajr: 0,
    fajrSunnat: 0,
    dhuhr: 0,
    asr: 0,
    maghrib: 0,
    isha: 0,
    witr: 0,
  };
}

export function sanitizeWaqtCount(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(MAX_QAZA_WAQT_COUNT, Math.floor(value)));
}

export function sanitizeWaqtCounts(
  raw?: Partial<Record<QazaWaqtKey, unknown>> | null
): QazaWaqtCounts {
  return {
    fajr: sanitizeWaqtCount(raw?.fajr),
    fajrSunnat: sanitizeWaqtCount(raw?.fajrSunnat),
    dhuhr: sanitizeWaqtCount(raw?.dhuhr),
    asr: sanitizeWaqtCount(raw?.asr),
    maghrib: sanitizeWaqtCount(raw?.maghrib),
    isha: sanitizeWaqtCount(raw?.isha),
    witr: sanitizeWaqtCount(raw?.witr),
  };
}

export function getActiveWaqtMeta(
  includeWitr: boolean,
  includeFajrSunnat = false
): readonly QazaWaqtMeta[] {
  return QAZA_WAQT_META.filter(
    (w) => (includeWitr || !w.isWitr) && (includeFajrSunnat || !w.isFajrSunnat)
  );
}

export function sumWaqtCounts(
  counts: QazaWaqtCounts,
  includeWitr = true,
  includeFajrSunnat = false
): number {
  let total = 0;
  for (const meta of getActiveWaqtMeta(includeWitr, includeFajrSunnat)) {
    total += sanitizeWaqtCount(counts[meta.key]);
  }
  return total;
}

export function sumWaqtRakats(
  counts: QazaWaqtCounts,
  includeWitr = true,
  includeFajrSunnat = false
): number {
  let total = 0;
  for (const meta of getActiveWaqtMeta(includeWitr, includeFajrSunnat)) {
    total += sanitizeWaqtCount(counts[meta.key]) * meta.rakat;
  }
  return total;
}

/**
 * Calculates total Qaza days and per-waqt counts from either:
 * - Quick mode (years + months + days)
 * - Smart mode (pubertyAge -> startRegularAge)
 * Applies yearBasis (365 solar or 354 hijri), optional sisters' menstruation
 * exemption (days per month), and missed percentage (1..100%).
 */
export function calculateSmartQazaDays(
  input: SmartQazaCalculationInput
): SmartQazaCalculationResult {
  const yearBasis: QazaYearBasis = input.yearBasis === 354 ? 354 : 365;
  const daysPerMonth = yearBasis / 12;

  let rawDays = 0;
  if (input.mode === 'smart') {
    const puberty = Math.max(7, Math.min(25, Number(input.pubertyAge ?? 12)));
    const start = Math.max(puberty, Math.min(100, Number(input.startRegularAge ?? puberty)));
    rawDays = Math.round((start - puberty) * yearBasis);
  } else {
    const years = Math.max(0, Math.min(100, Number(input.years ?? 0)));
    const months = Math.max(0, Math.min(1200, Number(input.months ?? 0)));
    const days = Math.max(0, Math.min(36500, Number(input.days ?? 0)));
    rawDays = Math.round(years * yearBasis + months * daysPerMonth + days);
  }

  rawDays = Math.max(0, Math.min(MAX_QAZA_WAQT_COUNT, rawDays));

  const menstruationDaysPerMonth = Math.max(
    0,
    Math.min(15, Number(input.menstruationDaysPerMonth ?? 0))
  );
  const exemptDays =
    menstruationDaysPerMonth > 0
      ? Math.min(rawDays, Math.round((rawDays / daysPerMonth) * menstruationDaysPerMonth))
      : 0;

  const afterExemption = Math.max(0, rawDays - exemptDays);
  const missedPercent = Math.max(0, Math.min(100, Number(input.missedPercent ?? 100)));
  const effectiveDays = Math.min(
    MAX_QAZA_WAQT_COUNT,
    Math.round((afterExemption * missedPercent) / 100)
  );

  const includeFajrSunnat = input.includeFajrSunnat === true;
  const counts: QazaWaqtCounts = {
    fajr: effectiveDays,
    fajrSunnat: includeFajrSunnat ? effectiveDays : 0,
    dhuhr: effectiveDays,
    asr: effectiveDays,
    maghrib: effectiveDays,
    isha: effectiveDays,
    witr: input.includeWitr ? effectiveDays : 0,
  };

  return {
    rawDays,
    exemptDays,
    effectiveDays,
    counts,
    totalWaqt: sumWaqtCounts(counts, input.includeWitr, includeFajrSunnat),
    totalRakat: sumWaqtRakats(counts, input.includeWitr, includeFajrSunnat),
  };
}

const MONTH_DAY_LENGTHS_365 = [30, 31, 30, 31, 30, 31, 30, 31, 30, 31, 30, 30] as const;

export function formatDurationBn(days: number): string {
  const safeDays = Math.max(0, Math.ceil(days));
  if (safeDays === 0) return 'সম্পন্ন';
  const years = Math.floor(safeDays / 365);
  let remDays = safeDays % 365;
  let months = 0;

  for (const monthLen of MONTH_DAY_LENGTHS_365) {
    if (remDays >= monthLen && months < 11) {
      remDays -= monthLen;
      months += 1;
    } else {
      break;
    }
  }

  const parts: string[] = [];
  if (years > 0) parts.push(`${toBanglaDigits(years)} বছর`);
  if (months > 0) parts.push(`${toBanglaDigits(months)} মাস`);
  if (remDays > 0) parts.push(`${toBanglaDigits(remDays)} দিন`);
  if (parts.length === 0) return `${toBanglaDigits(safeDays)} দিন`;
  return parts.join(' ');
}

export function formatMonthYearBn(date: Date): string {
  const monthName = MONTH_NAMES_BN[date.getMonth()] ?? '';
  return `${monthName} ${toBanglaDigits(date.getFullYear())}`;
}

export function computeQazaSummary(
  profile: QazaProfile,
  todayCompleted = 0,
  referenceDate = new Date()
): QazaSummary {
  const includeFajrSunnat = profile.includeFajrSunnat === true;
  const activeWaqts = getActiveWaqtMeta(profile.includeWitr, includeFajrSunnat);
  const totalRemainingWaqt = sumWaqtCounts(
    profile.remainingCounts,
    profile.includeWitr,
    includeFajrSunnat
  );
  const totalRemainingRakat = sumWaqtRakats(
    profile.remainingCounts,
    profile.includeWitr,
    includeFajrSunnat
  );
  const totalInitialWaqt = sumWaqtCounts(
    profile.initialCounts,
    profile.includeWitr,
    includeFajrSunnat
  );
  const totalCompletedWaqt = Math.max(0, Math.floor(profile.totalCompleted ?? 0));
  const totalPlannedWaqt = Math.max(
    totalInitialWaqt + Math.max(0, Math.floor(profile.totalAddedAfterSetup ?? 0)),
    totalRemainingWaqt + totalCompletedWaqt
  );

  const exactProgressPercent =
    totalPlannedWaqt > 0
      ? Math.min(100, Math.max(0, (totalCompletedWaqt / totalPlannedWaqt) * 100))
      : totalRemainingWaqt === 0
        ? 100
        : 0;

  const progressPercent = Math.round(exactProgressPercent);

  const progressBarPercent =
    totalRemainingWaqt === 0
      ? 100
      : totalCompletedWaqt > 0
        ? Math.max(1.5, Math.min(99.5, exactProgressPercent))
        : 0;

  const progressLabelBn = (() => {
    if (totalRemainingWaqt === 0) return '১০০%';
    if (totalCompletedWaqt <= 0 || exactProgressPercent <= 0) return '০%';
    if (exactProgressPercent < 0.1) return '< ০.১%';
    if (exactProgressPercent < 10) {
      const tenths = Math.round(exactProgressPercent * 10);
      if (tenths >= 100) return `${toBanglaDigits(10)}%`;
      return `${toBanglaDigits(Math.floor(tenths / 10))}.${toBanglaDigits(tenths % 10)}%`;
    }
    return `${toBanglaDigits(Math.round(exactProgressPercent))}%`;
  })();

  const dailyTargetWaqt = Math.max(
    1,
    Math.min(60, Math.floor(profile.dailyTargetWaqt || (profile.includeWitr ? 6 : 5)))
  );
  const safeTodayCompleted = Math.max(0, Math.floor(todayCompleted));
  const todayGoalPercent = Math.min(
    100,
    Math.round((safeTodayCompleted / dailyTargetWaqt) * 100)
  );

  if (totalRemainingWaqt === 0) {
    return {
      activeWaqts,
      totalRemainingWaqt: 0,
      totalRemainingRakat: 0,
      totalInitialWaqt,
      totalPlannedWaqt,
      totalCompletedWaqt,
      progressPercent: 100,
      progressBarPercent: 100,
      progressLabelBn: '১০০%',
      todayCompleted: safeTodayCompleted,
      dailyTargetWaqt,
      todayGoalPercent,
      estimatedDaysRemaining: 0,
      estimatedCompletionDate: null,
      estimatedCompletionLabelBn: null,
      estimatedDurationLabelBn: null,
    };
  }

  const estimatedDaysRemaining = Math.ceil(totalRemainingWaqt / dailyTargetWaqt);
  const estimatedCompletionDate = new Date(
    referenceDate.getTime() + estimatedDaysRemaining * 24 * 60 * 60 * 1000
  );

  return {
    activeWaqts,
    totalRemainingWaqt,
    totalRemainingRakat,
    totalInitialWaqt,
    totalPlannedWaqt,
    totalCompletedWaqt,
    progressPercent,
    progressBarPercent,
    progressLabelBn,
    todayCompleted: safeTodayCompleted,
    dailyTargetWaqt,
    todayGoalPercent,
    estimatedDaysRemaining,
    estimatedCompletionDate,
    estimatedCompletionLabelBn: formatMonthYearBn(estimatedCompletionDate),
    estimatedDurationLabelBn: formatDurationBn(estimatedDaysRemaining),
  };
}

export function createDefaultQazaProfile(now = Date.now()): QazaProfile {
  return {
    key: 'default',
    configured: false,
    includeWitr: true,
    includeFajrSunnat: false,
    yearBasis: 365,
    dailyTargetWaqt: 6,
    initialCounts: createEmptyWaqtCounts(),
    remainingCounts: createEmptyWaqtCounts(),
    totalCompleted: 0,
    totalAddedAfterSetup: 0,
    setupDismissedOnHome: false,
    createdAt: now,
    updatedAt: now,
  };
}

const MAX_QAZA_LOG_COUNTER = 1_000_000;
export const MAX_QAZA_LOG_DEVICES = 32;
const LEGACY_QAZA_DEVICE_ID = 'legacy';
const QAZA_DEVICE_ID_STORAGE_KEY = 'sukoon-qaza-device-id';
const QAZA_DEVICE_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;
let fallbackQazaDeviceId: string | null = null;

export function getLocalQazaDeviceId(): string {
  try {
    if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
      const existing = window.localStorage.getItem(QAZA_DEVICE_ID_STORAGE_KEY);
      if (existing && QAZA_DEVICE_ID_RE.test(existing) && existing !== LEGACY_QAZA_DEVICE_ID) {
        return existing;
      }
      const generated =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? `d_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`
          : `d_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      window.localStorage.setItem(QAZA_DEVICE_ID_STORAGE_KEY, generated);
      return generated;
    }
  } catch {
    // Ignore storage access errors (private browsing / SSR)
  }
  if (!fallbackQazaDeviceId) {
    fallbackQazaDeviceId = `d_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }
  return fallbackQazaDeviceId;
}

function sanitizeLogCounter(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(MAX_QAZA_LOG_COUNTER, Math.floor(value)));
}

function sanitizeLogCounters(
  raw?: Partial<Record<QazaWaqtKey, unknown>> | null
): QazaWaqtCounts {
  const out = createEmptyWaqtCounts();
  for (const key of QAZA_WAQT_KEYS) {
    out[key] = sanitizeLogCounter(raw?.[key]);
  }
  return out;
}

function createEmptyDeviceCounters(): QazaDeviceCounters {
  return {
    added: createEmptyWaqtCounts(),
    done: createEmptyWaqtCounts(),
    undone: createEmptyWaqtCounts(),
  };
}

function hasAnyNonZeroCounters(c: QazaDeviceCounters): boolean {
  for (const key of QAZA_WAQT_KEYS) {
    if ((c.added[key] ?? 0) > 0 || (c.done[key] ?? 0) > 0 || (c.undone[key] ?? 0) > 0) {
      return true;
    }
  }
  return false;
}

function sumDeviceCounters(byDevice: Record<string, QazaDeviceCounters>): QazaDeviceCounters {
  const total = createEmptyDeviceCounters();
  for (const entry of Object.values(byDevice)) {
    for (const key of QAZA_WAQT_KEYS) {
      total.added[key] = Math.min(MAX_QAZA_LOG_COUNTER, (total.added[key] ?? 0) + (entry.added[key] ?? 0));
      total.done[key] = Math.min(MAX_QAZA_LOG_COUNTER, (total.done[key] ?? 0) + (entry.done[key] ?? 0));
      total.undone[key] = Math.min(MAX_QAZA_LOG_COUNTER, (total.undone[key] ?? 0) + (entry.undone[key] ?? 0));
    }
  }
  return total;
}

function sanitizeByDevice(raw: unknown): Record<string, QazaDeviceCounters> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, QazaDeviceCounters> = {};
  for (const [deviceId, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!QAZA_DEVICE_ID_RE.test(deviceId)) continue;
    if (!val || typeof val !== 'object') continue;
    const v = val as Partial<Record<keyof QazaDeviceCounters, unknown>>;
    const clean: QazaDeviceCounters = {
      added: sanitizeLogCounters(v.added as Partial<Record<QazaWaqtKey, unknown>>),
      done: sanitizeLogCounters(v.done as Partial<Record<QazaWaqtKey, unknown>>),
      undone: sanitizeLogCounters(v.undone as Partial<Record<QazaWaqtKey, unknown>>),
    };
    if (!hasAnyNonZeroCounters(clean)) continue;
    const keysCount = Object.keys(out).length;
    const canAddDirectly =
      deviceId === LEGACY_QAZA_DEVICE_ID
        ? !out[LEGACY_QAZA_DEVICE_ID] && keysCount < MAX_QAZA_LOG_DEVICES
        : keysCount < (out[LEGACY_QAZA_DEVICE_ID] ? MAX_QAZA_LOG_DEVICES : MAX_QAZA_LOG_DEVICES - 1);
    if (canAddDirectly) {
      out[deviceId] = clean;
    } else {
      // Fold overflow device entries into `legacy` so `out` stays strictly <= MAX_QAZA_LOG_DEVICES.
      const legacy = out[LEGACY_QAZA_DEVICE_ID] ?? createEmptyDeviceCounters();
      for (const key of QAZA_WAQT_KEYS) {
        legacy.added[key] = Math.min(MAX_QAZA_LOG_COUNTER, (legacy.added[key] ?? 0) + (clean.added[key] ?? 0));
        legacy.done[key] = Math.min(MAX_QAZA_LOG_COUNTER, (legacy.done[key] ?? 0) + (clean.done[key] ?? 0));
        legacy.undone[key] = Math.min(MAX_QAZA_LOG_COUNTER, (legacy.undone[key] ?? 0) + (clean.undone[key] ?? 0));
      }
      out[LEGACY_QAZA_DEVICE_ID] = legacy;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function extractByDevice(log: QazaLog): Record<string, QazaDeviceCounters> {
  if (log.byDevice && Object.keys(log.byDevice).length > 0) {
    const clone: Record<string, QazaDeviceCounters> = {};
    for (const [id, entry] of Object.entries(log.byDevice)) {
      clone[id] = {
        added: { ...entry.added },
        done: { ...entry.done },
        undone: { ...entry.undone },
      };
    }
    return clone;
  }
  const legacy: QazaDeviceCounters = {
    added: { ...log.added },
    done: { ...log.done },
    undone: { ...log.undone },
  };
  return hasAnyNonZeroCounters(legacy) ? { [LEGACY_QAZA_DEVICE_ID]: legacy } : {};
}

export function sanitizeQazaLog(raw: unknown): QazaLog | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Partial<Record<keyof QazaLog, unknown>>;
  if (typeof r.epoch !== 'number' || !Number.isFinite(r.epoch) || r.epoch < 1) {
    return undefined;
  }
  const byDevice = sanitizeByDevice(r.byDevice);
  if (byDevice) {
    const totals = sumDeviceCounters(byDevice);
    return {
      epoch: Math.floor(r.epoch),
      base: sanitizeLogCounters(r.base as Partial<Record<QazaWaqtKey, unknown>>),
      baseCompleted: sanitizeLogCounter(r.baseCompleted),
      baseAdded: sanitizeLogCounter(r.baseAdded),
      added: totals.added,
      done: totals.done,
      undone: totals.undone,
      byDevice,
    };
  }
  return {
    epoch: Math.floor(r.epoch),
    base: sanitizeLogCounters(r.base as Partial<Record<QazaWaqtKey, unknown>>),
    baseCompleted: sanitizeLogCounter(r.baseCompleted),
    baseAdded: sanitizeLogCounter(r.baseAdded),
    added: sanitizeLogCounters(r.added as Partial<Record<QazaWaqtKey, unknown>>),
    done: sanitizeLogCounters(r.done as Partial<Record<QazaWaqtKey, unknown>>),
    undone: sanitizeLogCounters(r.undone as Partial<Record<QazaWaqtKey, unknown>>),
  };
}

/** Starts a fresh log whose base is the profile's current numbers. */
export function createQazaLog(profile: QazaProfile, epoch: number): QazaLog {
  return {
    epoch: Math.max(1, Math.floor(epoch)),
    base: sanitizeWaqtCounts(profile.remainingCounts),
    baseCompleted: sanitizeLogCounter(profile.totalCompleted),
    baseAdded: sanitizeLogCounter(profile.totalAddedAfterSetup),
    added: createEmptyWaqtCounts(),
    done: createEmptyWaqtCounts(),
    undone: createEmptyWaqtCounts(),
  };
}

/** Recomputes remaining and totals from a log. */
export function applyQazaLog(profile: QazaProfile, log: QazaLog): QazaProfile {
  const remaining = createEmptyWaqtCounts();
  let done = 0;
  let undone = 0;
  let added = 0;
  for (const key of QAZA_WAQT_KEYS) {
    const base = log.base[key] ?? 0;
    remaining[key] = sanitizeWaqtCount(
      base + (log.added[key] ?? 0) - (log.done[key] ?? 0) + (log.undone[key] ?? 0)
    );
    done += log.done[key] ?? 0;
    undone += log.undone[key] ?? 0;
    added += log.added[key] ?? 0;
  }
  return {
    ...profile,
    log,
    remainingCounts: remaining,
    totalCompleted: Math.min(1_000_000, Math.max(0, log.baseCompleted + done - undone)),
    totalAddedAfterSetup: Math.min(1_000_000, log.baseAdded + added),
  };
}

/**
 * Records how `next.remainingCounts` differs from `prev.remainingCounts` in the
 * log, under the given kind of change. Starts a log on first use for legacy profiles.
 */
export function trackQazaChange(
  prev: QazaProfile,
  next: QazaProfile,
  kind: 'complete' | 'undo' | 'add',
  deviceId = getLocalQazaDeviceId()
): QazaProfile {
  const safeDeviceId =
    QAZA_DEVICE_ID_RE.test(deviceId) && deviceId !== LEGACY_QAZA_DEVICE_ID
      ? deviceId
      : getLocalQazaDeviceId();
  const baseLog = prev.log ?? createQazaLog(prev, Date.now());
  const byDevice = extractByDevice(baseLog);
  const devEntry = byDevice[safeDeviceId] ?? createEmptyDeviceCounters();
  const devBucket =
    kind === 'complete' ? devEntry.done : kind === 'undo' ? devEntry.undone : devEntry.added;

  let changed = false;
  for (const key of QAZA_WAQT_KEYS) {
    const before = sanitizeWaqtCount(prev.remainingCounts[key]);
    const after = sanitizeWaqtCount(next.remainingCounts[key]);
    const diff = kind === 'complete' ? before - after : after - before;
    if (diff > 0) {
      devBucket[key] = Math.min(MAX_QAZA_LOG_COUNTER, (devBucket[key] ?? 0) + diff);
      changed = true;
    }
  }
  if (changed) {
    byDevice[safeDeviceId] = devEntry;
  }
  const boundedByDevice = sanitizeByDevice(byDevice);
  const totals = boundedByDevice ? sumDeviceCounters(boundedByDevice) : createEmptyDeviceCounters();
  const log: QazaLog = {
    epoch: baseLog.epoch,
    base: baseLog.base,
    baseCompleted: baseLog.baseCompleted,
    baseAdded: baseLog.baseAdded,
    added: totals.added,
    done: totals.done,
    undone: totals.undone,
    ...(boundedByDevice ? { byDevice: boundedByDevice } : {}),
  };
  return { ...next, log };
}

/**
 * Merges two logs of the same epoch using a per-device G-Counter:
 * - For each device ID, take per-waqt `max` of `added`, `done`, `undone`.
 * - Sum across all devices so concurrent offline completions on the SAME waqt
 *   across different devices are both preserved without double-counting.
 * Returns null when the logs cannot be merged (missing or different epoch).
 */
export function mergeQazaLogs(a?: QazaLog, b?: QazaLog): QazaLog | null {
  if (!a || !b || a.epoch !== b.epoch) return null;
  const maxCounts = (x?: QazaWaqtCounts, y?: QazaWaqtCounts): QazaWaqtCounts => {
    const out = createEmptyWaqtCounts();
    for (const key of QAZA_WAQT_KEYS) out[key] = Math.max(x?.[key] ?? 0, y?.[key] ?? 0);
    return out;
  };

  const devA = extractByDevice(a);
  const devB = extractByDevice(b);
  const allDeviceIds = new Set([...Object.keys(devA), ...Object.keys(devB)]);
  const mergedByDeviceRaw: Record<string, QazaDeviceCounters> = {};

  for (const id of allDeviceIds) {
    const entryA = devA[id];
    const entryB = devB[id];
    const merged: QazaDeviceCounters = {
      added: maxCounts(entryA?.added, entryB?.added),
      done: maxCounts(entryA?.done, entryB?.done),
      undone: maxCounts(entryA?.undone, entryB?.undone),
    };
    if (hasAnyNonZeroCounters(merged)) {
      mergedByDeviceRaw[id] = merged;
    }
  }

  const mergedByDevice = sanitizeByDevice(mergedByDeviceRaw);
  const totals = mergedByDevice ? sumDeviceCounters(mergedByDevice) : createEmptyDeviceCounters();

  return {
    epoch: a.epoch,
    // base and base totals are fixed when an epoch starts; take a side deterministically.
    base: a.base,
    baseCompleted: Math.max(a.baseCompleted, b.baseCompleted),
    baseAdded: Math.max(a.baseAdded, b.baseAdded),
    added: totals.added,
    done: totals.done,
    undone: totals.undone,
    ...(mergedByDevice ? { byDevice: mergedByDevice } : {}),
  };
}
