import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  Clock,
  Compass,
  Copy,
  Info,
  Layers,
  MoonStar,
  Scale,
  Search,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type {
  NamazPrayerCategory,
  NamazSpecialPrayerId,
  NamazStepId,
} from '../data/namazGuideIds';
import {
  DAILY_FIVE_WAQT_SUMMARY,
  NAMAZ_PRAYER_CATEGORY_LIST,
  NAMAZ_PRAYER_META_MAP,
  NAMAZ_SPECIAL_PRAYER_MAP,
  NAMAZ_SPECIAL_PRAYERS,
  type NamazPrayerDuaItem,
  type NamazSpecialPrayerGuide,
} from '../data/namazPrayers';
import type { Settings } from '../db/database';
import { normalizeIndoPakText, toBanglaDigits } from '../utils/formatters';
import { useToast } from './ToastProvider';
import {
  Accordion,
  Badge,
  Button,
  Callout,
  Chip,
  Divider,
  EmptyState,
  IconButton,
  ListRow,
} from './ui';

type AccordionSectionKey = 'daily-five-waqt' | NamazPrayerCategory;

const ALL_SECTION_KEYS: readonly AccordionSectionKey[] = [
  'daily-five-waqt',
  ...NAMAZ_PRAYER_CATEGORY_LIST.map((c) => c.id),
];

const CATEGORY_VISUALS: Record<
  NamazPrayerCategory,
  {
    tone: 'accent' | 'gold';
    icon: typeof Users;
  }
> = {
  obligatory: { tone: 'accent', icon: Users },
  'sunnah-nafl': { tone: 'gold', icon: MoonStar },
  'special-occasion': { tone: 'accent', icon: Compass },
  'practical-fiqh': { tone: 'gold', icon: Scale },
};

interface NamazPrayersTabProps {
  selectedPrayerId?: NamazSpecialPrayerId;
  settings: Settings;
  onSelectPrayer: (
    prayerId?: NamazSpecialPrayerId,
    options?: { replace?: boolean }
  ) => void;
  onBackToList?: () => void;
  onJumpToStep: (stepId: NamazStepId) => void;
  onOpenSurah: (surahId: number, startAyah?: number) => void;
  onOpenQaza?: () => void;
}

