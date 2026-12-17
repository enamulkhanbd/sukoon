import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BookOpen,
  Calculator,
  CalendarClock,
  Check,
  CheckCheck,
  ChevronRight,
  Edit3,
  History,
  Info,
  Plus,
  RotateCcw,
  Settings2,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  completeFullDayQaza,
  completeQazaWaqt,
  db,
  resetQazaProfile,
  undoFullDayQaza,
  undoQazaWaqtCompletion,
  updateQazaSettings,
  type Settings,
} from '../db/database';
import { useIslamicClock } from '../hooks/useIslamicClock';
import { toBanglaDigits } from '../utils/formatters';
import {
  QAZA_WAQT_MAP,
  computeQazaSummary,
  type QazaWaqtKey,
} from '../utils/qaza';
import { MONTH_SHORT_BN } from '../utils/stats';
import { TopBar } from './NavigationChrome';
import { QazaAddMissedSheet } from './QazaAddMissedSheet';
import { QazaSetupSheet } from './QazaSetupSheet';
import { useToast } from './ToastProvider';
import { Badge, Button, ConfirmDialog, IconButton, ListRow, PillButton, ProgressBar, Section } from './ui';

interface QazaViewProps {
  settings: Settings;
  onBack: () => void;
  onOpenQazaRoutine: () => void;
}

function formatHistoryDateBn(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  const monthIdx = Number.parseInt(parts[1], 10) - 1;
  const day = Number.parseInt(parts[2], 10);
  const monthLabel = MONTH_SHORT_BN[monthIdx] ?? parts[1];
  return `${toBanglaDigits(day)} ${monthLabel}`;
}

