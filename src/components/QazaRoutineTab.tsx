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
import { PillButton, ProgressBar } from './ui';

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
        <div className="w-11 h-11 mx-auto rounded-full flex items-center justify-center bg-accent-soft text-accent">
          <Calculator className="w-5 h-5" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-sm font-semibold">কাজা নামাজ সেটআপ করুন</h2>
          <p className="text-xs leading-relaxed max-w-xs mx-auto text-secondary">
            বিগত ছুটে যাওয়া কাজা নামাজের হিসাব তৈরি করুন, তারপর প্রতিদিন এখান থেকেই সহজে আদায় চিহ্নিত করতে পারবেন।
          </p>
        </div>
        <PillButton onClick={onOpenQazaDetails} className="px-5 py-2.5">
          <Sparkles className="w-3.5 h-3.5" />
          <span>হিসাব সেটআপ করুন</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </PillButton>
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
      {/* Open Editorial Progress Summary */}
      <div className="space-y-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-2 flex-wrap min-w-0">
            <span className="text-[17px] sm:text-base font-bold tabular-nums">
              আজ {toBanglaDigits(summary.todayCompleted)}/{toBanglaDigits(summary.dailyTargetWaqt)} ওয়াক্ত
            </span>
            {summary.estimatedCompletionLabelBn && (
              <span className="inline-flex items-center gap-1 text-[13px] sm:text-[11px] text-muted">
                <CalendarClock className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                <span>{summary.estimatedCompletionLabelBn}</span>
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onOpenQazaDetails}
            className="inline-flex items-center gap-0.5 min-h-[38px] sm:min-h-0 py-1 sm:py-0 text-sm sm:text-xs font-medium shrink-0 cursor-pointer transition-opacity active:opacity-70 text-accent"
          >
            <span>বিস্তারিত</span>
            <ChevronRight className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
          </button>
        </div>

        <div className="space-y-1.5">
          <ProgressBar value={summary.todayGoalPercent} />
          <div className="flex items-center justify-between text-[13px] sm:text-[11px] text-muted">
            <span>বাকি: {toBanglaDigits(summary.totalRemainingWaqt)} ওয়াক্ত</span>
            <span>মোট অগ্রগতি: {toBanglaDigits(summary.progressPercent)}%</span>
          </div>
        </div>

        <div className="flex items-center gap-2 pt-1">
          <PillButton
            variant="primary"
            disabled={summary.totalRemainingWaqt === 0}
            onClick={() => void handleCompleteFullDay()}
          >
            <CheckCheck className="w-3.5 h-3.5 shrink-0" />
            <span>১ দিনের কাজা সম্পন্ন</span>
          </PillButton>
          <PillButton variant="subtle" onClick={() => setAddMissedOpen(true)}>
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>কাজা যোগ</span>
          </PillButton>
        </div>
      </div>

      {/* Editorial Hairline List for Active Waqts */}
      <div>
        {summary.activeWaqts.map((w) => {
          const rem = profile.remainingCounts[w.key] ?? 0;
          const doneToday = todayByWaqt[w.key] ?? 0;
          const disabled = rem <= 0;

          return (
            <div
              key={w.key}
              className="py-3.5 sm:py-3 flex items-center justify-between gap-3 sukoon-divider-top"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-base sm:text-[15px] font-semibold leading-snug">
                    {w.labelBn}
                  </span>
                  <span className="text-[13px] sm:text-[11px] text-muted">
                    {toBanglaDigits(w.rakat)} রাকাত
                  </span>
                  {doneToday > 0 && (
                    <span className="inline-flex items-center gap-0.5 px-2 py-0.5 sm:px-1.5 rounded-full text-xs sm:text-[10px] font-semibold tabular-nums bg-accent-soft text-accent">
                      <Check className="w-3 h-3 sm:w-2.5 sm:h-2.5 stroke-[3]" />
                      +{toBanglaDigits(doneToday)}
                    </span>
                  )}
                </div>
                <div className="text-sm sm:text-xs tabular-nums mt-0.5 text-secondary">
                  {toBanglaDigits(rem)} ওয়াক্ত বাকি
                </div>
              </div>

              <div className="flex items-center gap-2 sm:gap-1.5 shrink-0">
                {doneToday > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleUndoWaqt(w.key)}
                    title={`${w.labelBn} আজকের ১ ওয়াক্ত ফিরিয়ে আনুন`}
                    aria-label={`${w.labelBn} আজকের ১ ওয়াক্ত ফিরিয়ে আনুন`}
                    className="w-10 h-10 sm:w-8 sm:h-8 rounded-full flex items-center justify-center cursor-pointer transition-opacity active:opacity-70 bg-surface text-secondary"
                  >
                    <RotateCcw className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  </button>
                )}
                <PillButton
                  variant={disabled ? 'subtle' : 'soft'}
                  size="sm"
                  disabled={disabled}
                  onClick={() => void handleCompleteWaqt(w.key)}
                  className="active:scale-95"
                >
                  আদায় (-১)
                </PillButton>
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
