import {
  CalculationMethod,
  Coordinates,
  HighLatitudeRule,
  Madhab,
  PolarCircleResolution,
  PrayerTimes,
} from 'adhan';
import {
  DEFAULT_FASTING_LOCATION,
  formatPrayerTimeBn,
  getCurrentNow,
  resolveIslamicCalendarDate,
  toZonedCalendarDate,
  type AsrMadhabPreference,
  type FastingCalculationMethod,
  type FastingLocation,
} from './fasting';
import { toBanglaDigits } from './formatters';
import { addDays, formatDateKey } from './stats';

export type WaqtId = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';

export interface DailyWaqtTimes {
  fajr: Date;
  sunrise: Date;
  dhuhr: Date;
  asr: Date;
  maghrib: Date;
  isha: Date;
}

export interface WaqtSurahSuggestion {
  waqt: WaqtId;
  surahId: number;
  waqtNameBn: string;
  contextLabelBn: string;
  hintBn: string;
}

export const JUMMAH_SURAH_ID = 18; // সূরা আল-কাহফ

export const WAQT_SURAH_SUGGESTIONS: Record<WaqtId, WaqtSurahSuggestion> = {
  fajr: {
    waqt: 'fajr',
    surahId: 36,
    waqtNameBn: 'ফজর',
    contextLabelBn: 'ফজরের পর',
    hintBn: 'দিনের শুরুতে বরকত ও প্রশান্তির আমল',
  },
  dhuhr: {
    waqt: 'dhuhr',
    surahId: 48,
    waqtNameBn: 'যোহর',
    contextLabelBn: 'যোহরের পর',
    hintBn: 'যোহরের পরের বিশেষ তিলাওয়াত',
  },
  asr: {
    waqt: 'asr',
    surahId: 78,
    waqtNameBn: 'আসর',
    contextLabelBn: 'আসরের পর',
    hintBn: 'আসরের পরের নিয়মিত সূরা তিলাওয়াত',
  },
  maghrib: {
    waqt: 'maghrib',
    surahId: 56,
    waqtNameBn: 'মাগরিব',
    contextLabelBn: 'মাগরিবের পর',
    hintBn: 'মাগরিবের পর রিযিকে বরকতের আমল',
  },
  isha: {
    waqt: 'isha',
    surahId: 67,
    waqtNameBn: 'এশা',
    contextLabelBn: 'এশার পর / রাতে',
    hintBn: 'ঘুমানোর আগে রাতের সুরক্ষার আমল',
  },
};

export interface WaqtWindow {
  start: Date;
  end: Date;
  startFormatted: string;
  endFormatted: string;
}

export type ForbiddenPrayerWindowId = 'sunrise' | 'zawal' | 'sunset';

export interface ForbiddenPrayerWindow {
  id: ForbiddenPrayerWindowId;
  titleBn: string;
  start: Date;
  end: Date;
  startFormatted: string;
  endFormatted: string;
}

export interface ActiveForbiddenPrayerInfo {
  window: ForbiddenPrayerWindow;
  remainingMs: number;
  remainingFormattedBn: string;
  progressPercent: number;
}

/** Bangladesh standard forbidden (makruh) prayer window durations in minutes */
export const FORBIDDEN_SUNRISE_MINUTES = 15;
export const FORBIDDEN_ZAWAL_MINUTES = 6;
export const FORBIDDEN_SUNSET_MINUTES = 15;

/** Contextual Nafl (Ishraq/Chasht) boundary offsets in minutes */
export const ISHRAQ_START_AFTER_SUNRISE_MINUTES = 15;
export const DUHA_END_BEFORE_DHUHR_MINUTES = 10;

/** Lead time (minutes) before a forbidden window to show a gentle pre-warning */
export const APPROACHING_FORBIDDEN_LEAD_MINUTES = 15;

export interface IslamicDayContext {
  now: Date;
  gregorianDate: Date;
  islamicDate: Date;
  islamicDayKey: string;
  islamicWeekday: number; // 0 = Sun ... 5 = Fri ... 6 = Sat
  isAfterMaghrib: boolean;
  isJummah: boolean; // Thu Maghrib -> Fri Maghrib
  nextResetAt: Date;
  todayWaqts: DailyWaqtTimes;
  currentWaqt: WaqtId;
  waqtSuggestion: WaqtSurahSuggestion;
  waqtWindow: WaqtWindow;
  nextTransitionAt: Date;
}

