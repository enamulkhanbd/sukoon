import { useMemo, useState } from 'react';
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
  Sparkles,
  Users,
} from 'lucide-react';
import type {
  NamazPrayerCategory,
  NamazSpecialPrayerId,
  NamazStepId,
} from '../data/namazGuideIds';
import {
  DAILY_FIVE_WAQT_SUMMARY,
  NAMAZ_PRAYER_CATEGORY_LIST,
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
  IconButton,
  ListRow,
} from './ui';

const CATEGORY_VISUALS: Record<
  NamazPrayerCategory,
  {
    indexBn: string;
    tone: 'accent' | 'gold';
    icon: typeof Users;
  }
> = {
  obligatory: { indexBn: '০১', tone: 'accent', icon: Users },
  'sunnah-nafl': { indexBn: '০২', tone: 'gold', icon: MoonStar },
  'special-occasion': { indexBn: '০৩', tone: 'accent', icon: Compass },
  'practical-fiqh': { indexBn: '০৪', tone: 'gold', icon: Scale },
};

interface NamazPrayersTabProps {
  selectedPrayerId?: NamazSpecialPrayerId;
  settings: Settings;
  onSelectPrayer: (prayerId?: NamazSpecialPrayerId) => void;
  onJumpToStep: (stepId: NamazStepId) => void;
  onOpenSurah: (surahId: number, startAyah?: number) => void;
  onOpenQaza?: () => void;
}

type CategoryFilter = 'all' | NamazPrayerCategory;

export function NamazPrayersTab({
  selectedPrayerId,
  settings,
  onSelectPrayer,
  onJumpToStep,
  onOpenSurah,
  onOpenQaza,
}: NamazPrayersTabProps) {
  const toast = useToast();
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [waqtChartOpen, setWaqtChartOpen] = useState(false);
  const [copiedDuaId, setCopiedDuaId] = useState<string | null>(null);

  const arabicFontSize = Math.min(72, Math.max(18, settings.fontSize));
  const showTransliteration = settings.showDuaTransliteration ?? true;

  const activeGuide: NamazSpecialPrayerGuide | undefined = selectedPrayerId
    ? NAMAZ_SPECIAL_PRAYER_MAP[selectedPrayerId]
    : undefined;

  const visibleCategories = useMemo(() => {
    const categories =
      categoryFilter === 'all'
        ? NAMAZ_PRAYER_CATEGORY_LIST
        : NAMAZ_PRAYER_CATEGORY_LIST.filter((c) => c.id === categoryFilter);

    return categories.map((cat) => ({
      ...cat,
      prayers: NAMAZ_SPECIAL_PRAYERS.filter((p) => p.category === cat.id),
    }));
  }, [categoryFilter]);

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

    return (
      <main className="flex-1 w-full max-w-2xl mx-auto px-5 pt-4 pb-16 space-y-6">
        {/* Back to list link */}
        <div>
          <button
            type="button"
            onClick={() => onSelectPrayer(undefined)}
            className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer transition-opacity hover:opacity-80"
            style={{ color: 'var(--accent)' }}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>সকল নামাজের তালিকায় ফিরুন</span>
          </button>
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

        {/* Footer Back CTA */}
        <div className="pt-2">
          <Divider variant="section" />
          <div className="pt-4 flex justify-start">
            <Button
              variant="subtle"
              size="sm"
              shape="pill"
              onClick={() => onSelectPrayer(undefined)}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>সব নামাজের তালিকায় ফিরুন</span>
            </Button>
          </div>
        </div>
      </main>
    );
  }

  // ==================== LIST / DIRECTORY VIEW ====================
  return (
    <main className="flex-1 w-full max-w-2xl mx-auto px-5 pt-5 pb-16 space-y-6">
      {/* Category Filter Chips */}
      <div
        role="group"
        aria-label="নামাজের শ্রেণি"
        className="flex items-center gap-2 overflow-x-auto no-scrollbar -mx-5 px-5 pb-0.5"
      >
        <Chip
          selected={categoryFilter === 'all'}
          size="md"
          surface="surface"
          onClick={() => setCategoryFilter('all')}
          className="shrink-0"
        >
          <span>সবগুলো</span>
          <span className="tabular-nums opacity-80">
            ({toBanglaDigits(NAMAZ_SPECIAL_PRAYERS.length)})
          </span>
        </Chip>
        {NAMAZ_PRAYER_CATEGORY_LIST.map((cat) => {
          const count = NAMAZ_SPECIAL_PRAYERS.filter(
            (p) => p.category === cat.id
          ).length;
          return (
            <Chip
              key={cat.id}
              selected={categoryFilter === cat.id}
              size="md"
              surface="surface"
              onClick={() => setCategoryFilter(cat.id)}
              className="shrink-0"
            >
              <span>{cat.chipLabelBn}</span>
              <span className="tabular-nums opacity-80">
                ({toBanglaDigits(count)})
              </span>
            </Chip>
          );
        })}
      </div>

      {/* Collapsible 5-Waqt Daily Rakat & Time Summary Chart */}
      {categoryFilter === 'all' && (
        <div
          className="rounded-2xl px-4"
          style={{ backgroundColor: 'var(--bg-surface)' }}
        >
          <Accordion
            icon={<Clock className="w-4 h-4" />}
            title="দৈনন্দিন ৫ ওয়াক্ত নামাজের রাকাত ও ওয়াক্ত"
            subtitle="ফজর থেকে এশা — ফরজ ১৭, সুন্নাত-এ-মুআক্কাদা ১২ ও বিতর ৩ রাকাত"
            badge={
              <Badge variant="accent" size="sm">
                ৫ ওয়াক্ত
              </Badge>
            }
            open={waqtChartOpen}
            onToggle={() => setWaqtChartOpen((prev) => !prev)}
            variant="editorial"
          >
            <div className="pt-1 pb-3">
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
      )}

      {/* Categorized Open-Editorial Prayer Directory */}
      <div className="space-y-9 pt-1">
        {visibleCategories.map((cat) => {
          const visual = CATEGORY_VISUALS[cat.id];
          const GroupIcon = visual.icon;
          const toneColor =
            visual.tone === 'gold' ? 'var(--gold)' : 'var(--accent)';
          const toneSoft =
            visual.tone === 'gold' ? 'var(--gold-soft)' : 'var(--accent-soft)';

          return (
            <section key={cat.id} className="space-y-1.5">
              {/* Distinct Tonal Group Header Band (no heavy card border) */}
              <div
                className="rounded-2xl px-4 py-3.5 flex items-start gap-3"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderLeft: `3px solid ${toneColor}`,
                }}
              >
                <span
                  className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 mt-0.5"
                  style={{
                    backgroundColor: toneSoft,
                    color: toneColor,
                  }}
                  aria-hidden="true"
                >
                  <GroupIcon className="w-4 h-4" />
                </span>

                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-[11px] font-semibold tracking-wide"
                      style={{ color: toneColor }}
                    >
                      বিভাগ {visual.indexBn}
                    </span>
                    <Badge variant={visual.tone} size="sm">
                      {toBanglaDigits(cat.prayers.length)}টি
                    </Badge>
                  </div>
                  <h2 className="text-[17px] font-bold leading-snug">
                    {cat.titleBn}
                  </h2>
                  <p
                    className="text-xs leading-relaxed"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {cat.subtitleBn}
                  </p>
                </div>
              </div>

              {/* Per-Group Numbered Editorial Rows */}
              <div className="px-0.5">
                {cat.prayers.map((prayer, idx) => (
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
                          {prayer.rakatBn}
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
                ))}
              </div>
            </section>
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
    </main>
  );
}