export function QazaView({ settings, onBack }: QazaViewProps) {
  const toast = useToast();
  const clock = useIslamicClock(settings);
  const todayKey = clock.islamicDayKey;

  const [setupOpen, setSetupOpen] = useState(false);
  const [addMissedOpen, setAddMissedOpen] = useState(false);
  const [fiqhInfoOpen, setFiqhInfoOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  useEffect(() => {
    if (!fiqhInfoOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setFiqhInfoOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [fiqhInfoOpen]);

  const profile = useLiveQuery(
    () => db.qazaProfile.get('default').then((r) => r ?? null),
    []
  );
  const allHistory = useLiveQuery(() => db.readingHistory.toArray(), []);

  const todayHistory = useMemo(
    () => allHistory?.find((h) => h.date === todayKey),
    [allHistory, todayKey]
  );

  const recentQazaLogs = useMemo(() => {
    if (!allHistory) return [];
    return allHistory
      .filter((h) => (h.qazaCompletedCount ?? 0) > 0)
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 14);
  }, [allHistory]);

  const todayCompleted = todayHistory?.qazaCompletedCount ?? 0;
  const todayByWaqt = todayHistory?.qazaByWaqt ?? {};

  const summary = useMemo(() => {
    if (!profile?.configured) return null;
    return computeQazaSummary(profile, todayCompleted);
  }, [profile, todayCompleted]);

  const handleCompleteWaqt = async (waqt: QazaWaqtKey) => {
    const res = await completeQazaWaqt(waqt, 1, todayKey);
    if (res.applied <= 0) return;
    const label = QAZA_WAQT_MAP[waqt].labelBn;
    const remAfter = res.profile?.remainingCounts[waqt] ?? 0;
    toast.showToast(
      `${label} কাজা আদায় (-১) • বাকি ${toBanglaDigits(remAfter)}`,
      {
        variant: 'success',
        durationMs: 5000,
        action: {
          label: 'ফিরিয়ে আনুন',
          onClick: () => {
            void undoQazaWaqtCompletion(waqt, res.applied, todayKey);
          },
        },
      }
    );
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

  const handleReset = async () => {
    await resetQazaProfile(todayKey);
    setConfirmResetOpen(false);
    toast.info('কাজা নামাজের হিসাব রিসেট করা হয়েছে');
  };

  return (
    <div className="min-h-screen pb-14">
      <TopBar
        title="কাজা নামাজ"
        onBack={onBack}
        rightActions={
          <button
            type="button"
            onClick={() => setFiqhInfoOpen(true)}
            aria-label="কাজা নামাজের নিয়মাবলি"
            className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer transition-opacity active:opacity-70 text-secondary"
          >
            <Info className="w-4 h-4" />
          </button>
        }
      />

      <div className="max-w-2xl mx-auto px-5 pt-4 space-y-6">
        {profile === undefined ? null : !profile?.configured || !summary ? (
          /* Plain Open Editorial Welcome State */
          <div className="space-y-6 pt-4">
            <div className="text-center space-y-3">
              <div className="w-12 h-12 mx-auto rounded-full flex items-center justify-center bg-accent-soft text-accent">
                <Calculator className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-lg font-bold">কাজা নামাজের সহজ হিসাব</h1>
                <p className="text-xs leading-relaxed max-w-sm mx-auto text-secondary">
                  বিগত বছরের ছুটে যাওয়া ৫ ওয়াক্ত ফরজ ও বিতর নামাজের হিসাব তৈরি করুন, দৈনিক লক্ষ্য ঠিক করুন এবং কোনো চাপ ছাড়াই ধীরে ধীরে আদায় করুন।
                </p>
              </div>

              <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2.5">
                <PillButton
                  variant="primary"
                  onClick={() => setSetupOpen(true)}
                  className="w-full sm:w-auto px-6 py-2.5"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>কাজা হিসাব শুরু করুন</span>
                </PillButton>
                <PillButton
                  variant="subtle"
                  onClick={() => setAddMissedOpen(true)}
                  className="w-full sm:w-auto px-5 py-2.5 text-primary"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>শুধু আজকের মিস হওয়া যোগ করুন</span>
                </PillButton>
              </div>
            </div>

            {/* Plain Feature List */}
            <div className="pt-4 space-y-3 sukoon-divider-top">
              {[
                {
                  title: 'স্মার্ট ক্যালকুলেটর',
                  desc: 'বছর/বয়স, মিস % এবং নারীদের ওজর বাদ দিয়ে অটো হিসাব',
                },
                {
                  title: 'আনুমানিক শেষের তারিখ',
                  desc: 'দৈনিক লক্ষ্য অনুযায়ী শেষ হওয়ার রোডম্যাপ',
                },
                {
                  title: 'ক্লাউড ব্যাকআপ',
                  desc: 'জিমেইল সিঙ্কে আপনার হিসাব সবসময় নিরাপদ',
                },
              ].map((item) => (
                <div key={item.title} className="flex items-start gap-2.5">
                  <span className="w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 bg-accent" />
                  <div>
                    <div className="text-xs font-semibold">{item.title}</div>
                    <p className="text-[11px] leading-snug mt-0.5 text-muted">
                      {item.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          /* Configured Plain Editorial Dashboard */
          <>
            {/* 1. Open Progress & ETA Summary */}
            <section className="space-y-3 sm:space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <span className="text-[11px] font-medium text-muted">
                    মোট বাকি কাজা নামাজ
                  </span>
                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-bold tabular-nums">
                      {toBanglaDigits(summary.totalRemainingWaqt)} ওয়াক্ত
                    </span>
                    <span className="text-xs tabular-nums text-muted">
                      ({toBanglaDigits(summary.totalRemainingRakat)} রাকাত)
                    </span>
                  </div>
                </div>
                <span className="text-sm font-bold tabular-nums shrink-0 text-accent">
                  {summary.progressLabelBn}
                </span>
              </div>

              <div className="space-y-1.5">
                <ProgressBar value={summary.progressBarPercent} />
                <div className="flex items-center justify-between text-[11px] text-secondary">
                  <span>
                    এখন পর্যন্ত আদায়: <strong>{toBanglaDigits(summary.totalCompletedWaqt)}</strong> ওয়াক্ত
                  </span>
                  <span>
                    আজ আদায় <span className="text-muted">(মাগরিব থেকে)</span>: <strong>{toBanglaDigits(summary.todayCompleted)}/{toBanglaDigits(summary.dailyTargetWaqt)}</strong>
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-2 pt-0.5">
                <CalendarClock className="w-3.5 h-3.5 shrink-0 mt-0.5 text-accent" />
                {summary.totalRemainingWaqt === 0 ? (
                  <p className="text-xs font-medium text-accent">
                    আলহামদুলিল্লাহ! আপনার নির্ধারিত সব কাজা নামাজ আদায় সম্পন্ন হয়েছে।
                  </p>
                ) : (
                  <p className="text-[11px] leading-relaxed text-secondary">
                    প্রতিদিন{' '}
                    <strong className="text-primary">
                      {toBanglaDigits(summary.dailyTargetWaqt)} ওয়াক্ত
                    </strong>{' '}
                    পড়লে ইনশাআল্লাহ{' '}
                    <strong className="text-primary">
                      {summary.estimatedDurationLabelBn}
                    </strong>{' '}
                    সময়ে ({summary.estimatedCompletionLabelBn}) সম্পন্ন হবে।
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 pt-1 flex-wrap">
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
                  <span>নতুন কাজা যোগ</span>
                </PillButton>
              </div>
            </section>

            {/* 2. Per-Waqt Remaining Breakdown (Interactive 1-Tap Completion) */}
            <Section
              divided
              title="ওয়াক্ত অনুযায়ী বাকি হিসাব"
              rightAction={
                <span className="text-[13px] sm:text-[11px] text-muted">
                  ট্যাপ করে আদায় মার্ক করুন
                </span>
              }
            >
              <div>
                {summary.activeWaqts.map((w, idx) => {
                  const rem = profile.remainingCounts[w.key] ?? 0;
                  const doneToday = todayByWaqt[w.key] ?? 0;
                  const disabled = rem <= 0;

                  return (
                    <div
                      key={w.key}
                      className={`py-3.5 sm:py-3 flex items-center justify-between gap-3 ${
                        idx > 0 ? 'sukoon-divider-soft-top' : ''
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-base sm:text-[15px] font-semibold leading-snug">
                            {w.labelBn}
                          </span>
                          <span className="text-[13px] sm:text-[11px] text-muted">
                            {toBanglaDigits(w.rakat)} রাকাত
                          </span>
                          {doneToday > 0 && (
                            <Badge variant="accent" size="sm" className="gap-0.5 font-semibold">
                              <Check className="w-3 h-3 sm:w-2.5 sm:h-2.5 stroke-[3]" />
                              আজ +{toBanglaDigits(doneToday)}
                            </Badge>
                          )}
                        </div>
                        <div className="text-sm sm:text-xs tabular-nums mt-0.5 text-secondary">
                          {toBanglaDigits(rem)} ওয়াক্ত বাকি
                        </div>
                      </div>

                      <div className="flex items-center gap-2 sm:gap-1.5 shrink-0">
                        {doneToday > 0 && (
                          <IconButton
                            label={`${w.labelBn} আজকের ১ ওয়াক্ত ফিরিয়ে আনুন`}
                            onClick={() => void handleUndoWaqt(w.key)}
                          >
                            <RotateCcw className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                          </IconButton>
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
            </Section>

            {/* 3. Recent Daily Qaza Log */}
            <Section
              divided
              title={
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-secondary" />
                  <h2 className="text-base sm:text-sm font-semibold">সাম্প্রতিক আদায়ের লগ</h2>
                </div>
              }
            >
              {recentQazaLogs.length === 0 ? (
                <p className="py-2 text-sm sm:text-xs text-muted">
                  কাজা আদায় শুরু করলে এখানে প্রতিদিনের লগ দেখা যাবে।
                </p>
              ) : (
                <div>
                  {recentQazaLogs.map((log, idx) => {
                    const byWaqt = log.qazaByWaqt ?? {};
                    const chips = (
                      Object.entries(byWaqt) as Array<[QazaWaqtKey, number]>
                    ).filter(([, v]) => v > 0);
                    return (
                      <ListRow
                        key={log.date}
                        divided={idx > 0}
                        title={
                          log.date === todayKey
                            ? 'আজ'
                            : formatHistoryDateBn(log.date)
                        }
                        subtitle={
                          chips.length > 0
                            ? chips
                                .map(
                                  ([k, v]) =>
                                    `${QAZA_WAQT_MAP[k]?.shortLabelBn ?? k} ×${toBanglaDigits(v)}`
                                )
                                .join(' • ')
                            : undefined
                        }
                        trailing={
                          <span className="text-xs font-semibold tabular-nums text-accent">
                            {toBanglaDigits(log.qazaCompletedCount ?? 0)} ওয়াক্ত
                          </span>
                        }
                      />
                    );
                  })}
                </div>
              )}
            </Section>

            {/* 4. Plain Management & Settings List */}
            <Section divided title="হিসাব ও সেটিংস">
              <div>
                <ListRow
                  leading={<Settings2 className="w-4 h-4 text-accent" />}
                  title="দৈনিক লক্ষ্য"
                  trailing={
                    <div className="flex items-center gap-1">
                      {(() => {
                        const dayCount = summary.activeWaqts.length;
                        return [3, dayCount, dayCount * 2].map((val) => {
                          const active = profile.dailyTargetWaqt === val;
                          return (
                            <button
                              key={val}
                              type="button"
                              onClick={() =>
                                void updateQazaSettings({ dailyTargetWaqt: val })
                              }
                              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold tabular-nums cursor-pointer transition-colors ${
                                active
                                  ? 'bg-accent text-accent-text'
                                  : 'bg-surface text-secondary'
                              }`}
                            >
                              {toBanglaDigits(val)}/দিন
                            </button>
                          );
                        });
                      })()}
                    </div>
                  }
                />

                <ListRow
                  divided
                  leading={<Edit3 className="w-4 h-4 text-accent" />}
                  title="কাজা হিসাব এডিট করুন"
                  subtitle="বাকি সংখ্যা, বিতর বা পুনরায় ক্যালকুলেট"
                  trailing={<ChevronRight className="w-4 h-4 text-muted" />}
                  onClick={() => setSetupOpen(true)}
                />

                <ListRow
                  divided
                  leading={<BookOpen className="w-4 h-4 text-secondary" />}
                  title="কাজা নামাজের জরুরি মাসআলা"
                  subtitle="নিষিদ্ধ ৩ ওয়াক্ত ও প্রয়োজনীয় নিয়মাবলি"
                  trailing={<ChevronRight className="w-4 h-4 text-muted" />}
                  onClick={() => setFiqhInfoOpen(true)}
                />

                <ListRow
                  divided
                  danger
                  leading={<Trash2 className="w-4 h-4 text-danger" />}
                  title="কাজা হিসাব মুছে ফেলুন"
                  subtitle="বর্তমান হিসাব মুছে একদম নতুন করে শুরু করুন"
                  trailing={<ChevronRight className="w-4 h-4 text-muted" />}
                  onClick={() => setConfirmResetOpen(true)}
                />
              </div>
            </Section>
          </>
        )}
      </div>

      {/* Sheets */}
      <QazaSetupSheet
        open={setupOpen}
        existingProfile={profile}
        onClose={() => setSetupOpen(false)}
      />

      <QazaAddMissedSheet
        open={addMissedOpen}
        includeWitr={profile?.includeWitr ?? true}
        includeFajrSunnat={profile?.includeFajrSunnat === true}
        onClose={() => setAddMissedOpen(false)}
      />

      {/* Fiqh Quick Reference Modal */}
      {fiqhInfoOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4"
          style={{ backgroundColor: 'var(--backdrop-scrim)' }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setFiqhInfoOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="কাজা নামাজের জরুরি মাসআলা"
            className="w-full max-w-md rounded-3xl p-5 space-y-3.5 shadow-2xl border border-subtle bg-elevated"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base sm:text-sm font-bold">কাজা নামাজের জরুরি মাসআলা</h3>
              <IconButton label="বন্ধ করুন" onClick={() => setFiqhInfoOpen(false)}>
                <X className="w-4 h-4" />
              </IconButton>
            </div>
            <ul className="space-y-2.5 text-sm sm:text-xs leading-relaxed list-disc pl-4 text-secondary">
              <li>
                <strong className="text-primary">কোন নামাজের কাজা হয়:</strong>{' '}
                শুধু ৫ ওয়াক্ত ফরজ (ফজর ২, জোহর ৪, আসর ৪, মাগরিব ৩, এশা ৪) এবং হানাফি মাজহাব অনুযায়ী ওয়াজিব বিতর (৩ রাকাত) নামাজের কাজা আদায় করতে হয়। সুন্নত ও নফলের কাজা নেই।
              </li>
              <li>
                <strong className="text-primary">কখন পড়া যাবে না:</strong>{' '}
                নিষিদ্ধ ৩ ওয়াক্ত—(১) সূর্যোদয়ের সময়, (২) ঠিক দুপুর (যাওয়াল), এবং (৩) সূর্যাস্তের সময়—কাজা নামাজ পড়া যাবে না। এছাড়া দিনের যেকোনো সময় পড়া যাবে।
              </li>
              <li>
                <strong className="text-primary">সফরের কাজা:</strong>{' '}
                সফরে ছুটে যাওয়া ৪ রাকাত ফরজ নামাজ কাজা করার সময় ২ রাকাত (কসর) পড়তে হয়।
              </li>
              <li>
                <strong className="text-primary">নিয়ত ও তাওবা:</strong>{' '}
                অতীতের অবহেলার জন্য আন্তরিক তাওবা করে প্রতিদিন অল্প অল্প করে আদায় চালিয়ে যান—ইনশাআল্লাহ আল্লাহ সহজ করে দেবেন।
              </li>
            </ul>
            <Button
              variant="primary"
              size="lg"
              shape="compact"
              fullWidth
              onClick={() => setFiqhInfoOpen(false)}
            >
              বুঝেছি
            </Button>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmDialog
        open={confirmResetOpen}
        title="কাজা হিসাব মুছে ফেলবেন?"
        description="এতে আপনার বর্তমান বাকি কাজা নামাজের হিসাব ও সেটআপ মুছে যাবে এবং চাইলে আবার নতুন করে সেটআপ করতে পারবেন।"
        confirmLabel="হ্যাঁ, মুছে ফেলুন"
        onConfirm={handleReset}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </div>
  );
}