/** Resolves the Asr juristic method used for a calculation method and preference. */
export function resolveAsrMadhab(
  method: FastingCalculationMethod,
  asrMadhab: AsrMadhabPreference = 'auto'
): 'hanafi' | 'shafi' {
  if (asrMadhab === 'hanafi' || asrMadhab === 'shafi') return asrMadhab;
  // Bangladesh & South Asia follow Hanafi Asr by default for Karachi method
  return method === 'karachi' ? 'hanafi' : 'shafi';
}

function buildAdhanParams(
  method: FastingCalculationMethod,
  coordinates: Coordinates,
  asrMadhab: AsrMadhabPreference = 'auto'
) {
  let params;
  switch (method) {
    case 'mwl':
      params = CalculationMethod.MuslimWorldLeague();
      break;
    case 'umm_al_qura':
      params = CalculationMethod.UmmAlQura();
      break;
    case 'isna':
      params = CalculationMethod.NorthAmerica();
      break;
    case 'egyptian':
      params = CalculationMethod.Egyptian();
      break;
    case 'karachi':
    default:
      params = CalculationMethod.Karachi();
      break;
  }
  params.madhab =
    resolveAsrMadhab(method, asrMadhab) === 'hanafi'
      ? Madhab.Hanafi
      : Madhab.Shafi;
  params.highLatitudeRule = HighLatitudeRule.recommended(coordinates);
  params.polarCircleResolution = PolarCircleResolution.AqrabYaum;
  return params;
}

export function computeDailyWaqtTimes(
  calendarDate: Date,
  location: FastingLocation = DEFAULT_FASTING_LOCATION,
  method: FastingCalculationMethod = 'karachi',
  asrMadhab: AsrMadhabPreference = 'auto'
): DailyWaqtTimes {
  const coordinates = new Coordinates(location.latitude, location.longitude);
  const params = buildAdhanParams(method, coordinates, asrMadhab);
  const pt = new PrayerTimes(coordinates, calendarDate, params);

  return {
    fajr: pt.fajr,
    sunrise: pt.sunrise,
    dhuhr: pt.dhuhr,
    asr: pt.asr,
    maghrib: pt.maghrib,
    isha: pt.isha,
  };
}

export function getIslamicDayKeyForInstant(
  instant: Date,
  location: FastingLocation = DEFAULT_FASTING_LOCATION,
  method: FastingCalculationMethod = 'karachi'
): string {
  const { islamicDate } = resolveIslamicCalendarDate(
    instant,
    location,
    method,
    location.timeZone
  );
  return formatDateKey(islamicDate);
}

/** Islamic (Maghrib-to-Maghrib) weekday for an instant: 0 = Sun ... 5 = Fri ... 6 = Sat. */
export function getIslamicWeekdayForInstant(
  instant: Date,
  location: FastingLocation = DEFAULT_FASTING_LOCATION,
  method: FastingCalculationMethod = 'karachi'
): number {
  const { islamicDate } = resolveIslamicCalendarDate(
    instant,
    location,
    method,
    location.timeZone
  );
  return islamicDate.getDay();
}

