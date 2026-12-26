import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  Compass,
  Copy,
  Info,
  ListOrdered,
  RotateCcw,
} from 'lucide-react';
import {
  NAMAZ_GUIDE_STEP_MAP,
  NAMAZ_GUIDE_STEPS,
  NAMAZ_RULING_MAP,
  NAMAZ_RULING_SECTIONS,
  type NamazDuaRelation,
  type NamazGuideTab,
  type NamazGuideVariant,
  type NamazRulingCategory,
  type NamazSpecialPrayerId,
  type NamazStepId,
} from '../data/namazGuide';
import {
  NAMAZ_PRAYER_META_LIST,
  NAMAZ_PRAYER_META_MAP,
} from '../data/namazPrayersMeta';
import type { Settings } from '../db/database';
import { normalizeIndoPakText, toBanglaDigits } from '../utils/formatters';
import { NamazPrayersTab } from './NamazPrayersTab';
import {
  TopBar,
  TopBarIconButton,
  UnderlineTabs,
  type UnderlineTabOption,
} from './NavigationChrome';
import { useToast } from './ToastProvider';
import {
  Badge,
  BottomSheet,
  Button,
  Callout,
  Chip,
  Divider,
  IconButton,
  ListRow,
  ProgressBar,
} from './ui';

interface NamazGuideRouteUpdate {
  tab: NamazGuideTab;
  stepId?: NamazStepId;
  prayerId?: NamazSpecialPrayerId;
  ruling?: NamazRulingCategory;
  push?: boolean;
}

interface NamazGuideViewProps {
  initialTab?: NamazGuideTab;
  initialStepId?: NamazStepId;
  initialPrayerId?: NamazSpecialPrayerId;
  initialRuling?: NamazRulingCategory;
  settings: Settings;
  onChangeRoute?: (next: NamazGuideRouteUpdate) => void;
  onOpenSurah: (surahId: number, startAyah?: number) => void;
  onOpenAfterSalahChapter?: () => void;
  onOpenQaza?: () => void;
  onBackFromPrayer?: () => void;
  onBack: () => void;
}

const GUIDE_TABS: ReadonlyArray<UnderlineTabOption<NamazGuideTab>> = [
  { id: 'steps', label: 'ধাপে ধাপে নামাজ' },
  { id: 'prayers', label: 'সকল নামাজ' },
  { id: 'rulings', label: 'ফরজ ও সুন্নাত' },
];

function getRelationBadgeMeta(relation: NamazDuaRelation): {
  label: string;
  variant: 'accent' | 'gold' | 'surface';
} {
  switch (relation) {
    case 'primary':
      return { label: 'মূল • প্রচলিত', variant: 'accent' };
    case 'alternative':
      return { label: 'বিকল্প • যেকোনো একটি', variant: 'gold' };
    case 'additional':
      return { label: 'অতিরিক্ত • একসাথে পড়া যায়', variant: 'accent' };
  }
}

function resolveStepIndex(stepId?: NamazStepId): number {
  if (!stepId) return 0;
  const idx = NAMAZ_GUIDE_STEPS.findIndex((s) => s.id === stepId);
  return idx >= 0 ? idx : 0;
}

