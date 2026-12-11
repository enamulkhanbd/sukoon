import { useMemo } from 'react';
import { Ban, Clock } from 'lucide-react';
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

interface PrayerTimesCardProps {
  now: Date;
  location: FastingLocation;
  method: FastingCalculationMethod;
  timeFormat: '12h' | '24h';
}

/**
 * Compact, single-state present Prayer Time card styled after the forbidden-time notice:
 * - During any of the 3 forbidden (makruh) windows: danger-tinted warning + window range + live countdown.
 * - Otherwise: accent-tinted present waqt (or Ishraq & Chasht between sunrise and zawal) + time range + live countdown.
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

  let titleBn: string;
  let subtitleBn: string;
  let remainingFormattedBn: string;
  let progressPercent: number;
  let isForbidden = false;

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
      titleBn = `${state.current.titleBn} ওয়াক্ত`;
      subtitleBn = `${state.current.startFormatted} – ${state.current.endFormatted}`;
      remainingFormattedBn = formatCountdownBn(state.remainingMs);
      progressPercent = state.current.progressPercent;
    } else {
      // Between sunrise makruh end and zawal: prioritize upcoming primary Fard (Dhuhr),
      // with optional Ishraq & Chasht minimized in the subtitle.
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

      titleBn = 'যোহর ওয়াক্ত';
      subtitleBn = `${dhuhrStart} – ${dhuhrEnd} • ইশরাক ও চাশত`;
      remainingFormattedBn = formatCountdownBn(state.remainingMs);
      progressPercent = Math.min(
        100,
        Math.max(0, Math.round((elapsedMs / totalMs) * 100))
      );
    }
  }

  const toneColor = isForbidden ? 'var(--danger)' : 'var(--accent)';
  const surfaceBg = isForbidden ? 'var(--danger-soft)' : 'var(--accent-soft)';
  const iconBg = isForbidden
    ? 'color-mix(in srgb, var(--danger) 14%, transparent)'
    : 'color-mix(in srgb, var(--accent) 14%, transparent)';
  const trackBg = isForbidden
    ? 'color-mix(in srgb, var(--danger) 16%, transparent)'
    : 'color-mix(in srgb, var(--accent) 16%, transparent)';

  return (
    <section
      role="status"
      aria-live="polite"
      aria-label={`${titleBn} — ${subtitleBn}, ${remainingFormattedBn} বাকি`}
      className="rounded-xl px-4 py-3 sm:px-3.5 sm:py-2.5 space-y-2.5 sm:space-y-2"
      style={{ backgroundColor: surfaceBg }}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 sm:gap-2.5 min-w-0">
          <span
            className="w-9 h-9 sm:w-7 sm:h-7 rounded-full flex items-center justify-center shrink-0"
            style={{ backgroundColor: iconBg, color: toneColor }}
            aria-hidden="true"
          >
            {isForbidden ? (
              <Ban className="w-4 h-4 sm:w-3.5 sm:h-3.5" strokeWidth={2.2} />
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
            <p
              className="text-[13px] sm:text-[11px] leading-snug truncate tabular-nums"
              style={{ color: 'var(--text-secondary)' }}
            >
              {subtitleBn}
            </p>
          </div>
        </div>

        <span
          className="text-sm sm:text-xs font-semibold tabular-nums shrink-0 tracking-tight"
          style={{ color: toneColor }}
        >
          {remainingFormattedBn} বাকি
        </span>
      </div>

      <div
        className="h-[3px] w-full rounded-full overflow-hidden"
        style={{ backgroundColor: trackBg }}
        aria-hidden="true"
      >
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{
            width: `${progressPercent}%`,
            backgroundColor: toneColor,
          }}
        />
      </div>
    </section>
  );
}