export function resolveIslamicDayContext(
  now: Date = getCurrentNow(),
  location: FastingLocation = DEFAULT_FASTING_LOCATION,
  method: FastingCalculationMethod = 'karachi',
  timeFormat: '12h' | '24h' = '12h',
  asrMadhab: AsrMadhabPreference = 'auto'
): IslamicDayContext {
  const effectiveTimeZone = location.timeZone;
  const { gregorianDate, islamicDate, isAfterMaghrib } =
    resolveIslamicCalendarDate(now, location, method, effectiveTimeZone);

  const safeGregorian = Number.isFinite(gregorianDate.getTime())
    ? gregorianDate
    : toZonedCalendarDate(new Date(), effectiveTimeZone);

  const todayWaqts = computeDailyWaqtTimes(
    safeGregorian,
    location,
    method,
    asrMadhab
  );
  const yesterdayWaqts = computeDailyWaqtTimes(
    addDays(safeGregorian, -1),
    location,
    method,
    asrMadhab
  );
  const tomorrowWaqts = computeDailyWaqtTimes(
    addDays(safeGregorian, 1),
    location,
    method,
    asrMadhab
  );

  const nowMs = now.getTime();
  let currentWaqt: WaqtId;
  let windowStart: Date;
  let windowEnd: Date;

  if (nowMs < todayWaqts.fajr.getTime()) {
    currentWaqt = 'isha';
    windowStart = yesterdayWaqts.isha;
    windowEnd = todayWaqts.fajr;
  } else if (nowMs < todayWaqts.dhuhr.getTime()) {
    currentWaqt = 'fajr';
    windowStart = todayWaqts.fajr;
    windowEnd = todayWaqts.dhuhr;
  } else if (nowMs < todayWaqts.asr.getTime()) {
    currentWaqt = 'dhuhr';
    windowStart = todayWaqts.dhuhr;
    windowEnd = todayWaqts.asr;
  } else if (nowMs < todayWaqts.maghrib.getTime()) {
    currentWaqt = 'asr';
    windowStart = todayWaqts.asr;
    windowEnd = todayWaqts.maghrib;
  } else if (nowMs < todayWaqts.isha.getTime()) {
    currentWaqt = 'maghrib';
    windowStart = todayWaqts.maghrib;
    windowEnd = todayWaqts.isha;
  } else {
    currentWaqt = 'isha';
    windowStart = todayWaqts.isha;
    windowEnd = tomorrowWaqts.fajr;
  }

  const nextResetAt = isAfterMaghrib
    ? tomorrowWaqts.maghrib
    : todayWaqts.maghrib;

  const islamicWeekday = islamicDate.getDay();
  const isJummah = islamicWeekday === 5;
  const islamicDayKey = formatDateKey(islamicDate);

  const forbiddenWindows = getDailyForbiddenPrayerWindows(
    todayWaqts,
    timeFormat,
    effectiveTimeZone
  );
  const candidateTransitions: Date[] = [windowEnd, nextResetAt];
  for (const fw of forbiddenWindows) {
    if (fw.start.getTime() > nowMs) candidateTransitions.push(fw.start);
    if (fw.end.getTime() > nowMs) candidateTransitions.push(fw.end);
  }
  const nextTransitionAt = candidateTransitions.reduce((earliest, candidate) =>
    candidate.getTime() < earliest.getTime() ? candidate : earliest
  );

  return {
    now,
    gregorianDate: safeGregorian,
    islamicDate,
    islamicDayKey,
    islamicWeekday,
    isAfterMaghrib,
    isJummah,
    nextResetAt,
    todayWaqts,
    currentWaqt,
    waqtSuggestion: WAQT_SURAH_SUGGESTIONS[currentWaqt],
    waqtWindow: {
      start: windowStart,
      end: windowEnd,
      startFormatted: formatPrayerTimeBn(windowStart, timeFormat, effectiveTimeZone),
      endFormatted: formatPrayerTimeBn(windowEnd, timeFormat, effectiveTimeZone),
    },
    nextTransitionAt,
  };
}

/** Formats duration in seconds into concise Bangla reading time (e.g. "১৫ মি.", "১ ঘ. ১০ মি.") */
export function formatReadingDurationBn(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  if (safe === 0) return '০ মি.';
  if (safe < 60) return '<১ মি.';
  const totalMinutes = Math.floor(safe / 60);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours === 0) {
    return `${toBanglaDigits(mins)} মি.`;
  }
  if (mins === 0) {
    return `${toBanglaDigits(hours)} ঘ.`;
  }
  return `${toBanglaDigits(hours)} ঘ. ${toBanglaDigits(mins)} মি.`;
}

/** Formats countdown until Maghrib reset (e.g. "৩ ঘ. ২০ মি.") */
export function formatTimeRemainingBn(from: Date, to: Date): string {
  const diffMs = Math.max(0, to.getTime() - from.getTime());
  const totalMinutes = Math.max(1, Math.ceil(diffMs / 60000));
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours === 0) return `${toBanglaDigits(mins)} মিনিট`;
  if (mins === 0) return `${toBanglaDigits(hours)} ঘণ্টা`;
  return `${toBanglaDigits(hours)} ঘণ্টা ${toBanglaDigits(mins)} মি.`;
}

