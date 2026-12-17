import { useMemo } from 'react';
import {
  AlertTriangle,
  Ban,
  Moon,
} from 'lucide-react';
import { useLiveSecondNow } from '../hooks/useLiveSecondNow';
import {
  formatCountdownBn,
  formatPrayerTimeBn,
  toZonedCalendarDate,
  type AsrMadhabPreference,
  type FastingCalculationMethod,
  type FastingLocation,
} from '../utils/fasting';
import { toBanglaDigits } from '../utils/formatters';
import {
  computeDailyWaqtTimes,
  getActiveForbiddenPrayerWindow,
  getApproachingForbiddenPrayerWindow,
  resolveContextualNaflPrayerWindow,
  resolvePrayerCardState,
} from '../utils/islamicTime';
import { addDays, formatDateKey } from '../utils/stats';

/** Fixed Jummah identity — not theme tokens, so Friday stays special on Paper, Olive, and Sky. */
const JUMMAH_INK = '#14362c';
const JUMMAH_INK_SOFT = 'rgba(20, 54, 44, 0.72)';
const JUMMAH_SAFFRON = '#7a4e0c';
const JUMMAH_GOLD = '#e8c56a';
const JUMMAH_EMERALD = '#0f6b4c';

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
  asrMadhab?: AsrMadhabPreference;
  timeFormat: '12h' | '24h';
  onOpenPrayerTimes?: () => void;
}

/**
 * Compact, single-state present Prayer Time card on Home:
 * - During any of the 3 forbidden (makruh) windows: danger-tinted warning + window range + live countdown.
 * - On Friday before and during Dhuhr: a fixed emerald-and-gold Jummah surface, independent of the theme.
 * - Otherwise: accent-tinted present waqt + live countdown + contextual Nafl row (Ishraq/Chasht, Awwabin, Tahajjud).
 * - Tapping opens the dedicated full prayer timetable page (`/prayers`).
 */