export function NamazGuideView({
  initialTab = 'steps',
  initialStepId,
  initialPrayerId,
  initialRuling = 'farz',
  settings,
  onChangeRoute,
  onOpenSurah,
  onOpenAfterSalahChapter,
  onOpenQaza,
  onBackFromPrayer,
  onBack,
}: NamazGuideViewProps) {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<NamazGuideTab>(initialTab);
  const [activeRuling, setActiveRuling] =
    useState<NamazRulingCategory>(initialRuling);
  const [activePrayerId, setActivePrayerId] = useState<
    NamazSpecialPrayerId | undefined
  >(initialPrayerId);
  const [stepIndex, setStepIndex] = useState<number>(() =>
    resolveStepIndex(initialStepId)
  );
  const [variantIndex, setVariantIndex] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [indexSheetOpen, setIndexSheetOpen] = useState(false);

  const chipRefs = useRef<Record<string, HTMLSpanElement | null>>({});
  const pendingSheetStepRef = useRef<number | null>(null);
  const onChangeRouteRef = useRef(onChangeRoute);
  onChangeRouteRef.current = onChangeRoute;

  useEffect(() => {
    setActiveTab((prev) => (prev === initialTab ? prev : initialTab));
  }, [initialTab]);

  useEffect(() => {
    setActiveRuling((prev) => (prev === initialRuling ? prev : initialRuling));
  }, [initialRuling]);

  useEffect(() => {
    setActivePrayerId((prev) =>
      prev === initialPrayerId ? prev : initialPrayerId
    );
  }, [initialPrayerId]);

  useEffect(() => {
    const resolved = resolveStepIndex(initialStepId);
    setStepIndex((prev) => (prev === resolved ? prev : resolved));
  }, [initialStepId]);

  const totalSteps = NAMAZ_GUIDE_STEPS.length;
  const activeStep = NAMAZ_GUIDE_STEPS[stepIndex] ?? NAMAZ_GUIDE_STEPS[0];
  const activeVariant: NamazGuideVariant =
    activeStep.variants[variantIndex] ?? activeStep.variants[0];
  const activeRulingSection = NAMAZ_RULING_MAP[activeRuling];

  const arabicFontSize = Math.min(72, Math.max(18, settings.fontSize));
  const showTransliteration = settings.showDuaTransliteration ?? true;
  const progressPercent = Math.round(((stepIndex + 1) / totalSteps) * 100);

  const selectStep = useCallback((nextIndex: number) => {
    const clamped = Math.min(Math.max(nextIndex, 0), NAMAZ_GUIDE_STEPS.length - 1);
    const nextStep = NAMAZ_GUIDE_STEPS[clamped];
    setStepIndex(clamped);
    setVariantIndex(0);
    setCopiedId(null);
    onChangeRouteRef.current?.({ tab: 'steps', stepId: nextStep.id });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const selectPrayer = useCallback(
    (nextPrayerId?: NamazSpecialPrayerId, options?: { replace?: boolean }) => {
      setActivePrayerId(nextPrayerId);
      const shouldPush = Boolean(nextPrayerId) && !options?.replace;
      onChangeRouteRef.current?.({
        tab: 'prayers',
        ...(nextPrayerId ? { prayerId: nextPrayerId, push: shouldPush } : {}),
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  const handleBackFromPrayer = useCallback(() => {
    if (onBackFromPrayer) {
      onBackFromPrayer();
    } else {
      selectPrayer(undefined);
    }
  }, [onBackFromPrayer, selectPrayer]);

  const handleSelectTab = useCallback(
    (nextTab: NamazGuideTab) => {
      if (nextTab === activeTab) {
        if (nextTab === 'prayers' && activePrayerId) {
          selectPrayer(undefined);
        }
        return;
      }
      setActiveTab(nextTab);
      if (nextTab === 'rulings') {
        setIndexSheetOpen(false);
        onChangeRouteRef.current?.({ tab: 'rulings', ruling: activeRuling });
      } else if (nextTab === 'prayers') {
        setIndexSheetOpen(false);
        onChangeRouteRef.current?.({
          tab: 'prayers',
          ...(activePrayerId ? { prayerId: activePrayerId } : {}),
        });
      } else {
        onChangeRouteRef.current?.({ tab: 'steps', stepId: activeStep.id });
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [activeTab, activePrayerId, activeRuling, activeStep.id, selectPrayer]
  );

  const selectRuling = useCallback((nextRuling: NamazRulingCategory) => {
    setActiveRuling(nextRuling);
    onChangeRouteRef.current?.({ tab: 'rulings', ruling: nextRuling });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const jumpToStepFromRuling = useCallback((stepId: NamazStepId) => {
    const targetIdx = resolveStepIndex(stepId);
    setActiveTab('steps');
    setStepIndex(targetIdx);
    setVariantIndex(0);
    setCopiedId(null);
    onChangeRouteRef.current?.({ tab: 'steps', stepId });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Commit a step chosen from the BottomSheet after BottomSheet's history pop settles
  useEffect(() => {
    if (indexSheetOpen || pendingSheetStepRef.current === null) return;
    const targetIdx = pendingSheetStepRef.current;
    pendingSheetStepRef.current = null;
    let committed = false;
    const commit = () => {
      if (committed) return;
      committed = true;
      window.removeEventListener('popstate', handlePop);
      window.clearTimeout(timer);
      selectStep(targetIdx);
    };
    const handlePop = () => {
      queueMicrotask(commit);
    };
    window.addEventListener('popstate', handlePop);
    const timer = window.setTimeout(commit, 80);
    return () => {
      window.removeEventListener('popstate', handlePop);
      window.clearTimeout(timer);
    };
  }, [indexSheetOpen, selectStep]);

  // Auto-center the active step pill in the top horizontal strip
  useEffect(() => {
    if (activeTab !== 'steps') return;
    const chipEl = chipRefs.current[activeStep.id];
    if (chipEl && typeof chipEl.scrollIntoView === 'function') {
      chipEl.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }
  }, [activeStep.id, activeTab]);

  // Keyboard navigation (Left / Right arrows when on steps tab & sheet is closed)
  useEffect(() => {
    if (activeTab !== 'steps' || indexSheetOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'ArrowRight' && stepIndex < totalSteps - 1) {
        e.preventDefault();
        selectStep(stepIndex + 1);
      } else if (e.key === 'ArrowLeft' && stepIndex > 0) {
        e.preventDefault();
        selectStep(stepIndex - 1);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeTab, indexSheetOpen, stepIndex, totalSteps, selectStep]);

  const handleCopyVariant = async (variant: NamazGuideVariant) => {
    const body =
      variant.parts && variant.parts.length > 0
        ? variant.parts
            .map((part, idx) =>
              [
                `${toBanglaDigits(idx + 1)}. ${part.labelBn}`,
                part.arabic,
                part.transliteration,
                part.translationBn,
              ]
                .filter(Boolean)
                .join('\n')
            )
            .join('\n\n')
        : [variant.arabic, variant.transliteration, variant.translationBn]
            .filter(Boolean)
            .join('\n\n');

    const text = [
      `${activeStep.titleBn} — ${variant.titleBn}`,
      body,
      `সূত্র: ${variant.reference}`,
    ].join('\n\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(variant.id);
      toast.success('দুআ কপি করা হয়েছে');
      window.setTimeout(() => {
        setCopiedId((curr) => (curr === variant.id ? null : curr));
      }, 1800);
    } catch {
      toast.warning('কপি করা যায়নি');
    }
  };

  const relationMeta = getRelationBadgeMeta(activeVariant.relation);
  const isFirstStep = stepIndex === 0;
  const isLastStep = stepIndex === totalSteps - 1;
  const nextStep = !isLastStep ? NAMAZ_GUIDE_STEPS[stepIndex + 1] : null;
  const hasMultipleVariants = activeStep.variants.length > 1;

  return (
    <div className="min-h-dvh paper-frame flex flex-col">
      <TopBar
        title="নামাজ গাইড"
        subtitle={
          activeTab === 'steps'
            ? `ধাপ ${toBanglaDigits(stepIndex + 1)} / ${toBanglaDigits(totalSteps)} • ${activeStep.phaseBn}`
            : activeTab === 'prayers'
              ? activePrayerId
                ? NAMAZ_PRAYER_META_MAP[activePrayerId].titleBn
                : `${toBanglaDigits(NAMAZ_PRAYER_META_LIST.length)}টি নামাজ ও মাসআলা • ৫ ওয়াক্ত চার্ট`
              : 'ফরজ ১৩ • ওয়াজিব ১৪ • সুন্নাত ২১'
        }
        onBack={() => {
          if (activeTab === 'prayers' && activePrayerId) {
            handleBackFromPrayer();
            return;
          }
          onBack();
        }}
        rightActions={
          activeTab === 'steps' ? (
            <TopBarIconButton
              onClick={() => setIndexSheetOpen(true)}
              label="সব ধাপের তালিকা"
            >
              <ListOrdered className="w-4 h-4" />
            </TopBarIconButton>
          ) : undefined
        }
        subRowPadding="none"
        subRow={
          <div>
            <UnderlineTabs
              tabs={GUIDE_TABS}
              value={activeTab}
              onChange={handleSelectTab}
              ariaLabel="নামাজ গাইড বিভাগ"
              bordered={false}
            />

            {activeTab === 'steps' && (
              <nav
                aria-label="নামাজের ধাপসমূহ"
                className="flex items-center gap-1.5 overflow-x-auto no-scrollbar -mx-5 px-5 pr-8 pt-2.5 pb-2.5 [mask-image:linear-gradient(to_right,black_90%,transparent_100%)]"
              >
                {NAMAZ_GUIDE_STEPS.map((step, idx) => {
                  const selected = idx === stepIndex;
                  return (
                    <span
                      key={step.id}
                      ref={(el) => {
                        chipRefs.current[step.id] = el;
                      }}
                      className="shrink-0"
                    >
                      <Chip
                        selected={selected}
                        size="sm"
                        surface="surface"
                        onClick={() => selectStep(idx)}
                        className={
                          !selected && step.isOptional ? 'opacity-80' : ''
                        }
                      >
                        <span className="tabular-nums">
                          {toBanglaDigits(step.order)}.
                        </span>
                        <span>{step.shortTitleBn}</span>
                        {step.isOptional && !selected && (
                          <span
                            className="text-[11px] opacity-75"
                            aria-hidden="true"
                          >
                            • ঐচ্ছিক
                          </span>
                        )}
                      </Chip>
                    </span>
                  );
                })}
              </nav>
            )}
          </div>
        }
      />

      {activeTab === 'steps' && (
        <>
          {/* Active Single-Step Open Editorial Canvas */}
          <main className="flex-1 w-full max-w-2xl mx-auto px-5 pt-5 pb-32 space-y-6">
            {/* Step Heading & Phase Metadata */}
            <header className="space-y-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                <Badge variant="accent" size="sm">
                  ধাপ {toBanglaDigits(activeStep.order)} • {activeStep.phaseBn}
                </Badge>
                <Badge variant={activeStep.rulingTone} size="sm">
                  {activeStep.rulingBadgeBn}
                </Badge>
                {activeStep.isOptional && activeStep.optionalBadgeBn && (
                  <Badge variant="gold" size="sm">
                    {activeStep.optionalBadgeBn}
                  </Badge>
                )}
                {hasMultipleVariants && (
                  <Badge variant="surface" size="sm">
                    {toBanglaDigits(activeStep.variants.length)}টি সহীহ রূপ
                  </Badge>
                )}
              </div>
          <h2 className="text-xl sm:text-2xl font-bold leading-snug">
            {activeStep.titleBn}
          </h2>
          <p
            className="text-sm leading-relaxed"
            style={{ color: 'var(--text-secondary)' }}
          >
            {activeStep.subtitleBn}
          </p>
        </header>

        {/* Practical Method / Posture Note ("কীভাবে আদায় করবেন") */}
        <Callout
          variant="surface"
          icon={<Info className="w-4 h-4" />}
          title="কীভাবে আদায় করবেন"
        >
          {activeStep.howToBn}
        </Callout>

        {/* Variant / Alternative Switcher (only when step has multiple variants) */}
        {hasMultipleVariants && (
          <section className="space-y-3 pt-1">
            <Divider variant="section" />
            <div className="pt-2 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">
                  দুআ ও সহীহ বিকল্পসমূহ
                </h3>
                <span
                  className="text-xs tabular-nums"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {toBanglaDigits(variantIndex + 1)} /{' '}
                  {toBanglaDigits(activeStep.variants.length)}
                </span>
              </div>
              {activeStep.relationHintBn && (
                <p
                  className="text-xs leading-relaxed"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {activeStep.relationHintBn}
                </p>
              )}
            </div>

            <div
              role="group"
              aria-label="এই ধাপের বিকল্প দুআসমূহ"
              className="flex flex-wrap gap-2"
            >
              {activeStep.variants.map((variant, idx) => {
                const isSelected = idx === variantIndex;
                return (
                  <Chip
                    key={variant.id}
                    selected={isSelected}
                    size="sm"
                    surface="surface"
                    onClick={() => {
                      setVariantIndex(idx);
                      setCopiedId(null);
                    }}
                  >
                    <span className="tabular-nums">
                      {toBanglaDigits(idx + 1)}.
                    </span>
                    <span>{variant.shortLabelBn}</span>
                  </Chip>
                );
              })}
            </div>
          </section>
        )}

        {/* Active Variant Reading Block — Plain Open Editorial */}
        <article className="space-y-5">
          <Divider variant="section" />

          <div className="pt-1 flex items-start justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <Badge variant={relationMeta.variant} size="sm">
                  {relationMeta.label}
                </Badge>
                {activeVariant.tagBn &&
                  activeVariant.tagBn !== relationMeta.label && (
                    <Badge variant="surface" size="sm">
                      {activeVariant.tagBn}
                    </Badge>
                  )}
                {activeVariant.repeatCount && activeVariant.repeatCount > 1 && (
                  <Badge variant="accent" size="sm">
                    {toBanglaDigits(activeVariant.repeatCount)} বার
                  </Badge>
                )}
              </div>
              <h3 className="text-base sm:text-lg font-semibold leading-snug">
                {activeVariant.titleBn}
              </h3>
            </div>

            <IconButton
              variant="surface"
              size="md"
              label="দুআ কপি করুন"
              onClick={() => void handleCopyVariant(activeVariant)}
            >
              {copiedId === activeVariant.id ? (
                <Check className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              ) : (
                <Copy className="w-4 h-4" />
              )}
            </IconButton>
          </div>

          {activeVariant.parts && activeVariant.parts.length > 0 ? (
            <div className="space-y-6">
              {activeVariant.parts.map((part, partIdx) => (
                <div
                  key={part.id}
                  className={`space-y-3.5 ${partIdx > 0 ? 'pt-5 sukoon-divider-soft-top' : ''}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-xs font-semibold"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      অংশ {toBanglaDigits(partIdx + 1)} • {part.labelBn}
                    </span>
                    {part.repeatCount && part.repeatCount > 1 && (
                      <Badge variant="accent" size="sm">
                        {toBanglaDigits(part.repeatCount)} বার
                      </Badge>
                    )}
                  </div>

                  <p
                    dir="rtl"
                    lang="ar"
                    className="font-indopak text-right leading-[1.95] select-text whitespace-pre-line"
                    style={{
                      fontSize: `${arabicFontSize}px`,
                      color: 'var(--text-primary)',
                    }}
                  >
                    {normalizeIndoPakText(part.arabic)}
                  </p>

                  {showTransliteration && part.transliteration && (
                    <div className="space-y-1">
                      <div
                        className="text-xs font-medium"
                        style={{ color: 'var(--gold)' }}
                      >
                        বাংলা উচ্চারণ
                      </div>
                      <p
                        className="text-sm leading-relaxed whitespace-pre-line"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {part.transliteration}
                      </p>
                    </div>
                  )}

                  <div className="space-y-1">
                    <div
                      className="text-xs font-medium"
                      style={{ color: 'var(--gold)' }}
                    >
                      বাংলা অর্থ
                    </div>
                    <p className="text-[15px] leading-relaxed whitespace-pre-line">
                      {part.translationBn}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-5">
              <p
                dir="rtl"
                lang="ar"
                className="font-indopak text-right leading-[1.95] select-text whitespace-pre-line py-1"
                style={{
                  fontSize: `${arabicFontSize}px`,
                  color: 'var(--text-primary)',
                }}
              >
                {normalizeIndoPakText(activeVariant.arabic)}
              </p>

              {showTransliteration && activeVariant.transliteration && (
                <div className="space-y-1">
                  <div
                    className="text-xs font-medium"
                    style={{ color: 'var(--gold)' }}
                  >
                    বাংলা উচ্চারণ
                  </div>
                  <p
                    className="text-sm leading-relaxed whitespace-pre-line"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {activeVariant.transliteration}
                  </p>
                </div>
              )}

              <div className="space-y-1">
                <div
                  className="text-xs font-medium"
                  style={{ color: 'var(--gold)' }}
                >
                  বাংলা অর্থ
                </div>
                <p className="text-[15px] leading-relaxed whitespace-pre-line">
                  {activeVariant.translationBn}
                </p>
              </div>
            </div>
          )}

          {activeVariant.usageNoteBn && (
            <div
              className="pl-3.5 py-1 text-xs leading-relaxed"
              style={{
                borderLeft: '2px solid var(--accent)',
                color: 'var(--text-secondary)',
              }}
            >
              {activeVariant.usageNoteBn}
            </div>
          )}

          <p
            className="text-xs pt-1"
            style={{ color: 'var(--text-muted)' }}
          >
            সূত্র: {activeVariant.reference}
          </p>
        </article>

        {/* Related Surahs / After-Salah Chapter Links */}
        {((activeStep.relatedSurahs && activeStep.relatedSurahs.length > 0) ||
          (activeStep.showAfterSalahChapterLink && onOpenAfterSalahChapter)) && (
          <section className="space-y-2 pt-2">
            <Divider variant="section" />
            <h3 className="text-sm font-semibold pt-2">সংশ্লিষ্ট সূরা ও পাঠ্য</h3>
            <div>
              {activeStep.relatedSurahs?.map((surah, idx) => (
                <ListRow
                  key={`${surah.surahId}-${surah.startAyah ?? 1}`}
                  divided={idx > 0}
                  leading={
                    <span
                      className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: 'var(--accent-soft)',
                        color: 'var(--accent)',
                      }}
                    >
                      <BookOpen className="w-4 h-4" />
                    </span>
                  }
                  title={surah.labelBn}
                  subtitle={surah.noteBn}
                  trailing={
                    <ChevronRight
                      className="w-4 h-4 shrink-0"
                      style={{ color: 'var(--text-muted)' }}
                    />
                  }
                  onClick={() => onOpenSurah(surah.surahId, surah.startAyah ?? 1)}
                />
              ))}

              {activeStep.showAfterSalahChapterLink && onOpenAfterSalahChapter && (
                <ListRow
                  divided={Boolean(
                    activeStep.relatedSurahs && activeStep.relatedSurahs.length > 0
                  )}
                  leading={
                    <span
                      className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--accent)',
                      }}
                    >
                      <Compass className="w-4 h-4" />
                    </span>
                  }
                  title="প্রতি ওয়াক্ত নামাজের পরের বিস্তারিত আমল (অধ্যায় ১৩)"
                  subtitle="ফজর ও মাগরিবের বিশেষ আমলসহ সম্পূর্ণ তালিকা দেখুন"
                  trailing={
                    <ChevronRight
                      className="w-4 h-4 shrink-0"
                      style={{ color: 'var(--text-muted)' }}
                    />
                  }
                  onClick={onOpenAfterSalahChapter}
                />
              )}
            </div>
          </section>
        )}
      </main>

      {/* Fixed Bottom Step-by-Step Navigation Bar */}
      <footer className="fixed bottom-0 inset-x-0 z-20 sukoon-glass-bar safe-bottom">
        <ProgressBar value={progressPercent} className="rounded-none" />
        <div className="max-w-2xl mx-auto px-5 py-3 flex items-center justify-between gap-2.5">
          <Button
            variant="subtle"
            size="md"
            shape="pill"
            disabled={isFirstStep}
            onClick={() => selectStep(stepIndex - 1)}
            className="shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>পূর্ববর্তী</span>
          </Button>

          <Button
            variant="subtle"
            size="sm"
            shape="pill"
            onClick={() => setIndexSheetOpen(true)}
            aria-label="সব ধাপের তালিকা খুলুন"
            className="tabular-nums whitespace-nowrap shrink-0"
          >
            {toBanglaDigits(stepIndex + 1)} / {toBanglaDigits(totalSteps)}
          </Button>

          {isLastStep ? (
            <Button
              variant="primary"
              size="md"
              shape="pill"
              onClick={() => selectStep(0)}
              className="shrink-0"
            >
              <RotateCcw className="w-4 h-4" />
              <span>শুরুতে ফিরুন</span>
            </Button>
          ) : (
            <Button
              variant="primary"
              size="md"
              shape="pill"
              onClick={() => selectStep(stepIndex + 1)}
              className="shrink min-w-0 max-w-[46%] sm:max-w-[55%]"
            >
              <span className="truncate">
                {nextStep ? `পরবর্তী: ${nextStep.shortTitleBn}` : 'পরবর্তী ধাপ'}
              </span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </Button>
          )}
        </div>
      </footer>
        </>
      )}

      {/* All Prayer Types & Practical Fiqh Directory / Detail View */}
      {activeTab === 'prayers' && (
        <NamazPrayersTab
          selectedPrayerId={activePrayerId}
          settings={settings}
          onSelectPrayer={selectPrayer}
          onBackToList={handleBackFromPrayer}
          onJumpToStep={jumpToStepFromRuling}
          onOpenSurah={onOpenSurah}
          onOpenQaza={onOpenQaza}
        />
      )}

      {/* Farz (13), Wajib (14) & Sunnah (21) Open Editorial View */}
      {activeTab === 'rulings' && (
        <main className="flex-1 w-full max-w-2xl mx-auto px-5 pt-5 pb-14 space-y-6">
          {/* Category Switcher Chips */}
          <div
            role="group"
            aria-label="নামাজের বিধানের ধরন"
            className="flex flex-wrap items-center gap-2"
          >
            {NAMAZ_RULING_SECTIONS.map((section) => {
              const selected = activeRuling === section.id;
              return (
                <Chip
                  key={section.id}
                  selected={selected}
                  size="md"
                  surface="surface"
                  onClick={() => selectRuling(section.id)}
                >
                  <span>{section.chipLabelBn}</span>
                  <span className="tabular-nums opacity-80">
                    ({toBanglaDigits(section.totalCount)})
                  </span>
                </Chip>
              );
            })}
          </div>

          {/* Active Category Heading */}
          <header className="space-y-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <Badge
                variant={
                  activeRuling === 'farz'
                    ? 'accent'
                    : activeRuling === 'wajib'
                      ? 'gold'
                      : 'surface'
                }
                size="sm"
              >
                {activeRulingSection.chipLabelBn} • মোট{' '}
                {toBanglaDigits(activeRulingSection.totalCount)}টি
              </Badge>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold leading-snug">
              {activeRulingSection.titleBn}
            </h2>
            <p
              className="text-sm leading-relaxed"
              style={{ color: 'var(--text-secondary)' }}
            >
              {activeRulingSection.summaryBn}
            </p>
          </header>

          {/* Fiqh Consequence Callout */}
          <Callout
            variant="surface"
            icon={<Info className="w-4 h-4" />}
            title={activeRulingSection.rulingNoteTitleBn}
          >
            {activeRulingSection.rulingNoteBn}
          </Callout>

          {/* Grouped Hairline-Separated Numbered Editorial Rows */}
          <div className="space-y-6">
            {activeRulingSection.groups.map((group) => (
              <section key={group.id} className="space-y-3 pt-1">
                <Divider variant="section" />
                <div className="pt-2 space-y-0.5">
                  <h3 className="text-base font-semibold leading-snug">
                    {group.titleBn}
                  </h3>
                  {group.subtitleBn && (
                    <p
                      className="text-xs leading-relaxed"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {group.subtitleBn}
                    </p>
                  )}
                </div>

                <ol className="list-none p-0 m-0">
                  {group.items.map((item, idx) => {
                    const linkedStep = item.stepId
                      ? NAMAZ_GUIDE_STEP_MAP[item.stepId]
                      : undefined;
                    return (
                      <li
                        key={item.id}
                        className={`py-3.5 flex items-start gap-3 ${
                          idx > 0 ? 'sukoon-divider-soft-top' : ''
                        }`}
                      >
                        <span
                          className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold tabular-nums shrink-0 mt-0.5"
                          style={{
                            backgroundColor:
                              activeRuling === 'farz'
                                ? 'var(--accent-soft)'
                                : 'var(--bg-surface)',
                            color:
                              activeRuling === 'farz'
                                ? 'var(--accent)'
                                : 'var(--text-secondary)',
                          }}
                        >
                          {toBanglaDigits(item.order)}
                        </span>

                        <div className="flex-1 min-w-0 space-y-1">
                          <h4 className="text-[15px] font-semibold leading-snug">
                            {item.titleBn}
                          </h4>
                          <p
                            className="text-sm leading-relaxed"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            {item.detailBn}
                          </p>
                          {linkedStep && item.stepId && (
                            <button
                              type="button"
                              onClick={() => jumpToStepFromRuling(item.stepId!)}
                              className="pt-1 inline-flex items-center gap-1 text-xs font-medium cursor-pointer transition-opacity hover:opacity-80"
                              style={{ color: 'var(--accent)' }}
                            >
                              <span>
                                ধাপ {toBanglaDigits(linkedStep.order)} দেখুন (
                                {linkedStep.shortTitleBn})
                              </span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </section>
            ))}
          </div>

          {/* Gentle CTA back to step-by-step practice */}
          <div className="pt-2 space-y-3">
            <Divider variant="section" />
            <div className="pt-2 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium">
                  ধাপে ধাপে নামাজ অনুশীলন করুন
                </p>
                <p
                  className="text-xs leading-relaxed"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  তাকবীর থেকে সালাম পর্যন্ত প্রতিটি ধাপের দুআ ও সহীহ বিকল্প দেখুন
                </p>
              </div>
              <Button
                variant="subtle"
                size="sm"
                shape="pill"
                onClick={() => handleSelectTab('steps')}
                className="shrink-0"
              >
                <span>ধাপে যান</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        </main>
      )}

      {/* All 14 Steps Quick-Jump BottomSheet */}
      <BottomSheet
        open={indexSheetOpen}
        onClose={() => setIndexSheetOpen(false)}
        title="নামাজের সকল ধাপ"
        subtitle={`মোট ${toBanglaDigits(totalSteps)}টি ধাপ • যেকোনো ধাপে সরাসরি যান`}
        icon={<ListOrdered className="w-4 h-4" />}
      >
        <div>
          {NAMAZ_GUIDE_STEPS.map((step, idx) => {
            const isCurrent = idx === stepIndex;
            return (
              <ListRow
                key={step.id}
                divided={idx > 0}
                leading={
                  <span
                    className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold tabular-nums shrink-0"
                    style={{
                      backgroundColor: isCurrent
                        ? 'var(--accent)'
                        : 'var(--bg-surface)',
                      color: isCurrent
                        ? 'var(--accent-text)'
                        : 'var(--text-secondary)',
                    }}
                  >
                    {toBanglaDigits(step.order)}
                  </span>
                }
                title={
                  <span className="flex items-center gap-1.5 flex-wrap">
                    <span style={{ color: isCurrent ? 'var(--accent)' : undefined }}>
                      {step.titleBn}
                    </span>
                    {step.isOptional && (
                      <Badge variant="gold" size="sm">
                        ঐচ্ছিক
                      </Badge>
                    )}
                  </span>
                }
                subtitle={`${step.phaseBn} • ${step.rulingBadgeBn} • ${toBanglaDigits(step.variants.length)}টি সহীহ রূপ`}
                trailing={
                  <ChevronRight
                    className="w-4 h-4 shrink-0"
                    style={{
                      color: isCurrent ? 'var(--accent)' : 'var(--text-muted)',
                    }}
                  />
                }
                onClick={() => {
                  pendingSheetStepRef.current = idx;
                  setIndexSheetOpen(false);
                }}
              />
            );
          })}
        </div>
      </BottomSheet>
    </div>
  );
}