/**
 * Returns the 3 daily forbidden (makruh) prayer windows using Bangladesh standard durations:
 * 1. Sunrise: sunrise -> sunrise + 15 min
 * 2. Zawal (Solar Noon): dhuhr - 6 min -> dhuhr
 * 3. Sunset: maghrib - 15 min -> maghrib
 */
export function getDailyForbiddenPrayerWindows(
  todayWaqts: DailyWaqtTimes,
  timeFormat: '12h' | '24h' = '12h',
  timeZone?: string
): ForbiddenPrayerWindow[] {
  const sunriseStart = todayWaqts.sunrise;
  const sunriseEnd = new Date(
    sunriseStart.getTime() + FORBIDDEN_SUNRISE_MINUTES * 60_000
  );

  const zawalEnd = todayWaqts.dhuhr;
  const zawalStart = new Date(
    zawalEnd.getTime() - FORBIDDEN_ZAWAL_MINUTES * 60_000
  );

  const sunsetEnd = todayWaqts.maghrib;
  const sunsetStart = new Date(
    sunsetEnd.getTime() - FORBIDDEN_SUNSET_MINUTES * 60_000
  );

  return [
    {
      id: 'sunrise',
      titleBn: 'সূর্যোদয়ের নিষিদ্ধ সময়',
      start: sunriseStart,
      end: sunriseEnd,
      startFormatted: formatPrayerTimeBn(sunriseStart, timeFormat, timeZone),
      endFormatted: formatPrayerTimeBn(sunriseEnd, timeFormat, timeZone),
    },
    {
      id: 'zawal',
      titleBn: 'দ্বিপ্রহরের নিষিদ্ধ সময়',
      start: zawalStart,
      end: zawalEnd,
      startFormatted: formatPrayerTimeBn(zawalStart, timeFormat, timeZone),
      endFormatted: formatPrayerTimeBn(zawalEnd, timeFormat, timeZone),
    },
    {
      id: 'sunset',
      titleBn: 'সূর্যাস্তের নিষিদ্ধ সময়',
      start: sunsetStart,
      end: sunsetEnd,
      startFormatted: formatPrayerTimeBn(sunsetStart, timeFormat, timeZone),
      endFormatted: formatPrayerTimeBn(sunsetEnd, timeFormat, timeZone),
    },
  ];
}

function formatForbiddenCountdownBn(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  const mm = toBanglaDigits(mins).padStart(2, '০');
  const ss = toBanglaDigits(secs).padStart(2, '০');
  return `${mm}:${ss}`;
}

/**
 * Returns the active forbidden prayer window if `now` falls strictly within
 * `[start, end)`, otherwise `null`.
 */
export function getActiveForbiddenPrayerWindow(
  now: Date,
  todayWaqts: DailyWaqtTimes,
  timeFormat: '12h' | '24h' = '12h',
  timeZone?: string
): ActiveForbiddenPrayerInfo | null {
  const nowMs = now.getTime();
  const windows = getDailyForbiddenPrayerWindows(todayWaqts, timeFormat, timeZone);

  for (const window of windows) {
    const startMs = window.start.getTime();
    const endMs = window.end.getTime();
    if (nowMs >= startMs && nowMs < endMs) {
      const totalMs = Math.max(1, endMs - startMs);
      const remainingMs = Math.max(0, endMs - nowMs);
      const elapsedMs = Math.max(0, nowMs - startMs);
      const progressPercent = Math.min(
        100,
        Math.max(0, Math.round((elapsedMs / totalMs) * 100))
      );
      return {
        window,
        remainingMs,
        remainingFormattedBn: formatForbiddenCountdownBn(remainingMs),
        progressPercent,
      };
    }
  }

  return null;
}

export const WAQT_TITLES_BN: Record<WaqtId, string> = {
  fajr: 'ফজর',
  dhuhr: 'যোহর',
  asr: 'আসর',
  maghrib: 'মাগরিব',
  isha: 'এশা',
};

export interface PrayerCardRange {
  id: WaqtId;
  titleBn: string;
  start: Date;
  end: Date;
  startFormatted: string;
  endFormatted: string;
  progressPercent: number;
}

export interface PrayerCardState {
  /** Active prayer window, or null between sunrise and Dhuhr (no obligatory window). */
  current: PrayerCardRange | null;
  next: { id: WaqtId; titleBn: string; start: Date };
  /** Moment the live countdown runs to (current window end, or next waqt start in the gap). */
  countdownTarget: Date;
  remainingMs: number;
  /** Short caption for the countdown, e.g. "আসর শুরু হতে" / "সূর্যোদয় পর্যন্ত". */
  countdownCaptionBn: string;
}

