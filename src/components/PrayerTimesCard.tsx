import { useMemo } from 'react';
import { Ban, Clock, Moon } from 'lucide-react';
import { useLiveSecondNow } from '../hooks/useLiveSecondNow';
import {
  formatCountdownBn,
  formatPrayerTimeBn,
  toZonedCalendarDate,
  type FastingCalculationMethod,
  type FastingLocation,
} from '../utils/fasting';
import {
  computeDailyWaqtTimes,
  getActiveForbiddenPrayerWindow,
  resolvePrayerCardState,
} from '../utils/islamicTime';
import { addDays, formatDateKey } from '../utils/stats';

/** Fixed Jummah identity — not theme tokens, so Friday stays special on Paper, Olive, and Sky. */
const JUMMAH_INK = '#14362c';
const JUMMAH_INK_SOFT = 'rgba(20, 54, 44, 0.72)';
const JUMMAH_SAFFRON = '#7a4e0c';
const JUMMAH_GOLD = '#e8c56a';
const JUMMAH_EMERALD = '#0f6b4c';
const ISHRAQ_START_AFTER_SUNRISE_MINUTES = 15;
const DUHA_END_BEFORE_DHUHR_MINUTES = 10;

interface PrayerTimeRangeRow {
  label: string;
  timeRange: string;
  emphasized?: boolean;
}

function JummahMark({ className }: { className?: string }) {
  return (
    <span className={`relative inline-flex ${className ?? ''}`} aria-hidden="true">
      <Moon className="w-full h-full" strokeWidth={2.2} />
      <span
        className="absolute -right-0.5 -top-0.5 w-1.5 h-1.5 rounded-full"
        style={{ backgroundColor: JUMMAH_GOLD }}
      />
    </span>
  );
}

interface PrayerTimesCardProps {
  now: Date;
  location: FastingLocation;
  method: FastingCalculationMethod;
  timeFormat: '12h' | '24h';
}

/**
 * Compact, single-state present Prayer Time card styled after the forbidden-time notice:
 * - During any of the 3 forbidden (makruh) windows: danger-tinted warning + window range + live countdown.
 * - On Friday before and during Dhuhr: a fixed emerald-and-gold Jummah surface, independent of the theme.
 * - Otherwise: accent-tinted present waqt (or labeled prayer time ranges between sunrise and zawal) + live countdown.
 */
