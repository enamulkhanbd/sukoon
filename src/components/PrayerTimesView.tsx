import { useMemo } from 'react';
import { AlertTriangle, MapPin, Settings2 } from 'lucide-react';
import type { Settings } from '../db/database';
import { useLiveSecondNow } from '../hooks/useLiveSecondNow';
import {
  DEFAULT_FASTING_LOCATION,
  FASTING_CALCULATION_METHODS,
  formatCountdownBn,
  formatPrayerTimeBn,
  getCurrentNow,
  toZonedCalendarDate,
} from '../utils/fasting';
import { DAY_NAMES_BN, toBanglaDigits } from '../utils/formatters';
import {
  computeDailyWaqtTimes,
  getActiveForbiddenPrayerWindow,
  getApproachingForbiddenPrayerWindow,
  getDailyForbiddenPrayerWindows,
  getDailyNaflPrayerWindows,
  resolvePrayerCardState,
  type NaflPrayerId,
  type WaqtId,
} from '../utils/islamicTime';
import { addDays, formatDateKey, MONTH_NAMES_BN } from '../utils/stats';
import { TopBar } from './NavigationChrome';
import { Badge, IconButton, Section } from './ui';

interface PrayerTimesViewProps {
  settings: Settings;
  onBack: () => void;
  onOpenSettings: () => void;
}

const NAFL_SUBTITLE_BN: Record<NaflPrayerId, string> = {
  ishraq_chasht: 'সূর্যোদয়ের ১৫ মি. পর – যাওয়ালের আগে',
  awwabin: 'মাগরিবের পর – এশার আগে',
  tahajjud: 'রাতের শেষ তৃতীয়াংশ (সর্বোত্তম)',
};

const FORBIDDEN_SHORT_TITLE_BN: Record<'sunrise' | 'zawal' | 'sunset', string> = {
  sunrise: 'সূর্যোদয়',
  zawal: 'দ্বিপ্রহর (যাওয়াল)',
  sunset: 'সূর্যাস্ত',
};

interface TimetableRow {
  key: string;
  labelBn: string;
  subtitleBn?: string;
  startBn: string;
  endBn: string;
  isActive?: boolean;
  tone?: 'accent' | 'danger';
}