/**
 * Strict prayer-window state for the Prayer Times card:
 * Fajr = fajr→sunrise, (gap sunrise→dhuhr), Dhuhr = dhuhr→asr, Asr = asr→maghrib,
 * Maghrib = maghrib→isha, Isha = isha→next day's fajr.
 */
export function resolvePrayerCardState(
  now: Date,
  yesterday: DailyWaqtTimes,
  today: DailyWaqtTimes,
  tomorrow: DailyWaqtTimes,
  timeFormat: '12h' | '24h' = '12h',
  timeZone?: string
): PrayerCardState {
  const nowMs = now.getTime();

  const range = (id: WaqtId, start: Date, end: Date): PrayerCardRange => {
    const total = Math.max(1, end.getTime() - start.getTime());
    const elapsed = Math.max(0, nowMs - start.getTime());
    return {
      id,
      titleBn: WAQT_TITLES_BN[id],
      start,
      end,
      startFormatted: formatPrayerTimeBn(start, timeFormat, timeZone),
      endFormatted: formatPrayerTimeBn(end, timeFormat, timeZone),
      progressPercent: Math.min(100, Math.round((elapsed / total) * 100)),
    };
  };
  const nextOf = (id: WaqtId, start: Date) => ({
    id,
    titleBn: WAQT_TITLES_BN[id],
    start,
  });

  let current: PrayerCardRange | null;
  let next: PrayerCardState['next'];
  let captionBn: string;

  if (nowMs < today.fajr.getTime()) {
    current = range('isha', yesterday.isha, today.fajr);
    next = nextOf('fajr', today.fajr);
    captionBn = 'ফজর শুরু হতে';
  } else if (nowMs < today.sunrise.getTime()) {
    current = range('fajr', today.fajr, today.sunrise);
    next = nextOf('dhuhr', today.dhuhr);
    captionBn = 'সূর্যোদয় পর্যন্ত';
  } else if (nowMs < today.dhuhr.getTime()) {
    current = null;
    next = nextOf('dhuhr', today.dhuhr);
    captionBn = 'যোহর শুরু হতে';
  } else if (nowMs < today.asr.getTime()) {
    current = range('dhuhr', today.dhuhr, today.asr);
    next = nextOf('asr', today.asr);
    captionBn = 'আসর শুরু হতে';
  } else if (nowMs < today.maghrib.getTime()) {
    current = range('asr', today.asr, today.maghrib);
    next = nextOf('maghrib', today.maghrib);
    captionBn = 'মাগরিব শুরু হতে';
  } else if (nowMs < today.isha.getTime()) {
    current = range('maghrib', today.maghrib, today.isha);
    next = nextOf('isha', today.isha);
    captionBn = 'এশা শুরু হতে';
  } else {
    current = range('isha', today.isha, tomorrow.fajr);
    next = nextOf('fajr', tomorrow.fajr);
    captionBn = 'ফজর শুরু হতে';
  }

  const countdownTarget = current ? current.end : next.start;
  return {
    current,
    next,
    countdownTarget,
    remainingMs: Math.max(0, countdownTarget.getTime() - nowMs),
    countdownCaptionBn: captionBn,
  };
}

export interface NextForbiddenPrayerInfo {
  window: ForbiddenPrayerWindow;
  isActive: boolean;
  /** Time to window end when active, otherwise time to window start. */
  remainingMs: number;
  /** Elapsed share of the window while active, otherwise 0. */
  progressPercent: number;
  /** True when the upcoming window belongs to tomorrow (after today's sunset window). */
  isTomorrow: boolean;
}

/**
 * Returns the active forbidden window, or the next upcoming one
 * (rolling over to tomorrow's sunrise window after today's sunset window ends).
 */
