import { useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, CheckCircle2, Sparkles } from 'lucide-react';
import {
  ASMA_MAP,
  ASMA_UL_HUSNA,
  ASMA_UL_HUSNA_HADITH_BN,
  searchAsmaNames,
  type AsmaName,
} from '../data/asmaUlHusna';
import type { AsmaTabRoute } from '../router';
import { normalizeIndoPakText, toBanglaDigits } from '../utils/formatters';
import { AsmaDetailSheet } from './AsmaDetailSheet';
import {
  SoftSearchInput,
  TopBar,
  UnderlineTabs,
  type UnderlineTabOption,
} from './NavigationChrome';
import { EmptyState, ProgressBar } from './ui';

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
  const [activeTab, setActiveTab] = useState<AsmaTabRoute>(initialTab ?? 'all');
  const [query, setQuery] = useState('');
  const [selectedName, setSelectedName] = useState<AsmaName | null>(null);
  const [dhikirOpen, setDhikirOpen] = useState(false);
  const onSelectItemRef = useRef(onSelectItem);
  onSelectItemRef.current = onSelectItem;

  useEffect(() => {
    if (focusId && ASMA_MAP[focusId]) {
      // Canonicalize URL to `/asma` first so BottomSheet's history entry sits cleanly over `/asma`
      onSelectItemRef.current?.(null);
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

  const openNameDetail = (item: AsmaName) => {
    setSelectedName(item);
  };

  const closeNameDetail = () => {
    setSelectedName(null);
  };

  return (
    <div className={`min-h-dvh paper-frame ${dhikirOpen ? 'pb-[54dvh]' : 'pb-16'}`}>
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

      <AsmaDetailSheet
        name={selectedName}
        onClose={closeNameDetail}
        onSelectName={openNameDetail}
        bookmarkedIds={bookmarkedIds}
        memorizedIds={memorizedIds}
        onToggleBookmark={onToggleBookmark}
        onToggleMemorized={onToggleMemorized}
        onOpenSurah={onOpenSurah}
        onDhikirOpenChange={setDhikirOpen}
      />
    </div>
  );
}