function PrayerTimetable({
  nameHeaderBn,
  rows,
}: {
  nameHeaderBn: string;
  rows: TimetableRow[];
}) {
  return (
    <div>
      {/* Table Column Header */}
      <div
        className="grid grid-cols-[1fr_5.5rem_5.5rem] sm:grid-cols-[1fr_6.5rem_6.5rem] gap-x-2 pb-2 border-b text-[11px] font-medium"
        style={{
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-muted)',
        }}
      >
        <div>{nameHeaderBn}</div>
        <div className="text-right">শুরু</div>
        <div className="text-right">শেষ</div>
      </div>

      {/* Table Rows */}
      <div className="pt-1">
        {rows.map((row, idx) => {
          const isDanger = row.tone === 'danger';
          const activeColor = isDanger ? 'var(--danger)' : 'var(--accent)';
          const activeBg = isDanger ? 'var(--danger-soft)' : 'var(--accent-soft)';
          const prevActive = idx > 0 && Boolean(rows[idx - 1].isActive);

          return (
            <div
              key={row.key}
              className={`grid grid-cols-[1fr_5.5rem_5.5rem] sm:grid-cols-[1fr_6.5rem_6.5rem] gap-x-2 items-center py-3 sm:py-2.5 transition-colors ${
                row.isActive ? 'px-3 -mx-3 rounded-xl my-0.5' : ''
              } ${idx > 0 && !row.isActive && !prevActive ? 'sukoon-divider-soft-top' : ''}`}
              style={row.isActive ? { backgroundColor: activeBg } : undefined}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span
                    className={`text-[15px] sm:text-sm leading-snug ${
                      row.isActive ? 'font-bold' : 'font-medium'
                    }`}
                    style={row.isActive ? { color: activeColor } : undefined}
                  >
                    {row.labelBn}
                  </span>
                  {row.isActive && (
                    <Badge variant={isDanger ? 'danger' : 'accent'} size="sm">
                      চলমান
                    </Badge>
                  )}
                </div>
                {row.subtitleBn && (
                  <p className="text-[11px] leading-snug mt-0.5 text-muted">
                    {row.subtitleBn}
                  </p>
                )}
              </div>

              <span
                className={`text-right text-[13px] sm:text-xs tabular-nums whitespace-nowrap ${
                  row.isActive ? 'font-semibold' : 'text-secondary'
                }`}
                style={row.isActive ? { color: activeColor } : undefined}
              >
                {row.startBn}
              </span>

              <span
                className={`text-right text-[13px] sm:text-xs tabular-nums whitespace-nowrap ${
                  row.isActive ? 'font-semibold' : 'text-secondary'
                }`}
                style={row.isActive ? { color: activeColor } : undefined}
              >
                {row.endBn}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function PrayerTimesView({
  settings,
  onBack,
  onOpenSettings,
}: PrayerTimesViewProps) {
  const liveNow = useLiveSecondNow(true, getCurrentNow());
  const location = settings.fastingLocation ?? DEFAULT_FASTING_LOCATION;
  const method = settings.fastingMethod ?? 'karachi';
  const asrMadhab = settings.asrMadhab ?? 'auto';
  const timeFormat = settings.fastingTimeFormat ?? '12h';
  const timeZone = location.timeZone;

  const calendarDate = toZonedCalendarDate(liveNow, timeZone);
  const dateKey = Number.isFinite(calendarDate.getTime())
    ? formatDateKey(calendarDate)
    : '';

  const waqts = useMemo(() => {
    const base = Number.isFinite(calendarDate.getTime())
      ? calendarDate
      : toZonedCalendarDate(new Date(), timeZone);
    return {
      yesterday: computeDailyWaqtTimes(addDays(base, -1), location, method, asrMadhab),
      today: computeDailyWaqtTimes(base, location, method, asrMadhab),
      tomorrow: computeDailyWaqtTimes(addDays(base, 1), location, method, asrMadhab),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateKey, location, method, asrMadhab, timeZone]);

  const activeForbidden = getActiveForbiddenPrayerWindow(
    liveNow,
    waqts.today,
    timeFormat,
    timeZone
  );
  const approachingForbidden = activeForbidden
    ? null
    : getApproachingForbiddenPrayerWindow(
        liveNow,
        waqts.today,
        timeFormat,
        timeZone
      );
  const prayerState = resolvePrayerCardState(
    liveNow,
    waqts.yesterday,
    waqts.today,
    waqts.tomorrow,
    timeFormat,
    timeZone
  );
  const isFriday =
    Number.isFinite(calendarDate.getTime()) && calendarDate.getDay() === 5;
  const activeWaqtId: WaqtId | null = activeForbidden
    ? null
    : prayerState.current?.id ?? null;

  const fmt = (d: Date) => formatPrayerTimeBn(d, timeFormat, timeZone);
  const isPreFajr = liveNow.getTime() < waqts.today.fajr.getTime();
  const ishaStart = isPreFajr ? waqts.yesterday.isha : waqts.today.isha;
  const ishaEnd = isPreFajr ? waqts.today.fajr : waqts.tomorrow.fajr;

  const fardRows: TimetableRow[] = [
    {
      key: 'fajr',
      labelBn: 'ফজর',
      startBn: fmt(waqts.today.fajr),
      endBn: fmt(waqts.today.sunrise),
      isActive: activeWaqtId === 'fajr',
    },
    {
      key: 'dhuhr',
      labelBn: isFriday ? 'জুমুআহ' : 'যোহর',
      startBn: fmt(waqts.today.dhuhr),
      endBn: fmt(waqts.today.asr),
      isActive: activeWaqtId === 'dhuhr',
    },
    {
      key: 'asr',
      labelBn: 'আসর',
      startBn: fmt(waqts.today.asr),
      endBn: fmt(waqts.today.maghrib),
      isActive: activeWaqtId === 'asr',
    },
    {
      key: 'maghrib',
      labelBn: 'মাগরিব',
      startBn: fmt(waqts.today.maghrib),
      endBn: fmt(waqts.today.isha),
      isActive: activeWaqtId === 'maghrib',
    },
    {
      key: 'isha',
      labelBn: 'এশা',
      startBn: fmt(ishaStart),
      endBn: fmt(ishaEnd),
      isActive: activeWaqtId === 'isha',
    },
  ];

  const naflRows: TimetableRow[] = getDailyNaflPrayerWindows(
    liveNow,
    waqts.yesterday,
    waqts.today,
    waqts.tomorrow,
    timeFormat,
    timeZone
  ).map((nafl) => ({
    key: nafl.id,
    labelBn: nafl.id === 'tahajjud' ? 'তাহাজ্জুদ' : nafl.labelBn,
    subtitleBn: NAFL_SUBTITLE_BN[nafl.id],
    startBn: nafl.startFormatted,
    endBn: nafl.endFormatted,
    isActive: nafl.isActive,
  }));

  const forbiddenRows: TimetableRow[] = getDailyForbiddenPrayerWindows(
    waqts.today,
    timeFormat,
    timeZone
  ).map((fw) => ({
    key: fw.id,
    labelBn: FORBIDDEN_SHORT_TITLE_BN[fw.id],
    startBn: fw.startFormatted,
    endBn: fw.endFormatted,
    isActive: activeForbidden?.window.id === fw.id,
    tone: 'danger',
  }));

  const methodLabelBn =
    FASTING_CALCULATION_METHODS.find((m) => m.id === method)?.labelBn ?? method;

  const todayDateLabelBn = Number.isFinite(calendarDate.getTime())
    ? `${DAY_NAMES_BN[calendarDate.getDay()]}, ${toBanglaDigits(
        calendarDate.getDate()
      )} ${MONTH_NAMES_BN[calendarDate.getMonth()]}`
    : '';

  let heroTitleBn: string;
  let heroRangeBn: string;
  let heroRemainingBn: string;
  let heroCaptionBn: string;
  let heroProgress: number;
  const isForbidden = Boolean(activeForbidden);

  if (activeForbidden) {
    heroTitleBn = 'এখন নামাজ পড়া যাবে না';
    heroRangeBn = `${activeForbidden.window.titleBn} • ${activeForbidden.window.startFormatted} – ${activeForbidden.window.endFormatted}`;
    heroRemainingBn = formatCountdownBn(activeForbidden.remainingMs);
    heroCaptionBn = 'নিষিদ্ধ সময় শেষ হতে';
    heroProgress = activeForbidden.progressPercent;
  } else if (prayerState.current) {
    const isJummahNow = isFriday && prayerState.current.id === 'dhuhr';
    heroTitleBn = isJummahNow
      ? 'জুমুআহ ওয়াক্ত'
      : `${prayerState.current.titleBn} ওয়াক্ত`;
    heroRangeBn = `${prayerState.current.startFormatted} – ${prayerState.current.endFormatted}`;
    heroRemainingBn = formatCountdownBn(prayerState.remainingMs);
    heroCaptionBn = prayerState.countdownCaptionBn;
    heroProgress = prayerState.current.progressPercent;
  } else {
    const nowMs = liveNow.getTime();
    const gapStartMs = waqts.today.sunrise.getTime();
    const gapEndMs = waqts.today.dhuhr.getTime();
    const totalMs = Math.max(1, gapEndMs - gapStartMs);
    const elapsedMs = Math.max(0, nowMs - gapStartMs);
    heroTitleBn = isFriday ? 'জুমুআহ শুরু হতে' : 'যোহর শুরু হতে';
    heroRangeBn = `${isFriday ? 'জুমা' : 'যোহর'}: ${fmt(waqts.today.dhuhr)} – ${fmt(waqts.today.asr)}`;
    heroRemainingBn = formatCountdownBn(prayerState.remainingMs);
    heroCaptionBn = isFriday ? 'জুমুআহ শুরু হতে' : prayerState.countdownCaptionBn;
    heroProgress = Math.min(100, Math.max(0, Math.round((elapsedMs / totalMs) * 100)));
  }

  return (
    <div className="min-h-screen pb-14">
      <TopBar
        title="নামাজের সময়সূচি"
        subtitle={todayDateLabelBn}
        onBack={onBack}
        rightActions={
          <IconButton
            label="লোকেশন ও হিসাব পদ্ধতি পরিবর্তন"
            variant="surface"
            size="sm"
            onClick={onOpenSettings}
          >
            <Settings2 className="w-4 h-4" />
          </IconButton>
        }
      />

      <div className="max-w-2xl mx-auto px-5 pt-4 space-y-6">
        {/* 1. Open Editorial Live Status Hero */}
        <section className="space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <span
                className="text-[11px] font-medium"
                style={{
                  color: isForbidden ? 'var(--danger)' : 'var(--text-muted)',
                }}
              >
                {isForbidden
                  ? 'নিষিদ্ধ সময়'
                  : prayerState.current
                    ? 'চলমান ওয়াক্ত'
                    : 'পরবর্তী ওয়াক্ত'}
              </span>
              <h2
                className="text-2xl font-bold leading-tight"
                style={{
                  color: isForbidden ? 'var(--danger)' : 'var(--text-primary)',
                }}
              >
                {heroTitleBn}
              </h2>
              <p className="text-xs tabular-nums text-secondary">
                {heroRangeBn}
              </p>
            </div>
            <div className="text-right shrink-0 pt-1">
              <p
                className="text-base sm:text-sm font-bold tabular-nums"
                style={{
                  color: isForbidden ? 'var(--danger)' : 'var(--accent)',
                }}
              >
                {heroRemainingBn} বাকি
              </p>
              <p className="text-[11px] text-muted">{heroCaptionBn}</p>
            </div>
          </div>

          <div
            className="h-[3px] w-full rounded-full overflow-hidden"
            style={{ backgroundColor: 'var(--progress-track)' }}
            aria-hidden="true"
          >
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${heroProgress}%`,
                backgroundColor: isForbidden
                  ? 'var(--danger)'
                  : 'var(--accent)',
              }}
            />
          </div>

          {approachingForbidden && (
            <div
              className="flex items-center justify-between gap-2 text-xs pt-0.5"
              style={{ color: 'var(--gold)' }}
            >
              <span className="inline-flex items-center gap-1.5 font-medium min-w-0">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {approachingForbidden.window.titleBn} আর{' '}
                  {toBanglaDigits(approachingForbidden.remainingMinutes)} মি. পরে
                </span>
              </span>
              <span className="shrink-0 tabular-nums">
                {approachingForbidden.window.startFormatted}
              </span>
            </div>
          )}
        </section>

        {/* 2. Today's 5 Fard Waqts */}
        <Section divided title="আজকের ৫ ওয়াক্ত">
          <PrayerTimetable nameHeaderBn="ওয়াক্ত" rows={fardRows} />
        </Section>

        {/* 3. Daily Nafl Prayers */}
        <Section divided title="নফল নামাজের সময়">
          <PrayerTimetable nameHeaderBn="নফল" rows={naflRows} />
        </Section>

        {/* 4. 3 Forbidden (Makruh) Windows */}
        <Section divided title="নিষিদ্ধ সময় (৩ ওয়াক্ত)">
          <PrayerTimetable nameHeaderBn="সময়" rows={forbiddenRows} />
        </Section>

        {/* 5. Location & Calculation Method Footer */}
        <div className="pt-4 sukoon-divider-top flex items-center justify-between gap-3 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
            <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">
              {location.nameBn} • {methodLabelBn}
            </span>
          </span>
          <button
            type="button"
            onClick={onOpenSettings}
            className="min-h-[40px] sm:min-h-0 px-2 -mr-2 inline-flex items-center rounded-lg font-semibold shrink-0 cursor-pointer transition-opacity active:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 text-accent"
          >
            পরিবর্তন করুন
          </button>
        </div>
      </div>
    </div>
  );
}
