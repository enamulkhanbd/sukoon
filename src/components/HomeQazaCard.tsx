import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowRight,
  CalendarClock,
  Check,
  ChevronRight,
  Sparkles,
  X,
} from 'lucide-react';
import { db, updateQazaSettings } from '../db/database';
import { toBanglaDigits } from '../utils/formatters';
import { computeQazaSummary } from '../utils/qaza';

interface HomeQazaCardProps {
  todayKey: string;
  onOpenQazaSetup: () => void;
  onOpenQazaRoutine: () => void;
}

export function HomeQazaCard({
  todayKey,
  onOpenQazaSetup,
  onOpenQazaRoutine,
}: HomeQazaCardProps) {
  const profile = useLiveQuery(() => db.qazaProfile.get('default'), []);
  const todayHistory = useLiveQuery(
    () => db.readingHistory.get(todayKey),
    [todayKey]
  );

  const todayCompleted = todayHistory?.qazaCompletedCount ?? 0;

  const summary = useMemo(() => {
    if (!profile?.configured) return null;
    return computeQazaSummary(profile, todayCompleted);
  }, [profile, todayCompleted]);

  // Unconfigured state: calm dismissible setup CTA
  if (!profile?.configured) {
    if (profile?.setupDismissedOnHome) {
      return null;
    }

    return (
      <section className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">কাজা নামাজ</h2>
          <button
            type="button"
            onClick={() => void updateQazaSettings({ setupDismissedOnHome: true })}
            aria-label="লুকান"
            className="w-7 h-7 rounded-full flex items-center justify-center cursor-pointer transition-opacity active:opacity-70"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="space-y-2">
          <p
            className="text-xs leading-relaxed"
            style={{ color: 'var(--text-secondary)' }}
          >
            ৫ ওয়াক্ত ফরজ ও বিতর কাজা নামাজের হিসাব রাখুন এবং প্রতিদিন একটু একটু করে আদায় করুন।
          </p>
          <button
            type="button"
            onClick={onOpenQazaSetup}
            className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition-opacity active:opacity-75"
            style={{ color: 'var(--accent)' }}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>হিসাব সেটআপ করুন</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>
    );
  }

  if (!summary) return null;

  const allCleared = summary.totalRemainingWaqt === 0;

  // Configured state: pure plain editorial progress & statistics (zero card box)
  return (
    <section
      role="button"
      tabIndex={0}
      aria-label="কাজা নামাজ — রুটিনে আদায় করুন"
      onClick={onOpenQazaRoutine}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpenQazaRoutine();
        }
      }}
      className="space-y-2.5 cursor-pointer group transition-opacity active:opacity-75"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-sm font-semibold">কাজা নামাজ</h2>
          {summary.todayCompleted > 0 && (
            <span
              className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full tabular-nums"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent)',
              }}
            >
              <Check className="w-3 h-3 stroke-[2.5]" />
              আজ {toBanglaDigits(summary.todayCompleted)}/{toBanglaDigits(summary.dailyTargetWaqt)}
            </span>
          )}
        </div>
        <ChevronRight
          className="w-4 h-4 shrink-0 transition-transform group-hover:translate-x-0.5"
          style={{ color: 'var(--text-muted)' }}
        />
      </div>

      <div className="space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          {allCleared ? (
            <div className="text-xs font-semibold" style={{ color: 'var(--accent)' }}>
              মাশাআল্লাহ! সব কাজা আদায় সম্পন্ন হয়েছে
            </div>
          ) : (
            <div className="flex items-baseline gap-2 flex-wrap min-w-0">
              <span className="text-[15px] font-bold tabular-nums">
                {toBanglaDigits(summary.totalRemainingWaqt)} ওয়াক্ত বাকি
              </span>
              {summary.estimatedCompletionLabelBn && (
                <span
                  className="inline-flex items-center gap-1 text-[11px]"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <CalendarClock className="w-3 h-3 shrink-0" />
                  <span>{summary.estimatedCompletionLabelBn}</span>
                </span>
              )}
            </div>
          )}
          <span
            className="text-xs font-semibold tabular-nums shrink-0"
            style={{ color: 'var(--accent)' }}
          >
            {toBanglaDigits(summary.progressPercent)}%
          </span>
        </div>

        <div className="space-y-1.5">
          <div
            className="h-[3px] w-full rounded-full overflow-hidden"
            style={{
              backgroundColor:
                'color-mix(in srgb, var(--text-primary) 10%, transparent)',
            }}
          >
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${summary.todayGoalPercent}%`,
                backgroundColor: 'var(--accent)',
              }}
            />
          </div>
          <div
            className="flex items-center justify-between text-[11px]"
            style={{ color: 'var(--text-muted)' }}
          >
            <span>
              আজকের লক্ষ্য: {toBanglaDigits(summary.todayCompleted)}/{toBanglaDigits(summary.dailyTargetWaqt)} ওয়াক্ত • মোট আদায় {toBanglaDigits(summary.totalCompletedWaqt)}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
