import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Sparkles,
} from 'lucide-react';
import {
  ASMA_MAP,
  ASMA_UL_HUSNA,
  ASMA_UL_HUSNA_HADITH_BN,
  searchAsmaNames,
  type AsmaName,
} from '../data/asmaUlHusna';
import { recordDhikirDelta } from '../db/database';
import type { AsmaTabRoute } from '../router';
import { normalizeIndoPakText, toBanglaDigits } from '../utils/formatters';
import {
  SoftSearchInput,
  TopBar,
  UnderlineTabs,
  type UnderlineTabOption,
} from './NavigationChrome';
import { TasbihCounterSheet } from './TasbihCounterSheet';
import { useToast } from './ToastProvider';
import {
  Badge,
  BottomSheet,
  Button,
  Callout,
  Chip,
  Divider,
  EmptyState,
  IconButton,
  PillButton,
  ProgressBar,
} from './ui';

interface AsmaUlHusnaViewProps {
  initialTab?: AsmaTabRoute;
  focusId?: string;
  bookmarkedIds: string[];
  memorizedIds: string[];
  onToggleBookmark: (id: string) => void | Promise<void>;
  onToggleMemorized: (id: string) => void | Promise<void>;
  onChangeTab?: (tab: AsmaTabRoute) => void;
  onSelectItem?: (asmaId: string | null) => void;
  onOpenSurah: (surahId: number, ayah: number) => void;
  onBack: () => void;
}

const DHIKIR_TARGETS = [33, 99, 100] as const;

