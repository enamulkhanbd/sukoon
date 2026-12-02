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
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">কাজা নামাজ</h2>
        <div
          className="rounded-2xl p-4 border relative"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <button
            type="button"
            onClick={() => void updateQazaSettings({ setupDismissedOnHome: true })}
            aria-label="কার্ড লুকান"
            className="absolute top-3 right-3 w-7 h-7 rounded-full flex items-center justify-center cursor-pointer transition-opacity active:opacity-70"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="w-3.5 h-3.5" />
          </button>
          <div className="space-y-1.5 pr-6">
            <div
              className="inline-flex items-center gap-1.5 text-[11px] font-semibold"
              style={{ color: 'var(--accent)' }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>কাজায়ে উমরী ও দৈনিক ট্র্যাকার</span>
            </div>
            <h3 className="text-sm font-semibold">কাজা নামাজের হিসাব শুরু করুন</h3>
            <p
              className="text-xs leading-relaxed"
              style={{ color: 'var(--text-secondary)' }}
            >
              ৫ ওয়াক্ত ফরজ ও বিতর কাজা নামাজের হিসাব রাখুন এবং প্রতিদিন একটু একটু করে আদায় করুন।
            </p>
          </div>
          <div className="pt-3">
            <button
              type="button"
              onClick={onOpenQazaSetup}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold cursor-pointer transition-opacity active:opacity-85"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-text)',
              }}
            >
              <span>হিসাব সেটআপ করুন</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>
    );
  }

  if (!summary) return null;

  const allCleared = summary.totalRemainingWaqt === 0;

  // Configured state: pure calm read-only progress & statistics card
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
      className="space-y-2.5 cursor-pointer group transition-opacity active:opacity-80"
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

      <div
        className="rounded-2xl p-4 space-y-2.5"
        style={{
          backgroundColor: 'var(--bg-surface)',
        }}
      >
        {/* Top Row: Remaining + ETA + Overall % */}
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            {allCleared ? (
              <div className="text-sm font-semibold" style={{ color: 'var(--accent)' }}>
                মাশাআল্লাহ! সব কাজা আদায় সম্পন্ন হয়েছে
              </div>
            ) : (
              <div className="flex items-baseline gap-2 flex-wrap">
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
            <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              মোট আদায়:{' '}
              <strong className="tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {toBanglaDigits(summary.totalCompletedWaqt)} ওয়াক্ত
              </strong>{' '}
              ({toBanglaDigits(summary.progressPercent)}%)
            </div>
          </div>

          <span
            className="text-xs font-semibold tabular-nums shrink-0"
            style={{ color: 'var(--accent)' }}
          >
            {toBanglaDigits(summary.progressPercent)}%
          </span>
        </div>

        {/* Today's Goal Progress Bar */}
        <div className="space-y-1.5 pt-0.5">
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
              আজকের লক্ষ্য: {toBanglaDigits(summary.todayCompleted)}/{toBanglaDigits(summary.dailyTargetWaqt)} ওয়াক্ত
            </span>
            <span style={{ color: 'var(--accent)' }}>রুটিনে আদায় করুন</span>
          </div>
        </div>
      </div>
    </section>
  );
}