export function getNextForbiddenPrayerWindow(
  now: Date,
  today: DailyWaqtTimes,
  tomorrow: DailyWaqtTimes,
  timeFormat: '12h' | '24h' = '12h',
  timeZone?: string
): NextForbiddenPrayerInfo | null {
  const nowMs = now.getTime();
  const todayWindows = getDailyForbiddenPrayerWindows(today, timeFormat, timeZone);
  const tomorrowWindows = getDailyForbiddenPrayerWindows(
    tomorrow,
    timeFormat,
    timeZone
  );
  const candidates = [
    ...todayWindows.map((window) => ({ window, isTomorrow: false })),
    ...tomorrowWindows.map((window) => ({ window, isTomorrow: true })),
  ];

  for (const { window, isTomorrow } of candidates) {
    const startMs = window.start.getTime();
    const endMs = window.end.getTime();
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) continue;
    if (nowMs >= endMs) continue;
    const isActive = nowMs >= startMs;
    const total = Math.max(1, endMs - startMs);
    return {
      window,
      isActive,
      remainingMs: Math.max(0, (isActive ? endMs : startMs) - nowMs),
      progressPercent: isActive
        ? Math.min(100, Math.round(((nowMs - startMs) / total) * 100))
        : 0,
      isTomorrow,
    };
  }
  return null;
}

export type NaflPrayerId = 'ishraq_chasht' | 'awwabin' | 'tahajjud';

export interface ContextualNaflPrayerWindow {
  id: NaflPrayerId;
  labelBn: string;
  start: Date;
  end: Date;
  startFormatted: string;
  endFormatted: string;
  /** True when `now` is currently inside `[start, end)`. */
  isActive: boolean;
}

/**
 * Resolves the contextually relevant Nafl prayer window for the current moment:
 * - Morning gap (after sunrise makruh -> before zawal): Ishraq/Chasht (`sunrise + 15m` -> `dhuhr - 10m`)
 * - Maghrib waqt (`maghrib` -> `isha`): Awwabin (`maghrib` -> `isha`)
 * - Isha waqt (`isha` -> next `fajr`, across midnight): Tahajjud (last third of the night -> next `fajr`)
 * - Fajr, Dhuhr, Asr, and all 3 forbidden windows: `null`
 */
export function resolveContextualNaflPrayerWindow(
  now: Date,
  yesterday: DailyWaqtTimes,
  today: DailyWaqtTimes,
  tomorrow: DailyWaqtTimes,
  timeFormat: '12h' | '24h' = '12h',
  timeZone?: string
): ContextualNaflPrayerWindow | null {
  if (getActiveForbiddenPrayerWindow(now, today, timeFormat, timeZone)) {
    return null;
  }

  const nowMs = now.getTime();
  const build = (
    id: NaflPrayerId,
    labelBn: string,
    start: Date,
    end: Date
  ): ContextualNaflPrayerWindow => ({
    id,
    labelBn,
    start,
    end,
    startFormatted: formatPrayerTimeBn(start, timeFormat, timeZone),
    endFormatted: formatPrayerTimeBn(end, timeFormat, timeZone),
    isActive: nowMs >= start.getTime() && nowMs < end.getTime(),
  });

  // 1. After midnight before today's Fajr -> Isha waqt -> Tahajjud (last third of yesterday Maghrib -> today Fajr)
  if (nowMs < today.fajr.getTime()) {
    const nightStartMs = yesterday.maghrib.getTime();
    const nightEndMs = today.fajr.getTime();
    const lastThirdStart = new Date(
      nightStartMs + Math.round((Math.max(0, nightEndMs - nightStartMs) * 2) / 3)
    );
    return build('tahajjud', 'নফল • তাহাজ্জুদ', lastThirdStart, today.fajr);
  }

  // 2. Fajr waqt -> no Nafl (makruh after Fajr)
  if (nowMs < today.sunrise.getTime()) {
    return null;
  }

  // 3. Morning gap (between sunrise makruh end and zawal start) -> Ishraq/Chasht
  if (nowMs < today.dhuhr.getTime()) {
    const duhaStart = new Date(
      today.sunrise.getTime() + ISHRAQ_START_AFTER_SUNRISE_MINUTES * 60_000
    );
    const duhaEnd = new Date(
      Math.max(
        duhaStart.getTime(),
        today.dhuhr.getTime() - DUHA_END_BEFORE_DHUHR_MINUTES * 60_000
      )
    );
    return build('ishraq_chasht', 'নফল • ইশরাক/চাশত', duhaStart, duhaEnd);
  }

  // 4. Dhuhr & Asr waqts -> no contextual time-bound Nafl
  if (nowMs < today.maghrib.getTime()) {
    return null;
  }

  // 5. Maghrib waqt -> Awwabin
  if (nowMs < today.isha.getTime()) {
    return build('awwabin', 'নফল • আওয়াবীন', today.maghrib, today.isha);
  }

  // 6. Isha waqt (after today's Isha before midnight) -> Tahajjud (last third of today Maghrib -> tomorrow Fajr)
  const nightStartMs = today.maghrib.getTime();
  const nightEndMs = tomorrow.fajr.getTime();
  const lastThirdStart = new Date(
    nightStartMs + Math.round((Math.max(0, nightEndMs - nightStartMs) * 2) / 3)
  );
  return build('tahajjud', 'নফল • তাহাজ্জুদ', lastThirdStart, tomorrow.fajr);
}