export function PrayerTimesCard({
  now,
  location,
  method,
  asrMadhab = 'auto',
  timeFormat,
  onOpenPrayerTimes,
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
  const isFriday =
    Number.isFinite(calendarDate.getTime()) && calendarDate.getDay() === 5;

  const prayerState = resolvePrayerCardState(
    liveNow,
    waqts.yesterday,
    waqts.today,
    waqts.tomorrow,
    timeFormat,
    timeZone
  );
  const contextualNafl = activeForbidden
    ? null
    : resolveContextualNaflPrayerWindow(
        liveNow,
        waqts.yesterday,
        waqts.today,
        waqts.tomorrow,
        timeFormat,
        timeZone
      );

  let titleBn: string;
  let subtitleBn: string;
  let remainingFormattedBn: string;
  let countdownCaptionBn: string;
  let progressPercent: number;
  let isForbidden = false;
  let isJummah = false;

  if (activeForbidden) {
    isForbidden = true;
    titleBn = 'এখন নামাজ পড়া যাবে না';
    subtitleBn = `${activeForbidden.window.titleBn} • ${activeForbidden.window.startFormatted} – ${activeForbidden.window.endFormatted}`;
    remainingFormattedBn = formatCountdownBn(activeForbidden.remainingMs);
    countdownCaptionBn = 'নিষিদ্ধ সময় শেষ হতে';
    progressPercent = activeForbidden.progressPercent;
  } else if (prayerState.current) {
    isJummah = isFriday && prayerState.current.id === 'dhuhr';
    titleBn = isJummah ? 'জুমুআহ ওয়াক্ত' : `${prayerState.current.titleBn} ওয়াক্ত`;
    subtitleBn = `${prayerState.current.startFormatted} – ${prayerState.current.endFormatted}`;
    remainingFormattedBn = formatCountdownBn(prayerState.remainingMs);
    countdownCaptionBn = prayerState.countdownCaptionBn;
    progressPercent = prayerState.current.progressPercent;
  } else {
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

    titleBn = isJummah ? 'জুমুআহ শুরু হতে' : 'যোহর শুরু হতে';
    subtitleBn = `${isJummah ? 'জুমা' : 'যোহর'}: ${dhuhrStart} – ${dhuhrEnd}`;
    remainingFormattedBn = formatCountdownBn(prayerState.remainingMs);
    countdownCaptionBn = isJummah ? 'জুমুআহ শুরু হতে' : prayerState.countdownCaptionBn;
    progressPercent = Math.min(
      100,
      Math.max(0, Math.round((elapsedMs / totalMs) * 100))
    );
  }

  const toneColor = isForbidden
    ? 'var(--danger)'
    : isJummah
      ? JUMMAH_INK
      : 'var(--accent)';
  const subtitleColor = isJummah ? JUMMAH_INK_SOFT : 'var(--text-secondary)';
  const mutedColor = isJummah ? JUMMAH_INK_SOFT : 'var(--text-muted)';
  const countdownColor = isForbidden
    ? 'var(--danger)'
    : isJummah
      ? JUMMAH_SAFFRON
      : 'var(--accent)';
  const warningColor = isJummah ? JUMMAH_SAFFRON : 'var(--gold)';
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

  const ariaSummary = contextualNafl
    ? `${titleBn} — ${subtitleBn}, ${contextualNafl.labelBn} ${contextualNafl.startFormatted} – ${contextualNafl.endFormatted}, ${remainingFormattedBn} বাকি — পূর্ণ সময়সূচি দেখুন`
    : `${titleBn} — ${subtitleBn}, ${remainingFormattedBn} বাকি — পূর্ণ সময়সূচি দেখুন`;

  return (
    <button
      type="button"
      onClick={onOpenPrayerTimes}
      aria-label={ariaSummary}
      className="relative w-full text-left overflow-hidden rounded-xl px-4 py-3 sm:px-3.5 sm:py-2.5 space-y-2.5 sm:space-y-2 cursor-pointer group transition-opacity active:opacity-80"
      style={sectionStyle}
    >
      {/* Header Row */}
      <div className="relative z-10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 sm:gap-2.5 min-w-0">
          {(isForbidden || isJummah) && (
            <span
              className="w-9 h-9 sm:w-7 sm:h-7 rounded-full flex items-center justify-center shrink-0"
              style={{ backgroundColor: iconBg, color: iconColor }}
              aria-hidden="true"
            >
              {isForbidden ? (
                <Ban className="w-4 h-4 sm:w-3.5 sm:h-3.5" strokeWidth={2.2} />
              ) : (
                <JummahMark className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              )}
            </span>
          )}
          <div className="min-w-0">
            <p
              className="text-sm sm:text-[13px] font-semibold leading-snug truncate"
              style={{ color: toneColor }}
            >
              {titleBn}
            </p>
            <p
              className="text-[13px] sm:text-[11px] leading-snug truncate tabular-nums"
              style={{ color: subtitleColor }}
            >
              {subtitleBn}
            </p>
          </div>
        </div>

        <div className="text-right shrink-0">
          <p
            className="text-sm sm:text-xs font-semibold tabular-nums leading-snug tracking-tight"
            style={{ color: countdownColor }}
          >
            {remainingFormattedBn} বাকি
          </p>
          <p
            className="text-[11px] sm:text-[10px] leading-tight"
            style={{ color: mutedColor }}
          >
            {countdownCaptionBn}
          </p>
        </div>
      </div>

      {/* Gentle Pre-Makruh Warning (<= 15m before next forbidden window) */}
      {approachingForbidden && (
        <div
          className="relative z-10 flex items-center justify-between gap-2 text-xs sm:text-[11px] leading-snug"
          style={{ color: warningColor }}
        >
          <span className="inline-flex items-center gap-1.5 min-w-0 font-medium">
            <AlertTriangle className="w-3.5 h-3.5 sm:w-3 sm:h-3 shrink-0" />
            <span className="truncate">
              {approachingForbidden.window.titleBn} আর{' '}
              {toBanglaDigits(approachingForbidden.remainingMinutes)} মি. পরে
            </span>
          </span>
          <span className="shrink-0 tabular-nums opacity-85">
            {approachingForbidden.window.startFormatted}
          </span>
        </div>
      )}

      {/* Contextual Nafl Row (clean, no extra hairline above progress bar) */}
      {contextualNafl && (
        <div className="relative z-10 flex items-center justify-between gap-2 text-xs sm:text-[11px] leading-snug">
          <span
            className="inline-flex items-center gap-1.5 min-w-0 font-medium"
            style={{ color: subtitleColor }}
          >
            <span className="truncate">{contextualNafl.labelBn}</span>
            {contextualNafl.isActive && (
              <span
                className="inline-flex items-center gap-1 text-[10px] font-semibold shrink-0"
                style={{ color: toneColor }}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: toneColor }}
                  aria-hidden="true"
                />
                চলমান
              </span>
            )}
          </span>
          <span
            className="shrink-0 tabular-nums font-medium"
            style={{ color: contextualNafl.isActive ? toneColor : subtitleColor }}
          >
            {contextualNafl.startFormatted} – {contextualNafl.endFormatted}
          </span>
        </div>
      )}

      {/* Slim 3px Progress Bar at Bottom */}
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
    </button>
  );
}
