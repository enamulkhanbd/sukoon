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
import { ProgressBar } from './ui';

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
      <section className="space-y-3 sm:space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base sm:text-sm font-semibold">কাজা নামাজ</h2>
          <button
            type="button"
            onClick={() => void updateQazaSettings({ setupDismissedOnHome: true })}
            aria-label="লুকান"
            className="w-10 h-10 sm:w-7 sm:h-7 rounded-full flex items-center justify-center cursor-pointer transition-opacity active:opacity-70 text-muted -mr-1.5 sm:mr-0"
          >
            <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
          </button>
        </div>
        <div className="space-y-2">
          <p className="text-sm sm:text-xs leading-relaxed text-secondary">
            ৫ ওয়াক্ত ফরজ ও বিতর কাজা নামাজের হিসাব রাখুন এবং প্রতিদিন একটু একটু করে আদায় করুন।
          </p>
          <button
            type="button"
            onClick={onOpenQazaSetup}
            className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-0 py-1.5 sm:py-0 text-sm sm:text-xs font-semibold cursor-pointer transition-opacity active:opacity-75 text-accent"
          >
            <Sparkles className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            <span>হিসাব সেটআপ করুন</span>
            <ArrowRight className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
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
          <h2 className="text-base sm:text-sm font-semibold">কাজা নামাজ</h2>
          {summary.todayCompleted > 0 && (
            <span className="inline-flex items-center gap-1 text-xs sm:text-[11px] font-medium px-2.5 py-0.5 sm:px-2 rounded-full tabular-nums bg-accent-soft text-accent">
              <Check className="w-3 h-3 stroke-[2.5]" />
              আজ {toBanglaDigits(summary.todayCompleted)}/{toBanglaDigits(summary.dailyTargetWaqt)}
            </span>
          )}
        </div>
        <ChevronRight className="w-4 h-4 shrink-0 transition-transform group-hover:translate-x-0.5 text-muted" />
      </div>

      <div className="space-y-2.5 sm:space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          {allCleared ? (
            <div className="text-sm sm:text-xs font-semibold text-accent">
              মাশাআল্লাহ! সব কাজা আদায় সম্পন্ন হয়েছে
            </div>
          ) : (
            <div className="flex items-baseline gap-2 flex-wrap min-w-0">
              <span className="text-base sm:text-[15px] font-bold tabular-nums">
                {toBanglaDigits(summary.totalRemainingWaqt)} ওয়াক্ত বাকি
              </span>
              {summary.estimatedCompletionLabelBn && (
                <span className="inline-flex items-center gap-1 text-[13px] sm:text-[11px] text-muted">
                  <CalendarClock className="w-3.5 h-3.5 sm:w-3 sm:h-3 shrink-0" />
                  <span>{summary.estimatedCompletionLabelBn}</span>
                </span>
              )}
            </div>
          )}
          <span className="text-sm sm:text-xs font-semibold tabular-nums shrink-0 text-accent">
            {toBanglaDigits(summary.progressPercent)}%
          </span>
        </div>

        <div className="space-y-1.5">
          <ProgressBar value={summary.todayGoalPercent} />
          <div className="flex items-center justify-between text-[13px] sm:text-[11px] text-muted">
            <span>
              আজকের লক্ষ্য: {toBanglaDigits(summary.todayCompleted)}/{toBanglaDigits(summary.dailyTargetWaqt)} ওয়াক্ত • মোট আদায় {toBanglaDigits(summary.totalCompletedWaqt)}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
