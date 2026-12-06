import { Ban } from 'lucide-react';
import { useLiveSecondNow } from '../hooks/useLiveSecondNow';
import {
  getActiveForbiddenPrayerWindow,
  type DailyWaqtTimes,
} from '../utils/islamicTime';

interface ForbiddenPrayerNoticeProps {
  now: Date;
  todayWaqts: DailyWaqtTimes;
  timeFormat: '12h' | '24h';
  timeZone?: string;
}

/**
 * Tiny, auto-hiding Home notice shown strictly during the 3 forbidden (makruh)
 * prayer windows: Sunrise (+15m), Zawal (-6m before Dhuhr), and Sunset (-15m before Maghrib).
 * Renders nothing outside those windows.
 */
export function ForbiddenPrayerNotice({
  now,
  todayWaqts,
  timeFormat,
  timeZone,
}: ForbiddenPrayerNoticeProps) {
  const baseActive = getActiveForbiddenPrayerWindow(
    now,
    todayWaqts,
    timeFormat,
    timeZone
  );

  const liveNow = useLiveSecondNow(Boolean(baseActive), now);

  const active =
    baseActive && liveNow.getTime() !== now.getTime()
      ? getActiveForbiddenPrayerWindow(liveNow, todayWaqts, timeFormat, timeZone)
      : baseActive;

  if (!active) return null;

  const { window: activeWindow, remainingFormattedBn, progressPercent } = active;

  return (
    <section
      role="status"
      aria-live="polite"
      aria-label={`এখন নামাজ পড়া যাবে না — ${activeWindow.titleBn}, ${activeWindow.startFormatted} থেকে ${activeWindow.endFormatted}`}
      className="rounded-xl px-3.5 py-2.5 space-y-2"
      style={{
        backgroundColor: 'var(--danger-soft)',
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className="w-7 h-7 rounded-full flex items-center justify-center shrink-0"
            style={{
              backgroundColor:
                'color-mix(in srgb, var(--danger) 14%, transparent)',
              color: 'var(--danger)',
            }}
            aria-hidden="true"
          >
            <Ban className="w-3.5 h-3.5" strokeWidth={2.2} />
          </span>
          <div className="min-w-0">
            <p
              className="text-xs sm:text-[13px] font-semibold leading-snug truncate"
              style={{ color: 'var(--danger)' }}
            >
              এখন নামাজ পড়া যাবে না
            </p>
            <p
              className="text-[11px] leading-snug truncate tabular-nums"
              style={{ color: 'var(--text-secondary)' }}
            >
              {activeWindow.titleBn} • {activeWindow.startFormatted} –{' '}
              {activeWindow.endFormatted}
            </p>
          </div>
        </div>

        <span
          className="text-xs font-semibold tabular-nums shrink-0 tracking-tight"
          style={{ color: 'var(--danger)' }}
        >
          {remainingFormattedBn} বাকি
        </span>
      </div>

      <div
        className="h-[3px] w-full rounded-full overflow-hidden"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--danger) 16%, transparent)',
        }}
        aria-hidden="true"
      >
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{
            width: `${progressPercent}%`,
            backgroundColor: 'var(--danger)',
          }}
        />
      </div>
    </section>
  );
}
