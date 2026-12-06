import { useEffect, useMemo, useState } from 'react';
import { Calculator, ChevronDown, ChevronUp, Edit3, Sparkles } from 'lucide-react';
import { saveQazaProfileSetup } from '../db/database';
import { toBanglaDigits } from '../utils/formatters';
import {
  calculateSmartQazaDays,
  createEmptyWaqtCounts,
  formatDurationBn,
  formatMonthYearBn,
  getActiveWaqtMeta,
  sumWaqtCounts,
  sumWaqtRakats,
  type QazaProfile,
  type QazaWaqtCounts,
  type QazaWaqtKey,
  type QazaYearBasis,
} from '../utils/qaza';
import { useToast } from './ToastProvider';
import { BottomSheet, Switch } from './ui';

interface QazaSetupSheetProps {
  open: boolean;
  existingProfile?: QazaProfile | null;
  onClose: () => void;
  onSaved?: (profile: QazaProfile) => void;
}

const BANGLA_DIGIT_MAP: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

function parseIntSafe(raw: string, max: number): number {
  const normalized = raw
    .trim()
    .replace(/[০-৯]/g, (ch) => BANGLA_DIGIT_MAP[ch] ?? ch)
    .replace(/[^\d]/g, '');
  if (!normalized) return 0;
  const n = Number.parseInt(normalized, 10);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(max, n));
}