export function AsmaUlHusnaView({
  initialTab,
  focusId,
  bookmarkedIds,
  memorizedIds,
  onToggleBookmark,
  onToggleMemorized,
  onChangeTab,
  onSelectItem,
  onOpenSurah,
  onBack,
}: AsmaUlHusnaViewProps) {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<AsmaTabRoute>(initialTab ?? 'all');
  const [query, setQuery] = useState('');
  const [selectedName, setSelectedName] = useState<AsmaName | null>(null);
  const lastRenderedNameRef = useRef<AsmaName | null>(null);
  if (selectedName) {
    lastRenderedNameRef.current = selectedName;
  }
  const [copied, setCopied] = useState(false);

  // Dhikir / Tasbih state
  const [dhikirTargetCount, setDhikirTargetCount] = useState<number>(33);
  const [dhikirName, setDhikirName] = useState<AsmaName | null>(null);
  const [dhikirCount, setDhikirCount] = useState(0);
  const dhikirCountRef = useRef(0);
  const onSelectItemRef = useRef(onSelectItem);
  onSelectItemRef.current = onSelectItem;

  useEffect(() => {
    if (focusId && ASMA_MAP[focusId]) {
      // Canonicalize URL to `/asma` first so BottomSheet's history entry sits cleanly over `/asma`
      onSelectItemRef.current?.(null);
      setDhikirName(null);
      setCopied(false);
      setSelectedName(ASMA_MAP[focusId]);
    }
  }, [focusId]);

  useEffect(() => {
    setActiveTab(initialTab ?? 'all');
  }, [initialTab]);

  const bookmarkedSet = useMemo(() => new Set(bookmarkedIds), [bookmarkedIds]);
  const memorizedSet = useMemo(() => new Set(memorizedIds), [memorizedIds]);

  const memorizedCount = useMemo(
    () => ASMA_UL_HUSNA.filter((n) => memorizedSet.has(n.id)).length,
    [memorizedSet]
  );
  const savedCount = useMemo(
    () => ASMA_UL_HUSNA.filter((n) => bookmarkedSet.has(n.id)).length,
    [bookmarkedSet]
  );
  const memorizedPercent = Math.round((memorizedCount / ASMA_UL_HUSNA.length) * 100);

  const tabs: UnderlineTabOption<AsmaTabRoute>[] = useMemo(
    () => [
      { id: 'all', label: 'সব নাম', count: toBanglaDigits(ASMA_UL_HUSNA.length) },
      {
        id: 'memorized',
        label: 'মুখস্থ',
        count: memorizedCount > 0 ? toBanglaDigits(memorizedCount) : undefined,
      },
      {
        id: 'saved',
        label: 'সংরক্ষিত',
        count: savedCount > 0 ? toBanglaDigits(savedCount) : undefined,
      },
    ],
    [memorizedCount, savedCount]
  );

  const filteredNames = useMemo(() => {
    const searched = searchAsmaNames(query);
    if (activeTab === 'memorized') {
      return searched.filter((n) => memorizedSet.has(n.id));
    }
    if (activeTab === 'saved') {
      return searched.filter((n) => bookmarkedSet.has(n.id));
    }
    return searched;
  }, [query, activeTab, memorizedSet, bookmarkedSet]);

  const handleSelectTab = (next: AsmaTabRoute) => {
    setActiveTab(next);
    onChangeTab?.(next);
  };

  const handleCopy = async (item: AsmaName) => {
    const lines = [
      `${toBanglaDigits(item.order)}. ${item.arabic} (${item.transliterationBn})`,
      `অর্থ: ${item.meaningBn}`,
      item.explanationBn,
      item.quranRef ? `সূত্র: ${item.quranRef.labelBn}` : '',
    ].filter(Boolean);
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      toast.success('নাম ও বিবরণ কপি করা হয়েছে');
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.warning('কপি করা যায়নি');
    }
  };

  const openNameDetail = (item: AsmaName) => {
    setDhikirName(null);
    setCopied(false);
    setSelectedName(item);
  };

  const closeNameDetail = () => {
    setSelectedName(null);
  };

  const handleOpenDhikir = (item: AsmaName) => {
    setSelectedName(null);
    dhikirCountRef.current = 0;
    setDhikirCount(0);
    setDhikirName(item);
  };

  const handleDhikirIncrement = () => {
    if (!dhikirName) return;
    const next = dhikirCountRef.current + 1;
    dhikirCountRef.current = next;
    setDhikirCount(next);
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(next === dhikirTargetCount ? [20, 40, 20] : 12);
    }
    void recordDhikirDelta({ duaId: dhikirName.id, delta: 1 });
  };

  const handleDhikirDecrement = () => {
    if (!dhikirName || dhikirCountRef.current <= 0) return;
    const next = dhikirCountRef.current - 1;
    dhikirCountRef.current = next;
    setDhikirCount(next);
    void recordDhikirDelta({ duaId: dhikirName.id, delta: -1 });
  };

  const handleDhikirReset = () => {
    dhikirCountRef.current = 0;
    setDhikirCount(0);
  };

  const displayName = selectedName ?? lastRenderedNameRef.current;
  const selectedIndex = displayName
    ? ASMA_UL_HUSNA.findIndex((n) => n.id === displayName.id)
    : -1;
  const prevName = selectedIndex > 0 ? ASMA_UL_HUSNA[selectedIndex - 1] : null;
  const nextName =
    selectedIndex >= 0 && selectedIndex < ASMA_UL_HUSNA.length - 1
      ? ASMA_UL_HUSNA[selectedIndex + 1]
      : null;

  const isSelectedSaved = displayName ? bookmarkedSet.has(displayName.id) : false;
  const isSelectedMemorized = displayName ? memorizedSet.has(displayName.id) : false;

  return (
    <div className={`min-h-dvh paper-frame ${dhikirName ? 'pb-[54dvh]' : 'pb-16'}`}>
      <TopBar
        mode="sticky"
        surface="tinted"
        onBack={onBack}
        backLabel="ফিরে যান"
        title="আল্লাহর ৯৯ নাম"
        subtitle={`আসমাউল হুসনা • ${toBanglaDigits(memorizedCount)}/৯৯ মুখস্থ`}
      />

      {/* Tinted Sub-Header Band: Progress + Search */}
      <section className="w-full" style={{ backgroundColor: 'var(--bg-surface)' }}>
        <div className="max-w-2xl mx-auto px-5 pt-3 pb-6 space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 text-[13px] sm:text-xs">
              <span style={{ color: 'var(--text-secondary)' }}>
                মুখস্থ অগ্রগতি: <strong className="tabular-nums text-primary">{toBanglaDigits(memorizedCount)} / ৯৯</strong>
              </span>
              <span className="font-semibold tabular-nums text-accent">
                {toBanglaDigits(memorizedPercent)}%
              </span>
            </div>
            <ProgressBar value={memorizedPercent} />
            <p
              className="text-[13px] sm:text-[11px] leading-relaxed"
              style={{ color: 'var(--text-muted)' }}
            >
              {ASMA_UL_HUSNA_HADITH_BN}
            </p>
          </div>

          <SoftSearchInput
            elevated
            value={query}
            onChange={setQuery}
            placeholder="নাম, উচ্চারণ, অর্থ বা নম্বর (১–৯৯) খুঁজুন..."
          />
        </div>
      </section>

      {/* Main Open Editorial List */}
      <main className="max-w-2xl mx-auto px-5 pt-4 space-y-3">
        <UnderlineTabs
          value={activeTab}
          onChange={handleSelectTab}
          ariaLabel="আসমাউল হুসনা বিভাগ"
          tabs={tabs}
        />

        {filteredNames.length === 0 ? (
          <EmptyState
            icon={<Sparkles className="w-5 h-5" />}
            title={
              activeTab === 'memorized'
                ? 'এখনো কোনো নাম মুখস্থ চিহ্নিত করা হয়নি'
                : activeTab === 'saved'
                  ? 'এখনো কোনো নাম সংরক্ষণ করা হয়নি'
                  : 'কোনো নাম পাওয়া যায়নি'
            }
            description={
              activeTab === 'memorized'
                ? 'যেকোনো নামের ওপর ট্যাপ করে “মুখস্থ হয়েছে” চিহ্নিত করলে এখানে তালিকাভুক্ত হবে।'
                : activeTab === 'saved'
                  ? 'পছন্দের বা নিয়মিত জিকিরের নামগুলো সংরক্ষণ করে রাখুন।'
                  : 'অন্য কোনো শব্দ বা নম্বর দিয়ে খুঁজে দেখুন।'
            }
          />
        ) : (
          <div>
            {filteredNames.map((item, idx) => {
              const isMemorized = memorizedSet.has(item.id);
              const isSaved = bookmarkedSet.has(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openNameDetail(item)}
                  className={`w-full min-h-[64px] py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer transition-opacity active:opacity-75 ${
                    idx > 0 ? 'sukoon-divider-soft-top' : ''
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <span
                      className="w-7 text-sm sm:text-xs font-medium tabular-nums shrink-0 pt-0.5"
                      style={{ color: 'var(--accent)' }}
                    >
                      {toBanglaDigits(item.order)}.
                    </span>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[15px] sm:text-sm font-semibold leading-snug text-primary">
                          {item.transliterationBn}
                        </span>
                        {isMemorized && (
                          <CheckCircle2
                            className="w-3.5 h-3.5 shrink-0 text-accent"
                            aria-label="মুখস্থ"
                          />
                        )}
                        {isSaved && (
                          <Bookmark
                            className="w-3.5 h-3.5 shrink-0 text-gold"
                            fill="currentColor"
                            aria-label="সংরক্ষিত"
                          />
                        )}
                      </div>
                      <p
                        className="text-[13px] sm:text-xs leading-snug truncate"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {item.meaningBn}
                      </p>
                    </div>
                  </div>

                  <span
                    dir="rtl"
                    lang="ar"
                    className="font-indopak text-2xl sm:text-[1.65rem] leading-none shrink-0"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {normalizeIndoPakText(item.arabic)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </main>

      {/* Name Detail BottomSheet */}
      <BottomSheet
        open={Boolean(selectedName)}
        onClose={closeNameDetail}
        title={displayName ? displayName.transliterationBn : ''}
        subtitle={
          displayName
            ? `নাম ${toBanglaDigits(displayName.order)} / ৯৯ • ${displayName.meaningBn}`
            : undefined
        }
        icon={<Sparkles className="w-4 h-4" />}
        footer={
          displayName ? (
            <>
              <Button
                variant="subtle"
                size="md"
                shape="compact"
                disabled={!prevName}
                onClick={() => prevName && openNameDetail(prevName)}
                className="flex-1"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>পূর্ববর্তী</span>
              </Button>
              <Button
                variant="subtle"
                size="md"
                shape="compact"
                disabled={!nextName}
                onClick={() => nextName && openNameDetail(nextName)}
                className="flex-1"
              >
                <span>পরবর্তী</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
            </>
          ) : undefined
        }
      >
        {displayName && (
          <div className="space-y-5">
            {/* Calligraphic Hero */}
            <div className="text-center py-2 space-y-2">
              <div className="flex items-center justify-center gap-2">
                <Badge variant="accent">
                  নাম {toBanglaDigits(displayName.order)} / ৯৯
                </Badge>
                {isSelectedMemorized && (
                  <Badge variant="gold">
                    <Check className="w-3 h-3 stroke-[2.8]" />
                    মুখস্থ
                  </Badge>
                )}
              </div>

              <p
                dir="rtl"
                lang="ar"
                className="font-indopak text-4xl sm:text-[2.75rem] leading-[1.7] pt-1"
                style={{ color: 'var(--text-primary)' }}
              >
                {normalizeIndoPakText(displayName.arabic)}
              </p>

              <div className="space-y-0.5">
                <h3 className="text-lg font-semibold text-primary">
                  {displayName.transliterationBn}
                </h3>
                <p className="text-sm font-medium text-accent">
                  {displayName.meaningBn}
                </p>
              </div>
            </div>

            {/* Quick Actions: Memorize, Bookmark, Copy */}
            <div className="flex items-center justify-center gap-2 flex-wrap">
              <PillButton
                variant={isSelectedMemorized ? 'soft' : 'subtle'}
                size="sm"
                onClick={() => void onToggleMemorized(displayName.id)}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{isSelectedMemorized ? 'মুখস্থ হয়েছে' : 'মুখস্থ মার্ক করুন'}</span>
              </PillButton>

              <IconButton
                variant="surface"
                active={isSelectedSaved}
                label={isSelectedSaved ? 'সংরক্ষণ সরান' : 'সংরক্ষণ করুন'}
                onClick={() => void onToggleBookmark(displayName.id)}
              >
                <Bookmark
                  className="w-4 h-4"
                  fill={isSelectedSaved ? 'currentColor' : 'none'}
                />
              </IconButton>

              <IconButton
                variant="surface"
                active={copied}
                label="কপি করুন"
                onClick={() => void handleCopy(displayName)}
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              </IconButton>
            </div>

            <Divider variant="section" />

            {/* Explanation */}
            <div className="space-y-1.5">
              <h4 className="text-sm sm:text-xs font-semibold text-primary">
                সংক্ষিপ্ত ব্যাখ্যা
              </h4>
              <p className="text-sm leading-relaxed text-secondary">
                {displayName.explanationBn}
              </p>
            </div>

            {/* Practical Dua / Reflection Benefit */}
            <Callout variant="accent" title="আমল ও দুআয় ব্যবহার">
              {displayName.benefitBn}
            </Callout>

            {/* Dhikir / Tasbih Trigger Strip */}
            <div className="rounded-2xl p-4 bg-surface space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <div className="text-sm sm:text-xs font-semibold text-primary">
                    এই নামের জিকির করুন
                  </div>
                  <div className="text-[13px] sm:text-[11px] text-muted mt-0.5">
                    {displayName.yaTransliterationBn} •{' '}
                    <span dir="rtl" lang="ar" className="font-indopak text-sm">
                      {normalizeIndoPakText(displayName.yaArabic)}
                    </span>
                  </div>
                </div>
                <PillButton
                  variant="primary"
                  size="sm"
                  onClick={() => handleOpenDhikir(displayName)}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>জিকির শুরু ({toBanglaDigits(dhikirTargetCount)})</span>
                </PillButton>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs text-muted mr-1">লক্ষ্য:</span>
                {DHIKIR_TARGETS.map((n) => (
                  <Chip
                    key={n}
                    size="sm"
                    surface="elevated"
                    selected={dhikirTargetCount === n}
                    onClick={() => setDhikirTargetCount(n)}
                    className="tabular-nums"
                  >
                    {toBanglaDigits(n)} বার
                  </Chip>
                ))}
              </div>
            </div>

            {/* Quran Reference Jump */}
            {displayName.quranRef && (
              <button
                type="button"
                onClick={() => {
                  const ref = displayName.quranRef!;
                  setSelectedName(null);
                  onOpenSurah(ref.surahId, ref.ayah);
                }}
                className="w-full min-h-[46px] px-4 py-3 rounded-2xl bg-surface flex items-center justify-between gap-3 text-left cursor-pointer transition-opacity active:opacity-75"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <BookOpen className="w-4 h-4 shrink-0 text-accent" />
                  <div className="min-w-0">
                    <div className="text-xs text-muted">কুরআনের সূত্র</div>
                    <div className="text-sm font-medium text-primary truncate">
                      {displayName.quranRef.labelBn}
                    </div>
                  </div>
                </div>
                <span className="text-xs font-semibold text-accent shrink-0">
                  পড়ুন →
                </span>
              </button>
            )}
          </div>
        )}
      </BottomSheet>

      {/* Non-blocking Tasbih Counter Sheet for Dhikir */}
      <TasbihCounterSheet
        open={Boolean(dhikirName)}
        onClose={() => setDhikirName(null)}
        title={
          dhikirName
            ? `${dhikirName.yaTransliterationBn} • ${normalizeIndoPakText(dhikirName.yaArabic)}`
            : 'জিকির গণনা'
        }
        count={dhikirCount}
        target={dhikirTargetCount}
        onIncrement={handleDhikirIncrement}
        onDecrement={handleDhikirDecrement}
        onReset={handleDhikirReset}
      />
    </div>
  );
}