export interface ApproachingForbiddenPrayerInfo {
  window: ForbiddenPrayerWindow;
  remainingMs: number;
  remainingMinutes: number;
}

/**
 * Returns the upcoming forbidden (makruh) prayer window if it begins within `leadMinutes`
 * (default 15m) and `now` is not already inside a forbidden window; otherwise `null`.
 */
export function getApproachingForbiddenPrayerWindow(
  now: Date,
  todayWaqts: DailyWaqtTimes,
  timeFormat: '12h' | '24h' = '12h',
  timeZone?: string,
  leadMinutes = APPROACHING_FORBIDDEN_LEAD_MINUTES
): ApproachingForbiddenPrayerInfo | null {
  if (getActiveForbiddenPrayerWindow(now, todayWaqts, timeFormat, timeZone)) {
    return null;
  }
  const nowMs = now.getTime();
  const maxLeadMs = Math.max(1, leadMinutes) * 60_000;
  const windows = getDailyForbiddenPrayerWindows(todayWaqts, timeFormat, timeZone);

  for (const window of windows) {
    const startMs = window.start.getTime();
    const diffMs = startMs - nowMs;
    if (diffMs > 0 && diffMs <= maxLeadMs) {
      return {
        window,
        remainingMs: diffMs,
        remainingMinutes: Math.max(1, Math.ceil(diffMs / 60_000)),
      };
    }
  }
  return null;
}

/**
 * Returns all 3 daily Nafl prayer windows (Ishraq/Chasht, Awwabin, Tahajjud)
 * for the expanded full timetable view.
 */
export function getDailyNaflPrayerWindows(
  now: Date,
  yesterday: DailyWaqtTimes,
  today: DailyWaqtTimes,
  tomorrow: DailyWaqtTimes,
  timeFormat: '12h' | '24h' = '12h',
  timeZone?: string
): ContextualNaflPrayerWindow[] {
  const nowMs = now.getTime();
  const build = (
    id: NaflPrayerId,
    labelBn: string,
    start: Date,
    end: Date
  ): ContextualNaflPrayerWindow => ({
    id,
    labelBn,
    start,
    end,
    startFormatted: formatPrayerTimeBn(start, timeFormat, timeZone),
    endFormatted: formatPrayerTimeBn(end, timeFormat, timeZone),
    isActive: nowMs >= start.getTime() && nowMs < end.getTime(),
  });

  const duhaStart = new Date(
    today.sunrise.getTime() + ISHRAQ_START_AFTER_SUNRISE_MINUTES * 60_000
  );
  const duhaEnd = new Date(
    Math.max(
      duhaStart.getTime(),
      today.dhuhr.getTime() - DUHA_END_BEFORE_DHUHR_MINUTES * 60_000
    )
  );

  const isPreFajr = nowMs < today.fajr.getTime();
  const nightStartMs = (isPreFajr ? yesterday.maghrib : today.maghrib).getTime();
  const nightEnd = isPreFajr ? today.fajr : tomorrow.fajr;
  const lastThirdStart = new Date(
    nightStartMs +
      Math.round((Math.max(0, nightEnd.getTime() - nightStartMs) * 2) / 3)
  );

  return [
    build('ishraq_chasht', 'ইশরাক / চাশত', duhaStart, duhaEnd),
    build('awwabin', 'আওয়াবীন', today.maghrib, today.isha),
    build('tahajjud', 'তাহাজ্জুদ (শেষ তৃতীয়াংশ)', lastThirdStart, nightEnd),
  ];
}