export function QazaSetupSheet({
  open,
  existingProfile,
  onClose,
  onSaved,
}: QazaSetupSheetProps) {
  const toast = useToast();
  const isEditing = Boolean(existingProfile?.configured);

  const [editView, setEditView] = useState<'manual' | 'recalculate'>('manual');
  const [mode, setMode] = useState<'quick' | 'smart'>('quick');
  const [yearsText, setYearsText] = useState('1');
  const [monthsText, setMonthsText] = useState('0');
  const [daysText, setDaysText] = useState('0');
  const [pubertyAgeText, setPubertyAgeText] = useState('12');
  const [startAgeText, setStartAgeText] = useState('18');
  const [yearBasis, setYearBasis] = useState<QazaYearBasis>(365);
  const [missedPercent, setMissedPercent] = useState(100);
  const [enableSistersExemption, setEnableSistersExemption] = useState(false);
  const [menstruationDays, setMenstruationDays] = useState(6);
  const [includeWitr, setIncludeWitr] = useState(true);
  const [includeFajrSunnat, setIncludeFajrSunnat] = useState(false);
  const [dailyTargetWaqt, setDailyTargetWaqt] = useState(6);
  const [manualExpanded, setManualExpanded] = useState(false);
  const [manualOverrideActive, setManualOverrideActive] = useState(false);
  const [manualCounts, setManualCounts] = useState<QazaWaqtCounts>(
    createEmptyWaqtCounts()
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (existingProfile?.configured) {
      setEditView('manual');
      setYearBasis(existingProfile.yearBasis);
      setIncludeWitr(existingProfile.includeWitr);
      setIncludeFajrSunnat(existingProfile.includeFajrSunnat === true);
      setDailyTargetWaqt(existingProfile.dailyTargetWaqt);
      setManualCounts({
        ...createEmptyWaqtCounts(),
        ...existingProfile.remainingCounts,
      });
      setManualOverrideActive(true);
      setManualExpanded(false);
    } else {
      setEditView('recalculate');
      setMode('quick');
      setYearsText('1');
      setMonthsText('0');
      setDaysText('0');
      setPubertyAgeText('12');
      setStartAgeText('18');
      setYearBasis(365);
      setMissedPercent(100);
      setEnableSistersExemption(false);
      setMenstruationDays(6);
      setIncludeWitr(true);
      setIncludeFajrSunnat(false);
      setDailyTargetWaqt(6);
      setManualExpanded(false);
      setManualOverrideActive(false);
      setManualCounts(createEmptyWaqtCounts());
    }
  }, [open, existingProfile]);

  const defaultDayWaqtCount =
    5 + (includeWitr ? 1 : 0) + (includeFajrSunnat ? 1 : 0);

  const calcResult = useMemo(() => {
    return calculateSmartQazaDays({
      mode,
      years: parseIntSafe(yearsText, 100),
      months: parseIntSafe(monthsText, 1200),
      days: parseIntSafe(daysText, 36500),
      pubertyAge: Math.max(7, parseIntSafe(pubertyAgeText, 25) || 12),
      startRegularAge: Math.max(7, parseIntSafe(startAgeText, 100) || 12),
      yearBasis,
      missedPercent,
      menstruationDaysPerMonth: enableSistersExemption ? menstruationDays : 0,
      includeWitr,
      includeFajrSunnat,
    });
  }, [
    mode,
    yearsText,
    monthsText,
    daysText,
    pubertyAgeText,
    startAgeText,
    yearBasis,
    missedPercent,
    enableSistersExemption,
    menstruationDays,
    includeWitr,
    includeFajrSunnat,
  ]);

  const usingManualCounts =
    (isEditing && editView === 'manual') || manualOverrideActive;

  const effectiveCounts = useMemo<QazaWaqtCounts>(() => {
    const base = usingManualCounts ? manualCounts : calcResult.counts;
    return {
      ...base,
      witr: includeWitr ? base.witr : 0,
      fajrSunnat: includeFajrSunnat ? (base.fajrSunnat ?? 0) : 0,
    };
  }, [usingManualCounts, manualCounts, calcResult.counts, includeWitr, includeFajrSunnat]);

  const activeWaqts = useMemo(
    () => getActiveWaqtMeta(includeWitr, includeFajrSunnat),
    [includeWitr, includeFajrSunnat]
  );

  const totalWaqt = useMemo(
    () => sumWaqtCounts(effectiveCounts, includeWitr, includeFajrSunnat),
    [effectiveCounts, includeWitr, includeFajrSunnat]
  );
  const totalRakat = useMemo(
    () => sumWaqtRakats(effectiveCounts, includeWitr, includeFajrSunnat),
    [effectiveCounts, includeWitr, includeFajrSunnat]
  );

  const etaInfo = useMemo(() => {
    if (totalWaqt <= 0) return null;
    const days = Math.ceil(totalWaqt / Math.max(1, dailyTargetWaqt));
    const etaDate = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    return {
      durationLabel: formatDurationBn(days),
      monthYearLabel: formatMonthYearBn(etaDate),
    };
  }, [totalWaqt, dailyTargetWaqt]);

  const handleToggleWitr = () => {
    const prevDayCount = 5 + (includeWitr ? 1 : 0) + (includeFajrSunnat ? 1 : 0);
    const next = !includeWitr;
    const nextDayCount = 5 + (next ? 1 : 0) + (includeFajrSunnat ? 1 : 0);
    setIncludeWitr(next);
    if (dailyTargetWaqt === prevDayCount) setDailyTargetWaqt(nextDayCount);
    if (next && usingManualCounts && manualCounts.witr === 0) {
      setManualCounts((prev) => ({ ...prev, witr: prev.fajr }));
    }
  };

  const handleToggleFajrSunnat = () => {
    const prevDayCount = 5 + (includeWitr ? 1 : 0) + (includeFajrSunnat ? 1 : 0);
    const next = !includeFajrSunnat;
    const nextDayCount = 5 + (includeWitr ? 1 : 0) + (next ? 1 : 0);
    setIncludeFajrSunnat(next);
    if (dailyTargetWaqt === prevDayCount) setDailyTargetWaqt(nextDayCount);
    if (next && usingManualCounts && (manualCounts.fajrSunnat ?? 0) === 0) {
      setManualCounts((prev) => ({ ...prev, fajrSunnat: prev.fajr }));
    }
  };

  const handleApplyCalculator = () => {
    setManualOverrideActive(false);
    setManualCounts({ ...calcResult.counts });
  };

  const handleManualChange = (key: QazaWaqtKey, raw: string) => {
    const val = parseIntSafe(raw, 50000);
    setManualOverrideActive(true);
    setManualCounts((prev) => ({
      ...(usingManualCounts ? prev : calcResult.counts),
      [key]: val,
    }));
  };

  const handleSave = async () => {
    if (totalWaqt <= 0) {
      toast.warning('কমপক্ষে ১ ওয়াক্ত কাজা নামাজ নির্ধারণ করুন।');
      return;
    }
    setSaving(true);
    try {
      const saved = await saveQazaProfileSetup({
        counts: effectiveCounts,
        includeWitr,
        includeFajrSunnat,
        yearBasis,
        dailyTargetWaqt,
        preserveCompletedProgress: Boolean(isEditing && editView === 'manual'),
      });
      toast.success(
        isEditing
          ? 'কাজা নামাজের হিসাব আপডেট হয়েছে'
          : 'কাজা নামাজের হিসাব সংরক্ষিত হয়েছে'
      );
      onSaved?.(saved);
      onClose();
    } catch {
      toast.error('হিসাব সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setSaving(false);
    }
  };

  const showCalculator = !isEditing || editView === 'recalculate';

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={isEditing ? 'কাজা হিসাব এডিট করুন' : 'কাজা নামাজের হিসাব সেটআপ'}
      subtitle={
        includeFajrSunnat
          ? '৫ ওয়াক্ত ফরজ + ফজরের সুন্নত + বিতর'
          : '৫ ওয়াক্ত ফরজ + বিতর (মোট ২০ রাকাত)'
      }
      icon={isEditing ? <Edit3 className="w-4 h-4" /> : <Calculator className="w-4 h-4" />}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl text-xs font-semibold cursor-pointer bg-surface text-secondary"
          >
            বাতিল
          </button>
          <button
            type="button"
            disabled={saving || totalWaqt <= 0}
            onClick={() => void handleSave()}
            className="flex-[2] py-2.5 rounded-xl text-xs font-semibold cursor-pointer transition-opacity disabled:opacity-50 bg-accent text-accent-text"
          >
            {saving
              ? 'সংরক্ষণ হচ্ছে...'
              : isEditing
                ? 'পরিবর্তন সংরক্ষণ করুন'
                : 'কাজা হিসাব শুরু করুন'}
          </button>
        </>
      }
    >
      {/* Edit Mode Switcher */}
      {isEditing && (
        <div className="grid grid-cols-2 p-1 rounded-xl gap-1 bg-surface">
          {[
            { id: 'manual' as const, label: 'বর্তমান হিসাব এডিট' },
            { id: 'recalculate' as const, label: 'নতুন করে ক্যালকুলেট' },
          ].map((tab) => {
            const active = editView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setEditView(tab.id);
                  setManualOverrideActive(tab.id === 'manual');
                }}
                className={`py-2 px-3 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                  active ? 'bg-elevated text-accent shadow-xs' : 'text-secondary'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      )}

      {!showCalculator ? (
        /* Direct Manual Edit View */
        <div className="space-y-3">
          <p className="text-[13px] sm:text-[11px] text-muted">
            প্রতিটি ওয়াক্তের বাকি কাজা সংখ্যা সরাসরি পরিবর্তন করুন। আপনার আগের আদায়ের প্রোগ্রেস অক্ষুণ্ণ থাকবে।
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            {activeWaqts.map((w) => (
              <label key={w.key} className="space-y-1">
                <span className="block text-[13px] sm:text-[11px] font-medium text-secondary">
                  {w.labelBn} ({toBanglaDigits(w.rakat)} রাকাত)
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={String(effectiveCounts[w.key] ?? 0)}
                  onChange={(e) => handleManualChange(w.key, e.target.value)}
                  className="w-full min-h-[44px] sm:min-h-0 px-3 py-2.5 sm:py-2 rounded-xl text-base sm:text-sm font-semibold tabular-nums outline-none bg-surface text-primary border border-subtle"
                />
              </label>
            ))}
          </div>
        </div>
      ) : (
        /* Calculator View */
        <>
          <div className="grid grid-cols-2 p-1 rounded-xl gap-1 bg-surface">
            {[
              { id: 'quick' as const, label: 'সহজ হিসাব (বছর/মাস)' },
              { id: 'smart' as const, label: 'স্মার্ট ক্যালকুলেটর' },
            ].map((tab) => {
              const active = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setMode(tab.id);
                    setManualOverrideActive(false);
                  }}
                  className={`min-h-[42px] sm:min-h-0 py-2.5 sm:py-2 px-3 rounded-lg text-[13px] sm:text-xs font-medium transition-all cursor-pointer ${
                    active ? 'bg-elevated text-accent shadow-xs' : 'text-secondary'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {mode === 'quick' ? (
            <div className="grid grid-cols-3 gap-2.5">
              {[
                { label: 'বছর', value: yearsText, set: setYearsText },
                { label: 'মাস', value: monthsText, set: setMonthsText },
                { label: 'দিন', value: daysText, set: setDaysText },
              ].map((field) => (
                <label key={field.label} className="space-y-1">
                  <span className="block text-[13px] sm:text-[11px] font-medium text-secondary">
                    {field.label}
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={field.value}
                    onChange={(e) => {
                      field.set(e.target.value);
                      setManualOverrideActive(false);
                    }}
                    className="w-full min-h-[44px] sm:min-h-0 px-3 py-2.5 rounded-xl text-base sm:text-sm font-semibold text-center tabular-nums outline-none bg-surface text-primary border border-subtle"
                  />
                </label>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="block text-[13px] sm:text-[11px] font-medium text-secondary">
                  বালেগ হওয়ার বয়স
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={pubertyAgeText}
                  onChange={(e) => {
                    setPubertyAgeText(e.target.value);
                    setManualOverrideActive(false);
                  }}
                  className="w-full min-h-[44px] sm:min-h-0 px-3 py-2.5 rounded-xl text-base sm:text-sm font-semibold text-center tabular-nums outline-none bg-surface text-primary border border-subtle"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[13px] sm:text-[11px] font-medium text-secondary">
                  নিয়মিত শুরু করার বয়স
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={startAgeText}
                  onChange={(e) => {
                    setStartAgeText(e.target.value);
                    setManualOverrideActive(false);
                  }}
                  className="w-full min-h-[44px] sm:min-h-0 px-3 py-2.5 rounded-xl text-base sm:text-sm font-semibold text-center tabular-nums outline-none bg-surface text-primary border border-subtle"
                />
              </label>
            </div>
          )}

          {/* Year Basis Toggle */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm sm:text-xs font-medium text-secondary">বছরের হিসাব</span>
            <div className="inline-flex p-0.5 rounded-lg gap-0.5 bg-surface">
              {([365, 354] as const).map((basis) => {
                const active = yearBasis === basis;
                return (
                  <button
                    key={basis}
                    type="button"
                    onClick={() => {
                      setYearBasis(basis);
                      setManualOverrideActive(false);
                    }}
                    className={`min-h-[38px] sm:min-h-0 px-3 py-1.5 sm:px-2.5 sm:py-1 rounded-md text-xs sm:text-[11px] font-medium cursor-pointer transition-colors ${
                      active ? 'bg-accent text-accent-text' : 'text-secondary'
                    }`}
                  >
                    {basis === 365 ? '৩৬৫ দিন (ইংরেজি)' : '৩৫৪ দিন (হিজরি)'}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Missed % Slider */}
          <div className="rounded-2xl p-3.5 space-y-2 bg-surface">
            <div className="flex items-center justify-between text-sm sm:text-xs">
              <span className="font-medium">আনুমানিক কত % নামাজ মিস হয়েছে?</span>
              <span className="font-semibold tabular-nums px-2 py-0.5 rounded-full bg-accent-soft text-accent">
                {toBanglaDigits(missedPercent)}%
              </span>
            </div>
            <input
              type="range"
              min={10}
              max={100}
              step={5}
              value={missedPercent}
              onChange={(e) => {
                setMissedPercent(Number(e.target.value));
                setManualOverrideActive(false);
              }}
              className="w-full accent-[var(--accent)] cursor-pointer"
            />
            <div className="flex justify-between text-xs sm:text-[10px] text-muted">
              <span>১০% (খুব কম)</span>
              <span>৫০% (অর্ধেক)</span>
              <span>১০০% (পুরোটাই)</span>
            </div>
          </div>
        </>
      )}

      {/* Optional Prayers & Sisters' Exemption Toggles */}
      <div className="rounded-2xl overflow-hidden bg-surface">
        <div className="p-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-sm sm:text-xs font-medium">বিতর নামাজ (৩ রাকাত) যুক্ত রাখুন</div>
            <p className="text-[13px] sm:text-[11px] text-muted">
              হানাফি মাজহাবে বিতর ওয়াজিব, তাই কাজা আদায় করতে হয়
            </p>
          </div>
          <Switch checked={includeWitr} onChange={handleToggleWitr} ariaLabel="বিতর যুক্ত রাখুন" />
        </div>

        <div className="sukoon-hairline mx-3.5" />

        <div className="p-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-sm sm:text-xs font-medium">
              ফজরের সুন্নত (২ রাকাত) যুক্ত রাখুন{' '}
              <span className="text-xs sm:text-[10px] font-normal text-muted">(ঐচ্ছিক)</span>
            </div>
            <p className="text-[13px] sm:text-[11px] text-muted">
              চাইলে ফজরের ২ রাকাত সুন্নত আলাদাভাবে ট্র্যাক করতে পারেন
            </p>
          </div>
          <Switch
            checked={includeFajrSunnat}
            onChange={handleToggleFajrSunnat}
            ariaLabel="ফজরের সুন্নত যুক্ত রাখুন"
          />
        </div>

        {showCalculator && (
          <>
            <div className="sukoon-hairline mx-3.5" />
            <div className="p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm sm:text-xs font-medium">নারীদের ওজর (হায়েয/নেফাস) বাদ দিন</div>
                  <p className="text-[13px] sm:text-[11px] text-muted">
                    প্রতি মাসে গড়ে নির্দিষ্ট দিন স্বয়ংক্রিয়ভাবে বাদ যাবে
                  </p>
                </div>
                <Switch
                  checked={enableSistersExemption}
                  onChange={() => {
                    setEnableSistersExemption((v) => !v);
                    setManualOverrideActive(false);
                  }}
                  ariaLabel="নারীদের ওজর বাদ দিন"
                />
              </div>
              {enableSistersExemption && (
                <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                  <span className="text-[13px] sm:text-[11px] text-secondary">
                    মাসে গড়ে বাদ যাওয়া দিন:
                  </span>
                  <div className="flex items-center gap-1.5">
                    {[5, 6, 7, 8].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => {
                          setMenstruationDays(d);
                          setManualOverrideActive(false);
                        }}
                        className={`min-h-[38px] sm:min-h-0 px-3 py-1.5 sm:px-2.5 sm:py-1 rounded-lg text-xs sm:text-[11px] font-semibold tabular-nums cursor-pointer ${
                          menstruationDays === d
                            ? 'bg-accent text-accent-text'
                            : 'bg-elevated text-primary'
                        }`}
                      >
                        {toBanglaDigits(d)} দিন
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Daily Qaza Goal */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-sm sm:text-xs font-medium">দৈনিক কাজা আদায়ের লক্ষ্য</span>
          <span className="text-[13px] sm:text-[11px] text-muted">
            প্রতিদিন {toBanglaDigits(dailyTargetWaqt)} ওয়াক্ত
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {[
            {
              val: defaultDayWaqtCount,
              label: '১ দিনের কাজা',
              sub: `${toBanglaDigits(defaultDayWaqtCount)} ওয়াক্ত/দিন`,
            },
            { val: 3, label: 'ধীর গতি', sub: '৩ ওয়াক্ত/দিন' },
            {
              val: defaultDayWaqtCount * 2,
              label: 'দ্রুত গতি',
              sub: `${toBanglaDigits(defaultDayWaqtCount * 2)} ওয়াক্ত/দিন`,
            },
          ].map((opt) => {
            const active = dailyTargetWaqt === opt.val;
            return (
              <button
                key={opt.val}
                type="button"
                onClick={() => setDailyTargetWaqt(opt.val)}
                className={`min-h-[54px] sm:min-h-0 p-3 sm:p-2.5 rounded-xl text-left transition-all cursor-pointer border ${
                  active
                    ? 'bg-accent-soft border-accent'
                    : 'bg-surface border-transparent'
                }`}
              >
                <div
                  className={`text-[13px] sm:text-xs font-semibold ${
                    active ? 'text-accent' : 'text-primary'
                  }`}
                >
                  {opt.label}
                </div>
                <div className="text-xs sm:text-[10px] mt-0.5 text-muted">{opt.sub}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Optional Per-Waqt Fine-Tuning */}
      {showCalculator && (
        <div className="rounded-2xl border border-subtle overflow-hidden">
          <button
            type="button"
            onClick={() => setManualExpanded((v) => !v)}
            className="w-full min-h-[44px] sm:min-h-0 px-3.5 py-3 sm:py-2.5 flex items-center justify-between text-sm sm:text-xs font-medium cursor-pointer bg-surface"
          >
            <span>ওয়াক্ত অনুযায়ী আলাদা সংখ্যা এডিট করুন</span>
            {manualExpanded ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>
          {manualExpanded && (
            <div className="p-3.5 space-y-2.5">
              {manualOverrideActive && (
                <div className="flex items-center justify-between text-[13px] sm:text-[11px]">
                  <span className="text-muted">ম্যানুয়াল সংখ্যা চালু আছে</span>
                  <button
                    type="button"
                    onClick={handleApplyCalculator}
                    className="font-medium cursor-pointer text-accent"
                  >
                    ক্যালকুলেটর থেকে বসান
                  </button>
                </div>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {activeWaqts.map((w) => (
                  <label key={w.key} className="space-y-1">
                    <span className="block text-[13px] sm:text-[11px] text-secondary">
                      {w.labelBn} ({toBanglaDigits(w.rakat)})
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={String(effectiveCounts[w.key] ?? 0)}
                      onChange={(e) => handleManualChange(w.key, e.target.value)}
                      className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 sm:px-2.5 sm:py-1.5 rounded-lg text-base sm:text-xs font-semibold tabular-nums outline-none bg-surface text-primary border border-subtle"
                    />
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Live Summary Preview */}
      <div
        className="rounded-2xl p-4 space-y-2 bg-accent-soft"
        style={{
          border: '1px solid color-mix(in srgb, var(--accent) 25%, transparent)',
        }}
      >
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-sm sm:text-xs font-semibold text-accent">
            <Sparkles className="w-3.5 h-3.5" />
            হিসাবের সারসংক্ষেপ
          </span>
          {showCalculator && !manualOverrideActive && calcResult.exemptDays > 0 && (
            <span className="text-xs sm:text-[10px] text-secondary">
              ওজর বাদ: {toBanglaDigits(calcResult.exemptDays)} দিন
            </span>
          )}
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <div className="text-lg font-bold tabular-nums">
            {toBanglaDigits(totalWaqt)} ওয়াক্ত
          </div>
          <div className="text-sm sm:text-xs tabular-nums text-secondary">
            মোট {toBanglaDigits(totalRakat)} রাকাত
          </div>
        </div>
        {etaInfo && (
          <p className="text-[13px] sm:text-[11px] leading-relaxed text-secondary">
            প্রতিদিন {toBanglaDigits(dailyTargetWaqt)} ওয়াক্ত আদায় করলে ইনশাআল্লাহ{' '}
            <strong className="text-primary">{etaInfo.durationLabel}</strong>{' '}
            সময়ে ({etaInfo.monthYearLabel}) সম্পন্ন হবে।
          </p>
        )}
      </div>
    </BottomSheet>
  );
}