export function PrayerTimesCard({
  now,
  location,
  method,
  timeFormat,
}: PrayerTimesCardProps) {
  const liveNow = useLiveSecondNow(true, now);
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
      yesterday: computeDailyWaqtTimes(addDays(base, -1), location, method),
      today: computeDailyWaqtTimes(base, location, method),
      tomorrow: computeDailyWaqtTimes(addDays(base, 1), location, method),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateKey, location, method, timeZone]);

  const activeForbidden = getActiveForbiddenPrayerWindow(
    liveNow,
    waqts.today,
    timeFormat,
    timeZone
  );
  const isFriday =
    Number.isFinite(calendarDate.getTime()) && calendarDate.getDay() === 5;

  let titleBn: string;
  let subtitleBn: string;
  let remainingFormattedBn: string;
  let progressPercent: number;
  let prayerTimeRangeRows: PrayerTimeRangeRow[] | null = null;
  let isForbidden = false;
  let isJummah = false;

  if (activeForbidden) {
    isForbidden = true;
    titleBn = 'এখন নামাজ পড়া যাবে না';
    subtitleBn = `${activeForbidden.window.titleBn} • ${activeForbidden.window.startFormatted} – ${activeForbidden.window.endFormatted}`;
    remainingFormattedBn = formatCountdownBn(activeForbidden.remainingMs);
    progressPercent = activeForbidden.progressPercent;
  } else {
    const state = resolvePrayerCardState(
      liveNow,
      waqts.yesterday,
      waqts.today,
      waqts.tomorrow,
      timeFormat,
      timeZone
    );

    if (state.current) {
      isJummah = isFriday && state.current.id === 'dhuhr';
      titleBn = isJummah ? 'জুমুআহ ওয়াক্ত' : `${state.current.titleBn} ওয়াক্ত`;
      subtitleBn = `${state.current.startFormatted} – ${state.current.endFormatted}`;
      if (isJummah) {
        const duhaStart = new Date(
          waqts.today.sunrise.getTime() +
            ISHRAQ_START_AFTER_SUNRISE_MINUTES * 60_000
        );
        const duhaEnd = new Date(
          waqts.today.dhuhr.getTime() - DUHA_END_BEFORE_DHUHR_MINUTES * 60_000
        );
        const duhaStartFormatted = formatPrayerTimeBn(
          duhaStart,
          timeFormat,
          timeZone
        );
        const duhaEndFormatted = formatPrayerTimeBn(
          duhaEnd,
          timeFormat,
          timeZone
        );
        prayerTimeRangeRows = [
          {
            label: 'নফল • ইশরাক/চাশত',
            timeRange: `${duhaStartFormatted} – ${duhaEndFormatted}`,
          },
          {
            label: 'জুমার ওয়াক্ত',
            timeRange: subtitleBn,
            emphasized: true,
          },
        ];
        subtitleBn = prayerTimeRangeRows
          .map((row) => `${row.label}: ${row.timeRange}`)
          .join(' • ');
      }
      remainingFormattedBn = formatCountdownBn(state.remainingMs);
      progressPercent = state.current.progressPercent;
    } else {
      // Between sunrise makruh end and zawal: prioritize upcoming primary Fard (Dhuhr / Jummah),
      // and show the Jummah/Dhuhr and optional Ishraq/Chasht ranges as separate labeled rows.
      isJummah = isFriday;
      const nowMs = liveNow.getTime();
      const gapStartMs = waqts.today.sunrise.getTime();
      const gapEndMs = waqts.today.dhuhr.getTime();
      const totalMs = Math.max(1, gapEndMs - gapStartMs);
      const elapsedMs = Math.max(0, nowMs - gapStartMs);

      const dhuhrStart = formatPrayerTimeBn(
        waqts.today.dhuhr,
        timeFormat,
        timeZone
      );
      const dhuhrEnd = formatPrayerTimeBn(waqts.today.asr, timeFormat, timeZone);
      const duhaStart = new Date(
        waqts.today.sunrise.getTime() +
          ISHRAQ_START_AFTER_SUNRISE_MINUTES * 60_000
      );
      const duhaEnd = new Date(
        waqts.today.dhuhr.getTime() - DUHA_END_BEFORE_DHUHR_MINUTES * 60_000
      );
      const duhaStartFormatted = formatPrayerTimeBn(
        duhaStart,
        timeFormat,
        timeZone
      );
      const duhaEndFormatted = formatPrayerTimeBn(duhaEnd, timeFormat, timeZone);

      titleBn = isJummah ? 'জুমুআহ ওয়াক্ত' : 'যোহর ওয়াক্ত';
      prayerTimeRangeRows = [
        {
          label: 'নফল • ইশরাক/চাশত',
          timeRange: `${duhaStartFormatted} – ${duhaEndFormatted}`,
        },
        {
          label: isJummah ? 'জুমার ওয়াক্ত' : 'যোহরের ওয়াক্ত',
          timeRange: `${dhuhrStart} – ${dhuhrEnd}`,
          emphasized: true,
        },
      ];
      subtitleBn = prayerTimeRangeRows
        .map((row) => `${row.label}: ${row.timeRange}`)
        .join(' • ');
      remainingFormattedBn = formatCountdownBn(state.remainingMs);
      progressPercent = Math.min(
        100,
        Math.max(0, Math.round((elapsedMs / totalMs) * 100))
      );
    }
  }

  const toneColor = isForbidden
    ? 'var(--danger)'
    : isJummah
      ? JUMMAH_INK
      : 'var(--accent)';
  const subtitleColor = isJummah ? JUMMAH_INK_SOFT : 'var(--text-secondary)';
  const countdownColor = isForbidden
    ? 'var(--danger)'
    : isJummah
      ? JUMMAH_SAFFRON
      : 'var(--accent)';
  const iconColor = isForbidden
    ? 'var(--danger)'
    : isJummah
      ? '#fbf6ea'
      : 'var(--accent)';
  const iconBg = isForbidden
    ? 'color-mix(in srgb, var(--danger) 14%, transparent)'
    : isJummah
      ? JUMMAH_EMERALD
      : 'color-mix(in srgb, var(--accent) 14%, transparent)';
  const trackBg = isForbidden
    ? 'color-mix(in srgb, var(--danger) 16%, transparent)'
    : isJummah
      ? 'rgba(20, 54, 44, 0.12)'
      : 'color-mix(in srgb, var(--accent) 16%, transparent)';
  const progressBg = isForbidden
    ? 'var(--danger)'
    : isJummah
      ? `linear-gradient(90deg, ${JUMMAH_EMERALD} 0%, ${JUMMAH_GOLD} 100%)`
      : 'var(--accent)';

  const sectionStyle = isJummah
    ? {
        backgroundColor: '#f8efd4',
        backgroundImage: [
          'radial-gradient(75% 160% at 100% -20%, rgba(255, 250, 232, 0.95) 0%, rgba(255, 250, 232, 0) 52%)',
          'linear-gradient(108deg, #e5f2ea 0%, #f7edd4 46%, #efd08a 100%)',
        ].join(', '),
      }
    : {
        backgroundColor: isForbidden
          ? 'var(--danger-soft)'
          : 'var(--accent-soft)',
      };

  return (
    <section
      role="status"
      aria-live="polite"
      aria-label={`${titleBn} — ${subtitleBn}, ${remainingFormattedBn} বাকি`}
      className="relative overflow-hidden rounded-xl px-4 py-3 sm:px-3.5 sm:py-2.5 space-y-2.5 sm:space-y-2"
      style={sectionStyle}
    >
      <div className="relative z-10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 sm:gap-2.5 min-w-0">
          <span
            className="w-9 h-9 sm:w-7 sm:h-7 rounded-full flex items-center justify-center shrink-0"
            style={{ backgroundColor: iconBg, color: iconColor }}
            aria-hidden="true"
          >
            {isForbidden ? (
              <Ban className="w-4 h-4 sm:w-3.5 sm:h-3.5" strokeWidth={2.2} />
            ) : isJummah ? (
              <JummahMark className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            ) : (
              <Clock className="w-4 h-4 sm:w-3.5 sm:h-3.5" strokeWidth={2.2} />
            )}
          </span>
          <div className="min-w-0">
            <p
              className="text-sm sm:text-[13px] font-semibold leading-snug truncate"
              style={{ color: toneColor }}
            >
              {titleBn}
            </p>
            {!prayerTimeRangeRows && (
              <p
                className="text-[13px] sm:text-[11px] leading-snug truncate tabular-nums"
                style={{ color: subtitleColor }}
              >
                {subtitleBn}
              </p>
            )}
          </div>
        </div>

        <span
          className="text-sm sm:text-xs font-semibold tabular-nums shrink-0 tracking-tight"
          style={{ color: countdownColor }}
        >
          {remainingFormattedBn} বাকি
        </span>
      </div>

      {prayerTimeRangeRows && (
        <div className="relative z-10 grid grid-cols-2 gap-3 text-[11px] sm:text-[10px] leading-snug">
          {prayerTimeRangeRows.map((row) => (
            <div
              key={row.label}
              className={`min-w-0 ${row.emphasized ? 'text-right' : 'text-left'}`}
            >
              <p
                className="truncate font-medium"
                style={{ color: row.emphasized ? toneColor : subtitleColor }}
              >
                {row.label}
              </p>
              <p
                className="mt-0.5 break-words tabular-nums"
                style={{ color: row.emphasized ? toneColor : subtitleColor }}
              >
                {row.timeRange}
              </p>
            </div>
          ))}
        </div>
      )}

      <div
        className="relative z-10 h-[3px] w-full rounded-full overflow-hidden"
        style={{ backgroundColor: trackBg }}
        aria-hidden="true"
      >
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{
            width: `${progressPercent}%`,
            background: progressBg,
          }}
        />
      </div>
    </section>
  );
}
