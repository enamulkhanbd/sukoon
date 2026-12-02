import { useEffect, useMemo, useState } from 'react';
import { Calculator, ChevronDown, ChevronUp, Edit3, Sparkles, X } from 'lucide-react';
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
import { useBottomSheet } from './NavigationChrome';
import { useToast } from './ToastProvider';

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
  const sheet = useBottomSheet(open, onClose);
  const isEditing = Boolean(existingProfile?.configured);

  // Top-level sheet view when editing: 'manual' (edit current counts directly) vs 'recalculate'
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
    if (dailyTargetWaqt === prevDayCount) {
      setDailyTargetWaqt(nextDayCount);
    }
    if (next && usingManualCounts && manualCounts.witr === 0) {
      setManualCounts((prev) => ({ ...prev, witr: prev.fajr }));
    }
  };

  const handleToggleFajrSunnat = () => {
    const prevDayCount = 5 + (includeWitr ? 1 : 0) + (includeFajrSunnat ? 1 : 0);
    const next = !includeFajrSunnat;
    const nextDayCount = 5 + (includeWitr ? 1 : 0) + (next ? 1 : 0);
    setIncludeFajrSunnat(next);
    if (dailyTargetWaqt === prevDayCount) {
      setDailyTargetWaqt(nextDayCount);
    }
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

  if (!sheet.mounted) return null;

  const showCalculator = !isEditing || editView === 'recalculate';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
      style={{
        backgroundColor: sheet.visible ? 'rgba(0,0,0,0.45)' : 'rgba(0,0,0,0)',
        transition: 'background-color 280ms ease',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={sheet.panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={isEditing ? 'কাজা নামাজ হিসাব এডিট' : 'কাজা নামাজ হিসাব সেটআপ'}
        className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          border: '1px solid var(--border-subtle)',
          transform: sheet.panelTransform,
          transition: sheet.dragging
            ? 'none'
            : 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {/* Drag Handle & Header */}
        <div
          className="px-5 pt-3 pb-3.5 border-b flex items-center justify-between gap-3 touch-none"
          style={{ borderColor: 'var(--border-subtle)' }}
          {...sheet.dragHandleProps}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent)',
              }}
            >
              {isEditing ? <Edit3 className="w-4 h-4" /> : <Calculator className="w-4 h-4" />}
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold truncate">
                {isEditing ? 'কাজা হিসাব এডিট করুন' : 'কাজা নামাজের হিসাব সেটআপ'}
              </h2>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {includeFajrSunnat
                  ? '৫ ওয়াক্ত ফরজ + ফজরের সুন্নত + বিতর'
                  : '৫ ওয়াক্ত ফরজ + বিতর (মোট ২০ রাকাত)'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-secondary)',
            }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Edit Mode Switcher (Only when already configured) */}
          {isEditing && (
            <div
              className="grid grid-cols-2 p-1 rounded-xl gap-1"
              style={{ backgroundColor: 'var(--bg-surface)' }}
            >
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
                    className="py-2 px-3 rounded-lg text-xs font-medium transition-all cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                      color: active ? 'var(--accent)' : 'var(--text-secondary)',
                      boxShadow: active ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                    }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          )}

          {!showCalculator ? (
            /* Direct Manual Edit View for Existing Profile */
            <div className="space-y-3">
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                প্রতিটি ওয়াক্তের বাকি কাজা সংখ্যা সরাসরি পরিবর্তন করুন। আপনার আগের আদায়ের প্রোগ্রেস অক্ষুণ্ণ থাকবে।
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                {activeWaqts.map((w) => (
                  <label key={w.key} className="space-y-1">
                    <span
                      className="block text-[11px] font-medium"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {w.labelBn} ({toBanglaDigits(w.rakat)} রাকাত)
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={String(effectiveCounts[w.key] ?? 0)}
                      onChange={(e) => handleManualChange(w.key, e.target.value)}
                      className="w-full px-3 py-2 rounded-xl text-sm font-semibold tabular-nums outline-none"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    />
                  </label>
                ))}
              </div>
            </div>
          ) : (
            /* Calculator View (Initial Setup or Recalculate) */
            <>
              <div
                className="grid grid-cols-2 p-1 rounded-xl gap-1"
                style={{ backgroundColor: 'var(--bg-surface)' }}
              >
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
                      className="py-2 px-3 rounded-lg text-xs font-medium transition-all cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                        color: active ? 'var(--accent)' : 'var(--text-secondary)',
                        boxShadow: active ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                      }}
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
                      <span
                        className="block text-[11px] font-medium"
                        style={{ color: 'var(--text-secondary)' }}
                      >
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
                        className="w-full px-3 py-2.5 rounded-xl text-sm font-semibold text-center tabular-nums outline-none"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          color: 'var(--text-primary)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      />
                    </label>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span
                      className="block text-[11px] font-medium"
                      style={{ color: 'var(--text-secondary)' }}
                    >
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
                      className="w-full px-3 py-2.5 rounded-xl text-sm font-semibold text-center tabular-nums outline-none"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    />
                  </label>
                  <label className="space-y-1">
                    <span
                      className="block text-[11px] font-medium"
                      style={{ color: 'var(--text-secondary)' }}
                    >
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
                      className="w-full px-3 py-2.5 rounded-xl text-sm font-semibold text-center tabular-nums outline-none"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    />
                  </label>
                </div>
              )}

              {/* Year Basis Toggle (365 vs 354) */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  বছরের হিসাব
                </span>
                <div
                  className="inline-flex p-0.5 rounded-lg gap-0.5"
                  style={{ backgroundColor: 'var(--bg-surface)' }}
                >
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
                        className="px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors"
                        style={{
                          backgroundColor: active ? 'var(--accent)' : 'transparent',
                          color: active ? 'var(--accent-text)' : 'var(--text-secondary)',
                        }}
                      >
                        {basis === 365 ? '৩৬৫ দিন (ইংরেজি)' : '৩৫৪ দিন (হিজরি)'}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Missed % Slider */}
              <div
                className="rounded-2xl p-3.5 space-y-2"
                style={{ backgroundColor: 'var(--bg-surface)' }}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium">আনুমানিক কত % নামাজ মিস হয়েছে?</span>
                  <span
                    className="font-semibold tabular-nums px-2 py-0.5 rounded-full"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent)',
                    }}
                  >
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
                <div
                  className="flex justify-between text-[10px]"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <span>১০% (খুব কম)</span>
                  <span>৫০% (অর্ধেক)</span>
                  <span>১০০% (পুরোটাই)</span>
                </div>
              </div>
            </>
          )}

          {/* Optional Prayers & Sisters' Exemption Toggles */}
          <div
            className="rounded-2xl overflow-hidden"
            style={{ backgroundColor: 'var(--bg-surface)' }}
          >
            {/* Witr Toggle */}
            <div className="p-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-medium">বিতর নামাজ (৩ রাকাত) যুক্ত রাখুন</div>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  হানাফি মাজহাবে বিতর ওয়াজিব, তাই কাজা আদায় করতে হয়
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={includeWitr}
                onClick={handleToggleWitr}
                className="w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 cursor-pointer"
                style={{
                  backgroundColor: includeWitr ? 'var(--accent)' : 'var(--border-subtle)',
                }}
              >
                <span
                  className="block w-5 h-5 rounded-full bg-white shadow transition-transform"
                  style={{
                    transform: includeWitr ? 'translateX(20px)' : 'translateX(0)',
                  }}
                />
              </button>
            </div>

            <div
              className="h-px mx-3.5"
              style={{ backgroundColor: 'var(--border-subtle)' }}
            />

            {/* Optional Fajr 2-Rakat Sunnat Toggle */}
            <div className="p-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-medium">
                  ফজরের সুন্নত (২ রাকাত) যুক্ত রাখুন{' '}
                  <span
                    className="text-[10px] font-normal"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    (ঐচ্ছিক)
                  </span>
                </div>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  চাইলে ফজরের ২ রাকাত সুন্নত আলাদাভাবে ট্র্যাক করতে পারেন
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={includeFajrSunnat}
                onClick={handleToggleFajrSunnat}
                className="w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 cursor-pointer"
                style={{
                  backgroundColor: includeFajrSunnat
                    ? 'var(--accent)'
                    : 'var(--border-subtle)',
                }}
              >
                <span
                  className="block w-5 h-5 rounded-full bg-white shadow transition-transform"
                  style={{
                    transform: includeFajrSunnat ? 'translateX(20px)' : 'translateX(0)',
                  }}
                />
              </button>
            </div>

            {showCalculator && (
              <>
                <div
                  className="h-px mx-3.5"
                  style={{ backgroundColor: 'var(--border-subtle)' }}
                />

                {/* Sisters' Exemption */}
                <div className="p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-medium">নারীদের ওজর (হায়েয/নেফাস) বাদ দিন</div>
                      <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        প্রতি মাসে গড়ে নির্দিষ্ট দিন স্বয়ংক্রিয়ভাবে বাদ যাবে
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={enableSistersExemption}
                      onClick={() => {
                        setEnableSistersExemption((v) => !v);
                        setManualOverrideActive(false);
                      }}
                      className="w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 cursor-pointer"
                      style={{
                        backgroundColor: enableSistersExemption
                          ? 'var(--accent)'
                          : 'var(--border-subtle)',
                      }}
                    >
                      <span
                        className="block w-5 h-5 rounded-full bg-white shadow transition-transform"
                        style={{
                          transform: enableSistersExemption
                            ? 'translateX(20px)'
                            : 'translateX(0)',
                        }}
                      />
                    </button>
                  </div>
                  {enableSistersExemption && (
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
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
                            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold tabular-nums cursor-pointer"
                            style={{
                              backgroundColor:
                                menstruationDays === d
                                  ? 'var(--accent)'
                                  : 'var(--bg-elevated)',
                              color:
                                menstruationDays === d
                                  ? 'var(--accent-text)'
                                  : 'var(--text-primary)',
                            }}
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
              <span className="text-xs font-medium">দৈনিক কাজা আদায়ের লক্ষ্য</span>
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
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
                    className="p-2.5 rounded-xl text-left transition-all cursor-pointer border"
                    style={{
                      backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                      borderColor: active ? 'var(--accent)' : 'transparent',
                    }}
                  >
                    <div
                      className="text-xs font-semibold"
                      style={{ color: active ? 'var(--accent)' : 'var(--text-primary)' }}
                    >
                      {opt.label}
                    </div>
                    <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      {opt.sub}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional Per-Waqt Fine-Tuning (only inside calculator view) */}
          {showCalculator && (
            <div
              className="rounded-2xl border overflow-hidden"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <button
                type="button"
                onClick={() => setManualExpanded((v) => !v)}
                className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-medium cursor-pointer"
                style={{ backgroundColor: 'var(--bg-surface)' }}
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
                    <div className="flex items-center justify-between text-[11px]">
                      <span style={{ color: 'var(--text-muted)' }}>
                        ম্যানুয়াল সংখ্যা চালু আছে
                      </span>
                      <button
                        type="button"
                        onClick={handleApplyCalculator}
                        className="font-medium cursor-pointer"
                        style={{ color: 'var(--accent)' }}
                      >
                        ক্যালকুলেটর থেকে বসান
                      </button>
                    </div>
                  )}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {activeWaqts.map((w) => (
                      <label key={w.key} className="space-y-1">
                        <span
                          className="block text-[11px]"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          {w.labelBn} ({toBanglaDigits(w.rakat)})
                        </span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={String(effectiveCounts[w.key] ?? 0)}
                          onChange={(e) => handleManualChange(w.key, e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg text-xs font-semibold tabular-nums outline-none"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            color: 'var(--text-primary)',
                            border: '1px solid var(--border-subtle)',
                          }}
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
            className="rounded-2xl p-4 space-y-2"
            style={{
              backgroundColor: 'var(--accent-soft)',
              border: '1px solid color-mix(in srgb, var(--accent) 25%, transparent)',
            }}
          >
            <div className="flex items-center justify-between">
              <span
                className="inline-flex items-center gap-1.5 text-xs font-semibold"
                style={{ color: 'var(--accent)' }}
              >
                <Sparkles className="w-3.5 h-3.5" />
                হিসাবের সারসংক্ষেপ
              </span>
              {showCalculator && !manualOverrideActive && calcResult.exemptDays > 0 && (
                <span className="text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                  ওজর বাদ: {toBanglaDigits(calcResult.exemptDays)} দিন
                </span>
              )}
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <div className="text-lg font-bold tabular-nums">
                {toBanglaDigits(totalWaqt)} ওয়াক্ত
              </div>
              <div className="text-xs tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                মোট {toBanglaDigits(totalRakat)} রাকাত
              </div>
            </div>
            {etaInfo && (
              <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                প্রতিদিন {toBanglaDigits(dailyTargetWaqt)} ওয়াক্ত আদায় করলে ইনশাআল্লাহ{' '}
                <strong style={{ color: 'var(--text-primary)' }}>
                  {etaInfo.durationLabel}
                </strong>{' '}
                সময়ে ({etaInfo.monthYearLabel}) সম্পন্ন হবে।
              </p>
            )}
          </div>
        </div>

        {/* Sticky Footer */}
        <div
          className="px-5 py-3.5 border-t flex items-center gap-2.5 safe-bottom"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <button
            type="button"
            onClick={onClose}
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
            disabled={saving || totalWaqt <= 0}
            onClick={() => void handleSave()}
            className="flex-[2] py-2.5 rounded-xl text-xs font-semibold cursor-pointer transition-opacity disabled:opacity-50"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-text)',
            }}
          >
            {saving
              ? 'সংরক্ষণ হচ্ছে...'
              : isEditing
                ? 'পরিবর্তন সংরক্ষণ করুন'
                : 'কাজা হিসাব শুরু করুন'}
          </button>
        </div>
      </div>
    </div>
  );
}
