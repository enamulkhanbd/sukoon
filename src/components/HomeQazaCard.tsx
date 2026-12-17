import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowRight,
  Check,
  ChevronRight,
  Sparkles,
} from 'lucide-react';
import { db } from '../db/database';
import { toBanglaDigits } from '../utils/formatters';
import { computeQazaSummary } from '../utils/qaza';
import { Badge, ProgressBar } from './ui';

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
  const profile = useLiveQuery(
    () => db.qazaProfile.get('default').then((r) => r ?? null),
    []
  );
  const todayHistory = useLiveQuery(
    () => db.readingHistory.get(todayKey),
    [todayKey]
  );

  const todayCompleted = todayHistory?.qazaCompletedCount ?? 0;

  const summary = useMemo(() => {
    if (!profile?.configured) return null;
    return computeQazaSummary(profile, todayCompleted);
  }, [profile, todayCompleted]);

  // Avoid flashing the setup CTA while IndexedDB is still resolving
  if (profile === undefined) {
    return null;
  }

  // Unconfigured state: calm setup CTA
  if (!profile?.configured) {
    return (
      <section className="space-y-3 sm:space-y-2.5">
        <h2 className="text-base sm:text-sm font-semibold">কাজা নামাজ</h2>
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
  const goalDone = summary.todayCompleted >= summary.dailyTargetWaqt;

  // Configured state: today's count only; totals live on the Qaza routine tab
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
      className="space-y-3 sm:space-y-2.5 cursor-pointer group transition-opacity active:opacity-75"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-base sm:text-sm font-semibold">কাজা নামাজ</h2>
          {goalDone && (
            <Badge variant="accent">
              <Check className="w-3 h-3 stroke-[2.5]" />
              আজকের লক্ষ্য পূরণ
            </Badge>
          )}
        </div>
        <ChevronRight className="w-4 h-4 shrink-0 transition-transform group-hover:translate-x-0.5 text-muted" />
      </div>

      {allCleared && summary.todayCompleted === 0 ? (
        <div className="text-sm sm:text-xs font-semibold text-accent">
          মাশাআল্লাহ! সব কাজা আদায় সম্পন্ন হয়েছে
        </div>
      ) : (
        <div className="space-y-2.5 sm:space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-base sm:text-[15px] font-bold tabular-nums">
              আজ {toBanglaDigits(summary.todayCompleted)}/{toBanglaDigits(summary.dailyTargetWaqt)} ওয়াক্ত আদায়
            </span>
            <span className="text-sm sm:text-xs font-semibold tabular-nums shrink-0 text-accent">
              {toBanglaDigits(summary.todayGoalPercent)}%
            </span>
          </div>
          <ProgressBar value={summary.todayGoalPercent} />
          <p className="text-[13px] sm:text-[11px] text-muted">
            আজকের গণনা মাগরিব থেকে মাগরিব পর্যন্ত
          </p>
        </div>
      )}
    </section>
  );
}
