import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowRight,
  BookOpen,
  Calculator,
  CalendarClock,
  Check,
  ChevronRight,
  Edit3,
  History,
  Info,
  Plus,
  Settings2,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  db,
  resetQazaProfile,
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

export function QazaView({ settings, onBack, onOpenQazaRoutine }: QazaViewProps) {
  const toast = useToast();
  const clock = useIslamicClock(settings);
  const todayKey = clock.islamicDayKey;

  const [setupOpen, setSetupOpen] = useState(false);
  const [addMissedOpen, setAddMissedOpen] = useState(false);
  const [fiqhInfoOpen, setFiqhInfoOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const profile = useLiveQuery(() => db.qazaProfile.get('default'), []);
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

  const handleReset = async () => {
    await resetQazaProfile();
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
            className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer transition-opacity active:opacity-70"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Info className="w-4 h-4" />
          </button>
        }
      />

      <div className="max-w-2xl mx-auto px-4 pt-3 space-y-5">
        {!profile?.configured || !summary ? (
          /* Unconfigured Welcome State */
          <div className="space-y-4 pt-4">
            <div
              className="rounded-3xl p-6 border text-center space-y-4"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div
                className="w-14 h-14 mx-auto rounded-2xl flex items-center justify-center"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent)',
                }}
              >
                <Calculator className="w-7 h-7" />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-lg font-bold">কাজা নামাজের সহজ হিসাব</h1>
                <p
                  className="text-xs leading-relaxed max-w-sm mx-auto"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  বিগত বছরের ছুটে যাওয়া ৫ ওয়াক্ত ফরজ ও বিতর নামাজের হিসাব তৈরি করুন, দৈনিক লক্ষ্য ঠিক করুন এবং কোনো চাপ ছাড়াই ধীরে ধীরে আদায় করুন।
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1 text-left">
                {[
                  { title: 'স্মার্ট হিসাব', desc: 'বছর/বয়স ও মিস % থেকে অটো ক্যালকুলেশন' },
                  { title: 'আনুমানিক তারিখ', desc: 'দৈনিক লক্ষ্য অনুযায়ী শেষ হওয়ার রোডম্যাপ' },
                  { title: 'ক্লাউড ব্যাকআপ', desc: 'জিমেইল সিঙ্কে হিসাব সবসময় নিরাপদ' },
                ].map((item) => (
                  <div
                    key={item.title}
                    className="p-3 rounded-2xl"
                    style={{ backgroundColor: 'var(--bg-surface)' }}
                  >
                    <div className="text-[11px] font-semibold">{item.title}</div>
                    <p
                      className="text-[10px] mt-1 leading-snug"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {item.desc}
                    </p>
                  </div>
                ))}
              </div>

              <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setSetupOpen(true)}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full text-xs font-semibold cursor-pointer transition-opacity active:opacity-85"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-text)',
                  }}
                >
                  <Sparkles className="w-4 h-4" />
                  <span>কাজা হিসাব শুরু করুন</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAddMissedOpen(true)}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-5 py-3 rounded-full text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>শুধু আজকের মিস হওয়া যোগ করুন</span>
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setFiqhInfoOpen(true)}
              className="w-full p-3.5 rounded-2xl border flex items-center justify-between text-left cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="flex items-center gap-2.5">
                <BookOpen className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                <div>
                  <div className="text-xs font-semibold">কাজা নামাজের জরুরি মাসআলা</div>
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    কোন নামাজের কাজা হয় ও নিষিদ্ধ ৩ ওয়াক্ত জেনে নিন
                  </div>
                </div>
              </div>
              <Info className="w-4 h-4" style={{ color: 'var(--text-muted)' }} />
            </button>
          </div>
        ) : (
          /* Configured Full Dashboard */
          <>
            {/* 1. Hero Progress & ETA Card */}
            <section
              className="rounded-2xl p-4 space-y-3.5"
              style={{
                backgroundColor: 'var(--bg-surface)',
              }}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <span
                    className="text-[11px] font-semibold"
                    style={{ color: 'var(--accent)' }}
                  >
                    মোট বাকি কাজা নামাজ
                  </span>
                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-bold tabular-nums">
                      {toBanglaDigits(summary.totalRemainingWaqt)} ওয়াক্ত
                    </span>
                    <span
                      className="text-xs tabular-nums"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      ({toBanglaDigits(summary.totalRemainingRakat)} রাকাত)
                    </span>
                  </div>
                </div>
                <span
                  className="px-2.5 py-1 rounded-full text-xs font-bold tabular-nums shrink-0"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent)',
                  }}
                >
                  {toBanglaDigits(summary.progressPercent)}%
                </span>
              </div>

              {/* Overall Progress Bar */}
              <div className="space-y-1.5">
                <div
                  className="h-2 w-full rounded-full overflow-hidden"
                  style={{
                    backgroundColor:
                      'color-mix(in srgb, var(--text-primary) 10%, transparent)',
                  }}
                >
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${summary.progressPercent}%`,
                      backgroundColor: 'var(--accent)',
                    }}
                  />
                </div>
                <div
                  className="flex items-center justify-between text-[11px]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <span>
                    এখন পর্যন্ত আদায়: <strong>{toBanglaDigits(summary.totalCompletedWaqt)}</strong> ওয়াক্ত
                  </span>
                  <span>
                    আজ আদায়: <strong>{toBanglaDigits(summary.todayCompleted)}/{toBanglaDigits(summary.dailyTargetWaqt)}</strong>
                  </span>
                </div>
              </div>

              {/* Hopeful ETA Banner */}
              <div
                className="rounded-2xl px-3.5 py-2.5 flex items-center gap-2.5"
                style={{ backgroundColor: 'var(--bg-surface)' }}
              >
                <CalendarClock
                  className="w-4 h-4 shrink-0"
                  style={{ color: 'var(--accent)' }}
                />
                {summary.totalRemainingWaqt === 0 ? (
                  <p className="text-xs font-medium" style={{ color: 'var(--accent)' }}>
                    আলহামদুলিল্লাহ! আপনার নির্ধারিত সব কাজা নামাজ আদায় সম্পন্ন হয়েছে।
                  </p>
                ) : (
                  <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    প্রতিদিন{' '}
                    <strong style={{ color: 'var(--text-primary)' }}>
                      {toBanglaDigits(summary.dailyTargetWaqt)} ওয়াক্ত
                    </strong>{' '}
                    পড়লে ইনশাআল্লাহ{' '}
                    <strong style={{ color: 'var(--text-primary)' }}>
                      {summary.estimatedDurationLabelBn}
                    </strong>{' '}
                    সময়ে ({summary.estimatedCompletionLabelBn}) সম্পন্ন হবে।
                  </p>
                )}
              </div>
            </section>

            {/* 2. Primary Navigation & Add Missed Actions */}
            <section className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onOpenQazaRoutine}
                className="flex items-center justify-center gap-1.5 py-3 px-3 rounded-2xl text-xs font-semibold cursor-pointer transition-opacity active:opacity-85"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-text)',
                }}
              >
                <span>আজকের কাজা আদায় করুন</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              </button>
              <button
                type="button"
                onClick={() => setAddMissedOpen(true)}
                className="flex items-center justify-center gap-1.5 py-3 px-3 rounded-2xl text-xs font-semibold cursor-pointer border transition-opacity active:opacity-80"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-primary)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <Plus className="w-4 h-4 shrink-0" style={{ color: 'var(--gold)' }} />
                <span>নতুন কাজা যোগ করুন</span>
              </button>
            </section>

            {/* 3. Per-Waqt Remaining Breakdown (Read-Only Overview) */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">ওয়াক্ত অনুযায়ী বাকি হিসাব</h2>
                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  মোট {toBanglaDigits(summary.totalRemainingRakat)} রাকাত
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {summary.activeWaqts.map((w) => {
                  const rem = profile.remainingCounts[w.key] ?? 0;
                  const doneToday = todayByWaqt[w.key] ?? 0;

                  return (
                    <div
                      key={w.key}
                      className="rounded-2xl p-3 text-center space-y-0.5"
                      style={{
                        backgroundColor:
                          doneToday > 0
                            ? 'var(--accent-soft)'
                            : 'var(--bg-surface)',
                      }}
                    >
                      <div className="text-xs font-semibold">{w.labelBn}</div>
                      <div className="text-base font-bold tabular-nums leading-tight">
                        {toBanglaDigits(rem)}
                      </div>
                      <div
                        className="text-[10px]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {toBanglaDigits(w.rakat)} রাকাত
                      </div>
                      {doneToday > 0 && (
                        <div
                          className="inline-flex items-center gap-0.5 text-[10px] font-semibold tabular-nums pt-0.5"
                          style={{ color: 'var(--accent)' }}
                        >
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                          আজ +{toBanglaDigits(doneToday)}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* 4. Recent Daily Qaza Log */}
            <section className="space-y-2.5">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4" style={{ color: 'var(--text-secondary)' }} />
                <h2 className="text-sm font-semibold">সাম্প্রতিক আদায়ের লগ</h2>
              </div>

              {recentQazaLogs.length === 0 ? (
                <div
                  className="rounded-2xl p-4 text-center text-xs"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-muted)',
                  }}
                >
                  কাজা আদায় শুরু করলে এখানে প্রতিদিনের লগ দেখা যাবে।
                </div>
              ) : (
                <div
                  className="rounded-2xl border overflow-hidden"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  {recentQazaLogs.map((log, idx) => {
                    const byWaqt = log.qazaByWaqt ?? {};
                    const chips = (Object.entries(byWaqt) as Array<[QazaWaqtKey, number]>).filter(
                      ([, v]) => v > 0
                    );
                    return (
                      <div
                        key={log.date}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-2"
                        style={
                          idx > 0
                            ? { borderTop: '1px solid var(--border-subtle)' }
                            : undefined
                        }
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold">
                            {log.date === todayKey
                              ? 'আজ'
                              : formatHistoryDateBn(log.date)}
                          </div>
                          {chips.length > 0 && (
                            <div
                              className="text-[11px] truncate mt-0.5"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              {chips
                                .map(
                                  ([k, v]) =>
                                    `${QAZA_WAQT_MAP[k]?.shortLabelBn ?? k} ×${toBanglaDigits(v)}`
                                )
                                .join(' • ')}
                            </div>
                          )}
                        </div>
                        <span
                          className="px-2.5 py-1 rounded-full text-[11px] font-semibold tabular-nums shrink-0"
                          style={{
                            backgroundColor: 'var(--accent-soft)',
                            color: 'var(--accent)',
                          }}
                        >
                          {toBanglaDigits(log.qazaCompletedCount ?? 0)} ওয়াক্ত
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* 5. Clean Management & Settings Section */}
            <section className="space-y-2.5">
              <h2 className="text-sm font-semibold">হিসাব ও সেটিংস</h2>

              <div
                className="rounded-2xl overflow-hidden"
                style={{ backgroundColor: 'var(--bg-surface)' }}
              >
                {/* Daily Target Row */}
                <div className="px-4 py-3.5 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-xs font-medium">
                    <Settings2 className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
                    দৈনিক লক্ষ্য
                  </span>
                  <div className="flex items-center gap-1">
                    {(() => {
                      const dayCount = summary.activeWaqts.length;
                      return [3, dayCount, dayCount * 2].map((val) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => void updateQazaSettings({ dailyTargetWaqt: val })}
                          className="px-2.5 py-1 rounded-full text-[11px] font-semibold tabular-nums cursor-pointer transition-colors"
                          style={{
                            backgroundColor:
                              profile.dailyTargetWaqt === val
                                ? 'var(--accent)'
                                : 'var(--bg-elevated)',
                            color:
                              profile.dailyTargetWaqt === val
                                ? 'var(--accent-text)'
                                : 'var(--text-secondary)',
                          }}
                        >
                          {toBanglaDigits(val)}/দিন
                        </button>
                      ));
                    })()}
                  </div>
                </div>

                <div
                  className="h-px mx-4"
                  style={{ backgroundColor: 'var(--border-subtle)' }}
                />

                {/* Edit Qaza Setup Row */}
                <button
                  type="button"
                  onClick={() => setSetupOpen(true)}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer transition-opacity active:opacity-75"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Edit3 className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold">কাজা হিসাব এডিট করুন</div>
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        বাকি সংখ্যা, বিতর/ফজরের সুন্নত বা পুনরায় ক্যালকুলেট
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
                </button>

                <div
                  className="h-px mx-4"
                  style={{ backgroundColor: 'var(--border-subtle)' }}
                />

                {/* Fiqh Reference Row */}
                <button
                  type="button"
                  onClick={() => setFiqhInfoOpen(true)}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer transition-opacity active:opacity-75"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <BookOpen className="w-4 h-4 shrink-0" style={{ color: 'var(--text-secondary)' }} />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold">কাজা নামাজের জরুরি মাসআলা</div>
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        নিষিদ্ধ ৩ ওয়াক্ত ও প্রয়োজনীয় নিয়মাবলি
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
                </button>

                <div
                  className="h-px mx-4"
                  style={{ backgroundColor: 'var(--border-subtle)' }}
                />

                {/* Delete / Reset Row */}
                <button
                  type="button"
                  onClick={() => setConfirmResetOpen(true)}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer transition-opacity active:opacity-75"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Trash2 className="w-4 h-4 shrink-0" style={{ color: 'var(--danger)' }} />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold" style={{ color: 'var(--danger)' }}>
                        কাজা হিসাব মুছে ফেলুন
                      </div>
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        বর্তমান হিসাব মুছে একদম নতুন করে শুরু করুন
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
                </button>
              </div>
            </section>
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
          style={{ backgroundColor: 'rgba(0,0,0,0.45)' }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setFiqhInfoOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="কাজা নামাজের জরুরি মাসআলা"
            className="w-full max-w-md rounded-3xl p-5 space-y-3.5 shadow-2xl border"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">কাজা নামাজের জরুরি মাসআলা</h3>
              <button
                type="button"
                onClick={() => setFiqhInfoOpen(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer"
                style={{ backgroundColor: 'var(--bg-surface)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ul
              className="space-y-2.5 text-xs leading-relaxed list-disc pl-4"
              style={{ color: 'var(--text-secondary)' }}
            >
              <li>
                <strong style={{ color: 'var(--text-primary)' }}>কোন নামাজের কাজা হয়:</strong>{' '}
                শুধু ৫ ওয়াক্ত ফরজ (ফজর ২, জোহর ৪, আসর ৪, মাগরিব ৩, এশা ৪) এবং হানাফি মাজহাব অনুযায়ী ওয়াজিব বিতর (৩ রাকাত) নামাজের কাজা আদায় করতে হয়। সুন্নত ও নফলের কাজা নেই।
              </li>
              <li>
                <strong style={{ color: 'var(--text-primary)' }}>কখন পড়া যাবে না:</strong>{' '}
                নিষিদ্ধ ৩ ওয়াক্ত—(১) সূর্যোদয়ের সময়, (২) ঠিক দুপুর (যাওয়াল), এবং (৩) সূর্যাস্তের সময়—কাজা নামাজ পড়া যাবে না। এছাড়া দিনের যেকোনো সময় পড়া যাবে।
              </li>
              <li>
                <strong style={{ color: 'var(--text-primary)' }}>সফরের কাজা:</strong>{' '}
                সফরে ছুটে যাওয়া ৪ রাকাত ফরজ নামাজ কাজা করার সময় ২ রাকাত (কসর) পড়তে হয়।
              </li>
              <li>
                <strong style={{ color: 'var(--text-primary)' }}>নিয়ত ও তাওবা:</strong>{' '}
                অতীতের অবহেলার জন্য আন্তরিক তাওবা করে প্রতিদিন অল্প অল্প করে আদায় চালিয়ে যান—ইনশাআল্লাহ আল্লাহ সহজ করে দেবেন।
              </li>
            </ul>
            <button
              type="button"
              onClick={() => setFiqhInfoOpen(false)}
              className="w-full py-2.5 rounded-xl text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-text)',
              }}
            >
              বুঝেছি
            </button>
          </div>
        </div>
      )}

      {/* Reset Confirmation Modal */}
      {confirmResetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(0,0,0,0.45)' }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmResetOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-sm rounded-3xl p-5 space-y-4 shadow-2xl border"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="space-y-1.5">
              <h3 className="text-sm font-bold">কাজা হিসাব মুছে ফেলবেন?</h3>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                এতে আপনার বর্তমান বাকি কাজা নামাজের হিসাব ও সেটআপ মুছে যাবে এবং চাইলে আবার নতুন করে সেটআপ করতে পারবেন।
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className="flex-1 py-2.5 rounded-xl text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-secondary)',
                }}
              >
                বাতিল
              </button>
              <button
                type="button"
                onClick={() => void handleReset()}
                className="flex-1 py-2.5 rounded-xl text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--danger)',
                  color: '#ffffff',
                }}
              >
                হ্যাঁ, মুছে ফেলুন
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