export function NamazPrayersTab({
  selectedPrayerId,
  settings,
  onSelectPrayer,
  onBackToList,
  onJumpToStep,
  onOpenSurah,
  onOpenQaza,
}: NamazPrayersTabProps) {
  const toast = useToast();
  const [searchQuery, setSearchQuery] = useState('');
  const [openSections, setOpenSections] = useState<
    Record<AccordionSectionKey, boolean>
  >({
    'daily-five-waqt': false,
    obligatory: false,
    'sunnah-nafl': false,
    'special-occasion': false,
    'practical-fiqh': false,
  });
  const [copiedDuaId, setCopiedDuaId] = useState<string | null>(null);
  const siblingChipRefs = useRef<Record<string, HTMLSpanElement | null>>({});

  const arabicFontSize = Math.min(72, Math.max(18, settings.fontSize));
  const showTransliteration = settings.showDuaTransliteration ?? true;

  const activeGuide: NamazSpecialPrayerGuide | undefined = selectedPrayerId
    ? NAMAZ_SPECIAL_PRAYER_MAP[selectedPrayerId]
    : undefined;

  // Ensure the active prayer's category is expanded when returning to the directory
  useEffect(() => {
    if (!activeGuide) return;
    setOpenSections((prev) =>
      prev[activeGuide.category]
        ? prev
        : { ...prev, [activeGuide.category]: true }
    );
  }, [activeGuide]);

  // Auto-center the active sibling chip in detail view
  useEffect(() => {
    if (!activeGuide) return;
    const chipEl = siblingChipRefs.current[activeGuide.id];
    if (chipEl && typeof chipEl.scrollIntoView === 'function') {
      chipEl.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }
  }, [activeGuide]);

  const categorizedPrayers = useMemo(() => {
    return NAMAZ_PRAYER_CATEGORY_LIST.map((cat) => ({
      ...cat,
      prayers: NAMAZ_SPECIAL_PRAYERS.filter((p) => p.category === cat.id),
    }));
  }, []);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const searchResults = useMemo(() => {
    if (!normalizedQuery) return [];
    const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
    return NAMAZ_SPECIAL_PRAYERS.filter((prayer) => {
      const meta = NAMAZ_PRAYER_META_MAP[prayer.id];
      const haystack = [
        prayer.titleBn,
        prayer.subtitleBn,
        prayer.rulingBadgeBn,
        meta?.rakatShortBn ?? '',
        meta?.searchKeywords ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return tokens.every((token) => haystack.includes(token));
    });
  }, [normalizedQuery]);

  const allExpanded = ALL_SECTION_KEYS.every((key) => openSections[key]);

  const toggleSection = (key: AccordionSectionKey) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleAllSections = () => {
    const nextState = !allExpanded;
    setOpenSections({
      'daily-five-waqt': nextState,
      obligatory: nextState,
      'sunnah-nafl': nextState,
      'special-occasion': nextState,
      'practical-fiqh': nextState,
    });
  };

  const handleBackToList = () => {
    if (onBackToList) {
      onBackToList();
    } else {
      onSelectPrayer(undefined);
    }
  };

  const handleCopyDua = async (
    guide: NamazSpecialPrayerGuide,
    dua: NamazPrayerDuaItem
  ) => {
    const text = [
      `${guide.titleBn} — ${dua.titleBn}`,
      dua.arabic,
      dua.transliteration,
      dua.translationBn,
      `সূত্র: ${dua.reference}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopiedDuaId(dua.id);
      toast.success('দুআ কপি করা হয়েছে');
      window.setTimeout(() => {
        setCopiedDuaId((curr) => (curr === dua.id ? null : curr));
      }, 1800);
    } catch {
      toast.warning('কপি করা যায়নি');
    }
  };

  // ==================== DETAIL VIEW ====================
  if (activeGuide) {
    const categoryMeta = NAMAZ_PRAYER_CATEGORY_LIST.find(
      (c) => c.id === activeGuide.category
    );
    const siblingPrayers = NAMAZ_SPECIAL_PRAYERS.filter(
      (p) => p.category === activeGuide.category
    );
    const currentIndexInCategory = siblingPrayers.findIndex(
      (p) => p.id === activeGuide.id
    );
    const prevPrayer =
      currentIndexInCategory > 0
        ? siblingPrayers[currentIndexInCategory - 1]
        : undefined;
    const nextPrayer =
      currentIndexInCategory >= 0 &&
      currentIndexInCategory < siblingPrayers.length - 1
        ? siblingPrayers[currentIndexInCategory + 1]
        : undefined;

    return (
      <main className="flex-1 w-full max-w-2xl mx-auto px-5 pt-4 pb-16 space-y-6">
        {/* Compact Breadcrumb & In-Category Position */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 min-w-0">
              <button
                type="button"
                onClick={handleBackToList}
                className="inline-flex items-center gap-1.5 min-h-[36px] text-xs font-medium cursor-pointer transition-opacity hover:opacity-80 shrink-0"
                style={{ color: 'var(--accent)' }}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>সকল নামাজ</span>
              </button>
              {categoryMeta && (
                <>
                  <span
                    className="text-xs shrink-0"
                    style={{ color: 'var(--text-muted)' }}
                    aria-hidden="true"
                  >
                    /
                  </span>
                  <span
                    className="text-xs truncate"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {categoryMeta.chipLabelBn}
                  </span>
                </>
              )}
            </div>
            {currentIndexInCategory >= 0 && (
              <span
                className="text-xs font-medium tabular-nums shrink-0"
                style={{ color: 'var(--text-muted)' }}
              >
                {toBanglaDigits(currentIndexInCategory + 1)} /{' '}
                {toBanglaDigits(siblingPrayers.length)}
              </span>
            )}
          </div>

          {/* Sibling Prayers Quick-Switch Strip */}
          {siblingPrayers.length > 1 && (
            <nav
              aria-label="এই বিভাগের অন্যান্য নামাজ"
              className="flex items-center gap-1.5 overflow-x-auto no-scrollbar -mx-5 px-5 pr-8 pb-0.5 [mask-image:linear-gradient(to_right,black_92%,transparent_100%)]"
            >
              {siblingPrayers.map((sibling, idx) => {
                const isSelected = sibling.id === activeGuide.id;
                return (
                  <span
                    key={sibling.id}
                    ref={(el) => {
                      siblingChipRefs.current[sibling.id] = el;
                    }}
                    className="shrink-0"
                  >
                    <Chip
                      selected={isSelected}
                      size="sm"
                      surface="surface"
                      onClick={() => {
                        if (!isSelected) {
                          onSelectPrayer(sibling.id, { replace: true });
                        }
                      }}
                    >
                      <span className="tabular-nums opacity-80">
                        {toBanglaDigits(idx + 1)}.
                      </span>
                      <span>{sibling.titleBn}</span>
                    </Chip>
                  </span>
                );
              })}
            </nav>
          )}
        </div>

        {/* Title & Metadata Header */}
        <header className="space-y-2.5">
          <div className="flex items-center gap-1.5 flex-wrap">
            <Badge variant={activeGuide.rulingTone} size="sm">
              {activeGuide.rulingBadgeBn}
            </Badge>
            {categoryMeta && (
              <Badge variant="surface" size="sm">
                {categoryMeta.chipLabelBn}
              </Badge>
            )}
          </div>
          <h2 className="text-xl sm:text-2xl font-bold leading-snug">
            {activeGuide.titleBn}
          </h2>
          <p
            className="text-sm leading-relaxed"
            style={{ color: 'var(--text-secondary)' }}
          >
            {activeGuide.subtitleBn}
          </p>
        </header>

        {/* Compact Key Facts (Hairline editorial rows, no heavy box) */}
        <section aria-label="সংক্ষিপ্ত পরিচিতি">
          <Divider variant="section" />
          <dl className="m-0">
            <div className="py-3 flex items-start gap-3">
              <Layers
                className="w-4 h-4 shrink-0 mt-0.5"
                style={{ color: 'var(--accent)' }}
              />
              <div className="min-w-0 flex-1">
                <dt
                  className="text-[11px] font-semibold"
                  style={{ color: 'var(--text-muted)' }}
                >
                  রাকাত ও কাঠামো
                </dt>
                <dd className="text-sm font-medium mt-0.5 leading-relaxed">
                  {activeGuide.rakatBn}
                </dd>
              </div>
            </div>

            <div className="py-3 flex items-start gap-3 sukoon-divider-soft-top">
              <Clock
                className="w-4 h-4 shrink-0 mt-0.5"
                style={{ color: 'var(--accent)' }}
              />
              <div className="min-w-0 flex-1">
                <dt
                  className="text-[11px] font-semibold"
                  style={{ color: 'var(--text-muted)' }}
                >
                  ওয়াক্ত ও সময়
                </dt>
                <dd className="text-sm mt-0.5 leading-relaxed">
                  {activeGuide.timeBn}
                </dd>
              </div>
            </div>

            <div className="py-3 flex items-start gap-3 sukoon-divider-soft-top">
              <Users
                className="w-4 h-4 shrink-0 mt-0.5"
                style={{ color: 'var(--accent)' }}
              />
              <div className="min-w-0 flex-1">
                <dt
                  className="text-[11px] font-semibold"
                  style={{ color: 'var(--text-muted)' }}
                >
                  জামাত / একাকী
                </dt>
                <dd className="text-sm mt-0.5 leading-relaxed">
                  {activeGuide.congregationBn}
                </dd>
              </div>
            </div>
          </dl>
        </section>

        {/* Virtue Callout */}
        <Callout
          variant="accent"
          icon={<Sparkles className="w-4 h-4" />}
          title="ফযীলত ও গুরুত্ব"
        >
          <p className="leading-relaxed">{activeGuide.virtueBn}</p>
          <p
            className="text-[11px] mt-1.5 font-medium"
            style={{ color: 'var(--text-muted)' }}
          >
            সূত্র: {activeGuide.virtueReferenceBn}
          </p>
        </Callout>

        {/* Step-by-Step Practical Method */}
        <section className="space-y-3 pt-1">
          <Divider variant="section" />
          <div className="pt-2 space-y-0.5">
            <h3 className="text-base font-semibold leading-snug">
              ধাপে ধাপে আদায়ের নিয়ম
            </h3>
            <p
              className="text-xs leading-relaxed"
              style={{ color: 'var(--text-secondary)' }}
            >
              ক্রমানুযায়ী প্রতিটি ধাপ অনুসরণ করুন
            </p>
          </div>

          <ol className="list-none p-0 m-0">
            {activeGuide.steps.map((step, idx) => (
              <li
                key={step.id}
                className={`py-3.5 flex items-start gap-3 ${
                  idx > 0 ? 'sukoon-divider-soft-top' : ''
                }`}
              >
                <span
                  className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold tabular-nums shrink-0 mt-0.5"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent)',
                  }}
                >
                  {toBanglaDigits(idx + 1)}
                </span>

                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="text-[15px] font-semibold leading-snug">
                      {step.titleBn}
                    </h4>
                    {step.badgeBn && (
                      <Badge variant="surface" size="sm">
                        {step.badgeBn}
                      </Badge>
                    )}
                  </div>
                  <p
                    className="text-sm leading-relaxed"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {step.detailBn}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* Special Duas (if any) */}
        {activeGuide.duas && activeGuide.duas.length > 0 && (
          <section className="space-y-4 pt-1">
            <Divider variant="section" />
            <div className="pt-2 space-y-0.5">
              <h3 className="text-base font-semibold leading-snug">
                প্রয়োজনীয় দুআ ও তাসবীহ
              </h3>
              <p
                className="text-xs leading-relaxed"
                style={{ color: 'var(--text-secondary)' }}
              >
                আরবি, বাংলা উচ্চারণ, অনুবাদ ও হাদীসের সূত্রসহ
              </p>
            </div>

            <div className="space-y-5">
              {activeGuide.duas.map((dua, idx) => {
                const isCopied = copiedDuaId === dua.id;
                return (
                  <article
                    key={dua.id}
                    className={`space-y-3 ${
                      idx > 0 ? 'pt-5 sukoon-divider-soft-top' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-0.5">
                        <h4 className="text-[15px] font-semibold leading-snug">
                          {dua.titleBn}
                        </h4>
                        {dua.occasionBn && (
                          <p
                            className="text-xs leading-relaxed"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {dua.occasionBn}
                          </p>
                        )}
                      </div>
                      <IconButton
                        label="দুআ কপি করুন"
                        variant={isCopied ? 'accent' : 'surface'}
                        size="sm"
                        onClick={() => handleCopyDua(activeGuide, dua)}
                      >
                        {isCopied ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </IconButton>
                    </div>

                    <p
                      dir="rtl"
                      className="font-indopak text-right leading-[2.05] select-text pt-1"
                      style={{
                        fontSize: `${arabicFontSize}px`,
                        color: 'var(--text-primary)',
                      }}
                    >
                      {normalizeIndoPakText(dua.arabic)}
                    </p>

                    {showTransliteration && (
                      <p
                        className="text-sm leading-relaxed"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <span
                          className="font-semibold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          উচ্চারণ:{' '}
                        </span>
                        {dua.transliteration}
                      </p>
                    )}

                    <p
                      className="text-sm leading-relaxed"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      <span
                        className="font-semibold"
                        style={{ color: 'var(--accent)' }}
                      >
                        অর্থ:{' '}
                      </span>
                      {dua.translationBn}
                    </p>

                    <p
                      className="text-[11px] font-medium"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      সূত্র: {dua.reference}
                    </p>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* Important Notes & Cautions */}
        {activeGuide.importantNotesBn.length > 0 && (
          <section className="space-y-3 pt-1">
            <Divider variant="section" />
            <h3 className="pt-2 text-base font-semibold leading-snug">
              জরুরি মাসআলা ও সতর্কতা
            </h3>
            <ul className="list-none p-0 m-0 space-y-2.5">
              {activeGuide.importantNotesBn.map((note, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 text-sm leading-relaxed"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0 mt-2"
                    style={{ backgroundColor: 'var(--accent)' }}
                    aria-hidden="true"
                  />
                  <span>{note}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Respectful Fiqh Difference Note */}
        {activeGuide.fiqhNoteBn && (
          <Callout
            variant="surface"
            icon={<Scale className="w-4 h-4" />}
            title="অন্যান্য প্রামাণ্য ফিকহী মত"
          >
            {activeGuide.fiqhNoteBn}
          </Callout>
        )}

        {/* Related Deep-Link Action */}
        {activeGuide.relatedAction && (
          <div className="pt-2 space-y-3">
            <Divider variant="section" />
            <div className="pt-2 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold">
                  {activeGuide.relatedAction.labelBn}
                </p>
                <p
                  className="text-xs leading-relaxed"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {activeGuide.relatedAction.subtitleBn}
                </p>
              </div>
              <Button
                variant="soft"
                size="sm"
                shape="pill"
                className="shrink-0"
                onClick={() => {
                  const action = activeGuide.relatedAction;
                  if (!action) return;
                  if (action.type === 'qaza') {
                    onOpenQaza?.();
                  } else if (action.type === 'step') {
                    onJumpToStep(action.stepId);
                  } else if (action.type === 'surah') {
                    onOpenSurah(action.surahId, action.startAyah);
                  }
                }}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>খুলুন</span>
              </Button>
            </div>
          </div>
        )}

        {/* Footer Prev / Next Prayer & Back to Directory */}
        <footer className="pt-2 space-y-4">
          <Divider variant="section" />

          {(prevPrayer || nextPrayer) && (
            <div className="grid grid-cols-2 gap-2.5 pt-2">
              {prevPrayer ? (
                <button
                  type="button"
                  onClick={() => onSelectPrayer(prevPrayer.id, { replace: true })}
                  className="min-h-[56px] rounded-2xl px-3.5 py-2.5 text-left cursor-pointer transition-opacity active:opacity-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
                  style={{ backgroundColor: 'var(--bg-surface)' }}
                >
                  <span
                    className="inline-flex items-center gap-1 text-[11px] font-medium"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <ArrowLeft className="w-3 h-3" />
                    <span>পূর্ববর্তী</span>
                  </span>
                  <span className="block text-xs sm:text-sm font-semibold leading-snug mt-0.5 truncate">
                    {prevPrayer.titleBn}
                  </span>
                </button>
              ) : (
                <div aria-hidden="true" />
              )}

              {nextPrayer ? (
                <button
                  type="button"
                  onClick={() => onSelectPrayer(nextPrayer.id, { replace: true })}
                  className="min-h-[56px] rounded-2xl px-3.5 py-2.5 text-right cursor-pointer transition-opacity active:opacity-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
                  style={{ backgroundColor: 'var(--bg-surface)' }}
                >
                  <span
                    className="inline-flex items-center justify-end gap-1 text-[11px] font-medium"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <span>পরবর্তী</span>
                    <ArrowRight className="w-3 h-3" />
                  </span>
                  <span className="block text-xs sm:text-sm font-semibold leading-snug mt-0.5 truncate">
                    {nextPrayer.titleBn}
                  </span>
                </button>
              ) : (
                <div aria-hidden="true" />
              )}
            </div>
          )}

          <div className="flex justify-center pt-1">
            <Button
              variant="subtle"
              size="sm"
              shape="pill"
              onClick={handleBackToList}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>সব নামাজের তালিকায় ফিরুন</span>
            </Button>
          </div>
        </footer>
      </main>
    );
  }

  // ==================== LIST / DIRECTORY VIEW ====================
  return (
    <main className="flex-1 w-full max-w-2xl mx-auto px-5 pt-4 pb-16 space-y-5">
      {/* Instant Search Bar */}
      <div className="relative">
        <Search
          className="w-4 h-4 pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2"
          style={{ color: 'var(--text-muted)' }}
          aria-hidden="true"
        />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="নামাজ বা মাসআলা খুঁজুন... (জানাজা, বিতর, তাহাজ্জুদ, সাহু)"
          aria-label="নামাজ বা মাসআলা খুঁজুন"
          className="w-full min-h-[44px] sm:min-h-0 pl-10 pr-10 py-2.5 sm:py-2 rounded-2xl bg-surface text-primary text-base sm:text-sm border border-subtle outline-none transition-colors placeholder:text-muted focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/30"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label="খোঁজা মুছুন"
            className="w-8 h-8 rounded-full flex items-center justify-center absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer transition-opacity hover:opacity-80"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {normalizedQuery ? (
        /* ==================== SEARCH RESULTS VIEW ==================== */
        <section className="space-y-3" aria-label="খোঁজার ফলাফল">
          <div className="flex items-center justify-between gap-2">
            <p
              className="text-xs font-medium"
              style={{ color: 'var(--text-secondary)' }}
            >
              “{searchQuery.trim()}” —{' '}
              <span className="tabular-nums">
                {toBanglaDigits(searchResults.length)}টি
              </span>{' '}
              পাওয়া গেছে
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-xs font-medium cursor-pointer transition-opacity hover:opacity-80"
              style={{ color: 'var(--accent)' }}
            >
              সব বিভাগ দেখুন
            </button>
          </div>

          {searchResults.length > 0 ? (
            <div className="sukoon-divider-top">
              {searchResults.map((prayer, idx) => {
                const catMeta = NAMAZ_PRAYER_CATEGORY_LIST.find(
                  (c) => c.id === prayer.category
                );
                const visual = CATEGORY_VISUALS[prayer.category];
                const GroupIcon = visual.icon;
                const toneColor =
                  visual.tone === 'gold' ? 'var(--gold)' : 'var(--accent)';
                const toneSoft =
                  visual.tone === 'gold'
                    ? 'var(--gold-soft)'
                    : 'var(--accent-soft)';
                const shortRakat =
                  NAMAZ_PRAYER_META_MAP[prayer.id]?.rakatShortBn ??
                  prayer.rakatBn;

                return (
                  <ListRow
                    key={prayer.id}
                    divided={idx > 0}
                    leading={
                      <span
                        className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: toneSoft,
                          color: toneColor,
                        }}
                        aria-hidden="true"
                      >
                        <GroupIcon className="w-4 h-4" />
                      </span>
                    }
                    title={
                      <span className="flex items-center gap-1.5 flex-wrap">
                        <span>{prayer.titleBn}</span>
                        <Badge variant={prayer.rulingTone} size="sm">
                          {prayer.rulingBadgeBn}
                        </Badge>
                      </span>
                    }
                    subtitle={
                      <span className="block space-y-0.5">
                        <span className="block">{prayer.subtitleBn}</span>
                        <span
                          className="block text-[11px] font-medium"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {catMeta ? `${catMeta.chipLabelBn} • ` : ''}
                          {shortRakat}
                        </span>
                      </span>
                    }
                    trailing={
                      <ChevronRight
                        className="w-4 h-4 shrink-0"
                        style={{ color: 'var(--text-muted)' }}
                      />
                    }
                    onClick={() => onSelectPrayer(prayer.id)}
                  />
                );
              })}
            </div>
          ) : (
            <EmptyState
              compact
              icon={<Search className="w-5 h-5" />}
              title="কোনো নামাজ পাওয়া যায়নি"
              description="অন্য কোনো শব্দ দিয়ে খুঁজে দেখুন — যেমন: জানাজা, ঈদ, বিতর, তাহাজ্জুদ, কসর বা সাহু।"
              action={
                <Button
                  variant="soft"
                  size="sm"
                  shape="pill"
                  onClick={() => setSearchQuery('')}
                >
                  সব বিভাগ দেখুন
                </Button>
              }
            />
          )}
        </section>
      ) : (
        /* ==================== UNIFIED COLLAPSIBLE ACCORDIONS ==================== */
        <>
          <div className="flex items-center justify-between gap-2 px-0.5">
            <p
              className="text-xs font-medium tabular-nums"
              style={{ color: 'var(--text-muted)' }}
            >
              {toBanglaDigits(ALL_SECTION_KEYS.length)}টি বিভাগ •{' '}
              {toBanglaDigits(NAMAZ_SPECIAL_PRAYERS.length)}টি নামাজ ও মাসআলা
            </p>
            <button
              type="button"
              onClick={toggleAllSections}
              className="min-h-[32px] px-1 text-xs font-medium cursor-pointer transition-opacity hover:opacity-80"
              style={{ color: 'var(--accent)' }}
            >
              {allExpanded ? 'সব বন্ধ করুন' : 'সব খুলুন'}
            </button>
          </div>

          <div className="space-y-3">
            {/* 0. Daily 5-Waqt Rakat & Time Summary Accordion */}
            <div
              className="rounded-2xl px-4"
              style={{ backgroundColor: 'var(--bg-surface)' }}
            >
              <Accordion
                icon={
                  <span
                    className="w-9 h-9 rounded-full flex items-center justify-center"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent)',
                    }}
                    aria-hidden="true"
                  >
                    <Clock className="w-4 h-4" />
                  </span>
                }
                title="দৈনন্দিন ৫ ওয়াক্ত নামাজের রাকাত ও ওয়াক্ত"
                subtitle="ফজর থেকে এশা — ফরজ ১৭, সুন্নাত-এ-মুআক্কাদা ১২ ও বিতর ৩ রাকাত"
                badge={
                  <Badge variant="accent" size="sm">
                    ৫ ওয়াক্ত
                  </Badge>
                }
                open={openSections['daily-five-waqt']}
                onToggle={() => toggleSection('daily-five-waqt')}
                variant="editorial"
              >
                <div className="pt-1 pb-2 sukoon-divider-soft-top">
                  {DAILY_FIVE_WAQT_SUMMARY.map((row, idx) => (
                    <div
                      key={row.id}
                      className={`py-3 flex items-start justify-between gap-3 ${
                        idx > 0 ? 'sukoon-divider-soft-top' : ''
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[15px] font-semibold">
                            {row.waqtBn}
                          </span>
                          <Badge variant="surface" size="sm">
                            ফরজ {toBanglaDigits(row.farzRakat)}
                          </Badge>
                        </div>
                        <p className="text-xs leading-relaxed">
                          {row.breakdownBn}
                        </p>
                        <p
                          className="text-[11px] leading-relaxed"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          ওয়াক্ত: {row.timeWindowBn}
                        </p>
                      </div>
                      <span
                        className="text-xs font-semibold tabular-nums shrink-0 pt-0.5"
                        style={{ color: 'var(--accent)' }}
                      >
                        মোট {toBanglaDigits(row.totalRakat)}
                      </span>
                    </div>
                  ))}
                </div>
              </Accordion>
            </div>

            {/* 1–4. Categorized Prayer & Practical Fiqh Accordions */}
            {categorizedPrayers.map((cat) => {
              const visual = CATEGORY_VISUALS[cat.id];
              const GroupIcon = visual.icon;
              const toneColor =
                visual.tone === 'gold' ? 'var(--gold)' : 'var(--accent)';
              const toneSoft =
                visual.tone === 'gold'
                  ? 'var(--gold-soft)'
                  : 'var(--accent-soft)';

              return (
                <div
                  key={cat.id}
                  className="rounded-2xl px-4"
                  style={{ backgroundColor: 'var(--bg-surface)' }}
                >
                  <Accordion
                    icon={
                      <span
                        className="w-9 h-9 rounded-full flex items-center justify-center"
                        style={{
                          backgroundColor: toneSoft,
                          color: toneColor,
                        }}
                        aria-hidden="true"
                      >
                        <GroupIcon className="w-4 h-4" />
                      </span>
                    }
                    title={cat.titleBn}
                    subtitle={cat.subtitleBn}
                    badge={
                      <Badge variant={visual.tone} size="sm">
                        {toBanglaDigits(cat.prayers.length)}টি
                      </Badge>
                    }
                    open={openSections[cat.id]}
                    onToggle={() => toggleSection(cat.id)}
                    variant="editorial"
                  >
                    <div className="pt-1 pb-1 sukoon-divider-soft-top">
                      {cat.prayers.map((prayer, idx) => {
                        const shortRakat =
                          NAMAZ_PRAYER_META_MAP[prayer.id]?.rakatShortBn ??
                          prayer.rakatBn;

                        return (
                          <ListRow
                            key={prayer.id}
                            divided={idx > 0}
                            leading={
                              <span
                                className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold tabular-nums shrink-0"
                                style={{
                                  backgroundColor: toneSoft,
                                  color: toneColor,
                                }}
                              >
                                {toBanglaDigits(idx + 1)}
                              </span>
                            }
                            title={
                              <span className="flex items-center gap-1.5 flex-wrap">
                                <span>{prayer.titleBn}</span>
                                <Badge variant={prayer.rulingTone} size="sm">
                                  {prayer.rulingBadgeBn}
                                </Badge>
                              </span>
                            }
                            subtitle={
                              <span className="block space-y-0.5">
                                <span className="block">{prayer.subtitleBn}</span>
                                <span
                                  className="block text-[11px] font-medium"
                                  style={{ color: 'var(--text-muted)' }}
                                >
                                  {shortRakat}
                                </span>
                              </span>
                            }
                            trailing={
                              <ChevronRight
                                className="w-4 h-4 shrink-0"
                                style={{ color: 'var(--text-muted)' }}
                              />
                            }
                            onClick={() => onSelectPrayer(prayer.id)}
                          />
                        );
                      })}
                    </div>
                  </Accordion>
                </div>
              );
            })}
          </div>

          {/* Subtle Fiqh Methodology Note */}
          <Callout
            variant="surface"
            icon={<Info className="w-4 h-4" />}
            title="ফিকহী উপস্থাপনা"
          >
            এই গাইডে বাংলাদেশের প্রচলিত হানাফী ফিকহকে মূল ভিত্তি হিসেবে উপস্থাপন করা হয়েছে এবং প্রাসঙ্গিক স্থানে (যেমন ঈদের তাকবীর, জানাজা ও বিতর) অন্যান্য প্রামাণ্য হাদীস ও ফিকহী মতামত স্পষ্টভাবে উল্লেখ করা হয়েছে।
          </Callout>

          {/* Gentle Cross-link to Step-by-Step Daily Salah */}
          <div className="pt-1 space-y-3">
            <Divider variant="section" />
            <div className="pt-2 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium">
                  সাধারণ নামাজের ধাপ ও দুআ শিখুন
                </p>
                <p
                  className="text-xs leading-relaxed"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  তাকবীর থেকে সালাম পর্যন্ত ১৪ ধাপের সহীহ দুআ ও বিকল্প দেখুন
                </p>
              </div>
              <Button
                variant="subtle"
                size="sm"
                shape="pill"
                onClick={() => onJumpToStep('takbir')}
                className="shrink-0"
              >
                <span>ধাপে যান</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        </>
      )}
    </main>
  );
}
