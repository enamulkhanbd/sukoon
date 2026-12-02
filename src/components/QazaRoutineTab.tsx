import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowRight,
  Calculator,
  CalendarClock,
  Check,
  CheckCheck,
  ChevronRight,
  Plus,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import {
  completeFullDayQaza,
  completeQazaWaqt,
  db,
  undoFullDayQaza,
  undoQazaWaqtCompletion,
} from '../db/database';
import { toBanglaDigits } from '../utils/formatters';
import {
  QAZA_WAQT_MAP,
  computeQazaSummary,
  type QazaWaqtKey,
} from '../utils/qaza';
import { QazaAddMissedSheet } from './QazaAddMissedSheet';
import { useToast } from './ToastProvider';

interface QazaRoutineTabProps {
  todayKey: string;
  onOpenQazaDetails: () => void;
}

export function QazaRoutineTab({
  todayKey,
  onOpenQazaDetails,
}: QazaRoutineTabProps) {
  const toast = useToast();
  const [addMissedOpen, setAddMissedOpen] = useState(false);

  const profile = useLiveQuery(() => db.qazaProfile.get('default'), []);
  const todayHistory = useLiveQuery(
    () => db.readingHistory.get(todayKey),
    [todayKey]
  );

  const todayCompleted = todayHistory?.qazaCompletedCount ?? 0;
  const todayByWaqt = todayHistory?.qazaByWaqt ?? {};

  const summary = useMemo(() => {
    if (!profile?.configured) return null;
    return computeQazaSummary(profile, todayCompleted);
  }, [profile, todayCompleted]);

  if (!profile?.configured || !summary) {
    return (
      <div className="py-6 text-center space-y-4">
        <div
          className="w-11 h-11 mx-auto rounded-full flex items-center justify-center"
          style={{
            backgroundColor: 'var(--accent-soft)',
            color: 'var(--accent)',
          }}
        >
          <Calculator className="w-5 h-5" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-sm font-semibold">কাজা নামাজ সেটআপ করুন</h2>
          <p
            className="text-xs leading-relaxed max-w-xs mx-auto"
            style={{ color: 'var(--text-secondary)' }}
          >
            বিগত ছুটে যাওয়া কাজা নামাজের হিসাব তৈরি করুন, তারপর প্রতিদিন এখান থেকেই সহজে আদায় চিহ্নিত করতে পারবেন।
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenQazaDetails}
          className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full text-xs font-semibold cursor-pointer transition-opacity active:opacity-85"
          style={{
            backgroundColor: 'var(--accent)',
            color: 'var(--accent-text)',
          }}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>হিসাব সেটআপ করুন</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  const handleCompleteWaqt = async (waqt: QazaWaqtKey) => {
    const res = await completeQazaWaqt(waqt, 1, todayKey);
    if (res.applied <= 0) return;
    const label = QAZA_WAQT_MAP[waqt].labelBn;
    toast.showToast(`${label} কাজা আদায় হয়েছে (-১)`, {
      variant: 'success',
      durationMs: 5000,
      action: {
        label: 'ফিরিয়ে আনুন',
        onClick: () => {
          void undoQazaWaqtCompletion(waqt, res.applied, todayKey);
        },
      },
    });
  };

  const handleUndoWaqt = async (waqt: QazaWaqtKey) => {
    await undoQazaWaqtCompletion(waqt, 1, todayKey);
    const label = QAZA_WAQT_MAP[waqt].labelBn;
    toast.info(`${label} কাজা ১ ওয়াক্ত ফিরিয়ে আনা হয়েছে`);
  };

  const handleCompleteFullDay = async () => {
    const res = await completeFullDayQaza(todayKey);
    if (res.appliedTotal <= 0) {
      toast.info('বাকি কোনো কাজা ওয়াক্ত নেই');
      return;
    }
    toast.showToast(
      `১ দিনের কাজা (${toBanglaDigits(res.appliedTotal)} ওয়াক্ত) আদায় হয়েছে`,
      {
        variant: 'success',
        durationMs: 5500,
        action: {
          label: 'ফিরিয়ে আনুন',
          onClick: () => {
            void undoFullDayQaza(res.appliedDeltas, todayKey);
          },
        },
      }
    );
  };

  return (
    <div className="space-y-4">
      {/* Open Editorial Progress Summary (Zero Outer Box) */}
      <div className="space-y-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-2 flex-wrap min-w-0">
            <span className="text-base font-bold tabular-nums">
              আজ {toBanglaDigits(summary.todayCompleted)}/{toBanglaDigits(summary.dailyTargetWaqt)} ওয়াক্ত
            </span>
            {summary.estimatedCompletionLabelBn && (
              <span
                className="inline-flex items-center gap-1 text-[11px]"
                style={{ color: 'var(--text-muted)' }}
              >
                <CalendarClock className="w-3 h-3" />
                <span>{summary.estimatedCompletionLabelBn}</span>
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onOpenQazaDetails}
            className="inline-flex items-center gap-0.5 text-xs font-medium shrink-0 cursor-pointer transition-opacity active:opacity-70"
            style={{ color: 'var(--accent)' }}
          >
            <span>বিস্তারিত</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Ultra-Slim Progress Bar */}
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
            <span>বাকি: {toBanglaDigits(summary.totalRemainingWaqt)} ওয়াক্ত</span>
            <span>মোট অগ্রগতি: {toBanglaDigits(summary.progressPercent)}%</span>
          </div>
        </div>

        {/* Light Action Pills */}
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            disabled={summary.totalRemainingWaqt === 0}
            onClick={() => void handleCompleteFullDay()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold cursor-pointer transition-opacity active:opacity-85 disabled:opacity-45"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-text)',
            }}
          >
            <CheckCheck className="w-3.5 h-3.5 shrink-0" />
            <span>১ দিনের কাজা সম্পন্ন</span>
          </button>
          <button
            type="button"
            onClick={() => setAddMissedOpen(true)}
            className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full text-xs font-medium cursor-pointer transition-opacity active:opacity-75"
            style={{
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-secondary)',
            }}
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>কাজা যোগ</span>
          </button>
        </div>
      </div>

      {/* Editorial Hairline List for Active Waqts (Matches Regular Routines) */}
      <div>
        {summary.activeWaqts.map((w) => {
          const rem = profile.remainingCounts[w.key] ?? 0;
          const doneToday = todayByWaqt[w.key] ?? 0;
          const disabled = rem <= 0;

          return (
            <div
              key={w.key}
              className="py-3 flex items-center justify-between gap-3"
              style={{
                borderTop:
                  '1px solid color-mix(in srgb, var(--border-subtle) 65%, transparent)',
              }}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-[15px] font-semibold leading-snug">
                    {w.labelBn}
                  </span>
                  <span
                    className="text-[11px]"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {toBanglaDigits(w.rakat)} রাকাত
                  </span>
                  {doneToday > 0 && (
                    <span
                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-semibold tabular-nums"
                      style={{
                        backgroundColor: 'var(--accent-soft)',
                        color: 'var(--accent)',
                      }}
                    >
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                      +{toBanglaDigits(doneToday)}
                    </span>
                  )}
                </div>
                <div
                  className="text-xs tabular-nums mt-0.5"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {toBanglaDigits(rem)} ওয়াক্ত বাকি
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {doneToday > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleUndoWaqt(w.key)}
                    title={`${w.labelBn} আজকের ১ ওয়াক্ত ফিরিয়ে আনুন`}
                    aria-label={`${w.labelBn} আজকের ১ ওয়াক্ত ফিরিয়ে আনুন`}
                    className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-opacity active:opacity-70"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => void handleCompleteWaqt(w.key)}
                  className="px-3.5 py-1.5 rounded-full text-xs font-semibold shrink-0 cursor-pointer transition-all active:scale-95 disabled:opacity-40 disabled:cursor-default"
                  style={{
                    backgroundColor: disabled
                      ? 'var(--bg-surface)'
                      : 'var(--accent-soft)',
                    color: disabled ? 'var(--text-muted)' : 'var(--accent)',
                  }}
                >
                  আদায় (-১)
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <QazaAddMissedSheet
        open={addMissedOpen}
        includeWitr={profile.includeWitr}
        includeFajrSunnat={profile.includeFajrSunnat === true}
        onClose={() => setAddMissedOpen(false)}
      />
    </div>
  );
}
