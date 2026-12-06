import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Bookmark, ChevronDown, Quote } from 'lucide-react';
import {
  TAZKIYAH_CATEGORY_MAP,
  TAZKIYAH_SIN_CATEGORIES,
  TAZKIYAH_SINS_QUOTE,
  TAZKIYAH_VIRTUE_CATEGORIES,
  type TazkiyahCategory,
  type TazkiyahItem,
} from '../data/tazkiyahGuide';
import type { TazkiyahTabRoute } from '../router';
import { useTazkiyahCatalog } from '../services/contentCatalog';
import { normalizeIndoPakText, toBanglaDigits } from '../utils/formatters';
import {
  hasArabicChars,
  normalizeArabicForSearch,
  normalizeBanglaForSearch,
} from '../utils/searchEngine';
import {
  SoftSearchInput,
  UnderlineTabs,
  type UnderlineTabOption,
} from './NavigationChrome';

interface TazkiyahViewProps {
  initialTab?: TazkiyahTabRoute;
  focusItemId?: string;
  bookmarkedIds: string[];
  onToggleBookmark: (itemId: string) => void | Promise<void>;
  onChangeTab?: (tab: TazkiyahTabRoute) => void;
  onBack: () => void;
}

function matchesItemQuery(
  item: TazkiyahItem,
  categoryTitle: string,
  rawQuery: string,
  normBn: string,
  normAr: string,
  isArabicQuery: boolean
): boolean {
  if (!rawQuery) return true;
  if (isArabicQuery && normAr) {
    return Boolean(
      item.arabic && normalizeArabicForSearch(item.arabic).includes(normAr)
    );
  }
  if (!normBn) return true;
  const textNorm = normalizeBanglaForSearch(item.textBangla);
  if (textNorm.includes(normBn)) return true;
  if (normalizeBanglaForSearch(categoryTitle).includes(normBn)) return true;
  if (item.arabic && normalizeArabicForSearch(item.arabic).includes(normAr)) {
    return true;
  }
  const tokens = normBn.split(' ').filter(Boolean);
  if (tokens.length > 1) {
    const combined = `${textNorm} ${normalizeBanglaForSearch(categoryTitle)}`;
    return tokens.every((t) => combined.includes(t));
  }
  return false;
}

export function TazkiyahView({
  initialTab,
  focusItemId,
  bookmarkedIds,
  onToggleBookmark,
  onChangeTab,
  onBack,
}: TazkiyahViewProps) {
  const {
    items: TAZKIYAH_ALL_ITEMS,
    virtues: TAZKIYAH_VIRTUE_ITEMS,
    sins: TAZKIYAH_SIN_ITEMS,
    itemMap: TAZKIYAH_ITEM_MAP,
    itemsByCategory: TAZKIYAH_ITEMS_BY_CATEGORY,
  } = useTazkiyahCatalog();

  const focusItem = focusItemId ? TAZKIYAH_ITEM_MAP[focusItemId] : undefined;

  const [activeTab, setActiveTab] = useState<TazkiyahTabRoute>(() => {
    if (focusItem) return focusItem.section;
    return initialTab ?? 'virtues';
  });
  const [query, setQuery] = useState('');
  const [openCategories, setOpenCategories] = useState<Record<string, boolean>>(
    () => (focusItem ? { [focusItem.categoryId]: true } : {})
  );
  const [highlightedId, setHighlightedId] = useState<string | null>(
    focusItem?.id ?? null
  );
  const itemRefs = useRef<Record<string, HTMLElement | null>>({});

  // Sync external route tab or focusItemId changes (e.g. from Global Search or Home)
  useEffect(() => {
    if (focusItem) {
      setActiveTab(focusItem.section);
      setQuery('');
      setOpenCategories((prev) => ({ ...prev, [focusItem.categoryId]: true }));
      setHighlightedId(focusItem.id);
    } else if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [focusItem, initialTab]);

  // Smooth scroll to focused item and gently clear highlight
  useEffect(() => {
    if (!focusItem) return;
    let clearTimer: number | undefined;
    const scrollTimer = window.setTimeout(() => {
      const el = itemRefs.current[focusItem.id];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      clearTimer = window.setTimeout(() => {
        setHighlightedId((curr) => (curr === focusItem.id ? null : curr));
      }, 2800);
    }, 120);

    return () => {
      window.clearTimeout(scrollTimer);
      if (clearTimer !== undefined) window.clearTimeout(clearTimer);
    };
  }, [focusItem]);

  const bookmarkedSet = useMemo(() => new Set(bookmarkedIds), [bookmarkedIds]);

  const savedItems = useMemo(
    () => TAZKIYAH_ALL_ITEMS.filter((item) => bookmarkedSet.has(item.id)),
    [bookmarkedSet]
  );

  const trimmedQuery = query.trim();
  const isArabicQuery = hasArabicChars(trimmedQuery);
  const normBnQuery = useMemo(
    () => normalizeBanglaForSearch(trimmedQuery),
    [trimmedQuery]
  );
  const normArQuery = useMemo(
    () => normalizeArabicForSearch(trimmedQuery),
    [trimmedQuery]
  );

  const handleSelectTab = (next: TazkiyahTabRoute) => {
    setActiveTab(next);
    onChangeTab?.(next);
  };

  const toggleCategory = (categoryId: string) => {
    setOpenCategories((prev) => ({ ...prev, [categoryId]: !prev[categoryId] }));
  };

  const tabs: UnderlineTabOption<TazkiyahTabRoute>[] = useMemo(
    () => [
      {
        id: 'virtues',
        label: 'উত্তম গুণাবলী',
        count: toBanglaDigits(TAZKIYAH_VIRTUE_ITEMS.length),
      },
      {
        id: 'sins',
        label: 'কবীরা গুনাহ',
        count: toBanglaDigits(TAZKIYAH_SIN_ITEMS.length),
      },
      {
        id: 'saved',
        label: 'সংরক্ষিত',
        count:
          savedItems.length > 0 ? toBanglaDigits(savedItems.length) : undefined,
      },
    ],
    [savedItems.length]
  );

  const filteredCategories = useMemo(() => {
    if (activeTab === 'saved') return [];
    const categories: TazkiyahCategory[] =
      activeTab === 'virtues'
        ? TAZKIYAH_VIRTUE_CATEGORIES
        : TAZKIYAH_SIN_CATEGORIES;

    return categories
      .map((category) => {
        const allItems = TAZKIYAH_ITEMS_BY_CATEGORY[category.id] ?? [];
        const matchedItems = trimmedQuery
          ? allItems.filter((item) =>
              matchesItemQuery(
                item,
                category.titleBangla,
                trimmedQuery,
                normBnQuery,
                normArQuery,
                isArabicQuery
              )
            )
          : allItems;
        return { category, items: matchedItems, totalCount: allItems.length };
      })
      .filter((group) => !trimmedQuery || group.items.length > 0);
  }, [activeTab, trimmedQuery, normBnQuery, normArQuery, isArabicQuery]);

  const filteredSaved = useMemo(() => {
    if (activeTab !== 'saved') {
      return { virtues: [] as TazkiyahItem[], sins: [] as TazkiyahItem[] };
    }
    const matching = trimmedQuery
      ? savedItems.filter((item) => {
          const catTitle =
            TAZKIYAH_CATEGORY_MAP[item.categoryId]?.titleBangla ?? '';
          return matchesItemQuery(
            item,
            catTitle,
            trimmedQuery,
            normBnQuery,
            normArQuery,
            isArabicQuery
          );
        })
      : savedItems;

    return {
      virtues: matching.filter((i) => i.section === 'virtues'),
      sins: matching.filter((i) => i.section === 'sins'),
    };
  }, [
    activeTab,
    savedItems,
    trimmedQuery,
    normBnQuery,
    normArQuery,
    isArabicQuery,
  ]);

  const renderEditorialRow = (
    item: TazkiyahItem,
    index: number,
    options?: { showCategoryBadge?: boolean; isLast?: boolean }
  ) => {
    const isSaved = bookmarkedSet.has(item.id);
    const isHighlighted = highlightedId === item.id;
    const isSin = item.section === 'sins';
    const categoryTitle = TAZKIYAH_CATEGORY_MAP[item.categoryId]?.titleBangla;

    return (
      <div
        key={item.id}
        ref={(el) => {
          itemRefs.current[item.id] = el;
        }}
        className={`py-3 flex items-start justify-between gap-3 transition-colors duration-300 ${
          options?.isLast ? '' : 'border-b'
        } ${isHighlighted ? 'px-2.5 -mx-2.5 rounded-xl border-b-0' : ''}`}
        style={{
          borderColor:
            'color-mix(in srgb, var(--border-subtle) 65%, transparent)',
          backgroundColor: isHighlighted
            ? 'var(--ayah-highlight)'
            : 'transparent',
        }}
      >
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          <span
            className="text-xs sm:text-[11px] font-medium tabular-nums shrink-0 mt-1 w-5 text-right"
            style={{ color: 'var(--text-muted)' }}
          >
            {toBanglaDigits(index + 1)}.
          </span>

          <div className="min-w-0 flex-1 space-y-1">
            {item.arabic && (
              <p
                dir="rtl"
                lang="ar"
                className="font-indopak text-right text-[1.15rem] sm:text-[1.08rem] leading-[1.7] opacity-90"
                style={{ color: 'var(--accent)' }}
              >
                {normalizeIndoPakText(item.arabic)}
              </p>
            )}
            <p
              className="text-[15px] sm:text-[13.5px] leading-relaxed"
              style={{ color: 'var(--text-primary)' }}
            >
              {item.textBangla}
            </p>
            {options?.showCategoryBadge && categoryTitle && (
              <p
                className="text-[13px] sm:text-[11px] truncate"
                style={{ color: 'var(--text-muted)' }}
              >
                {categoryTitle}
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => void onToggleBookmark(item.id)}
          aria-label={isSaved ? 'সংরক্ষিত তালিকা থেকে সরান' : 'সংরক্ষণ করুন'}
          title={isSaved ? 'সংরক্ষিত আছে' : 'সংরক্ষণ করুন'}
          className="w-10 h-10 sm:w-8 sm:h-8 rounded-full flex items-center justify-center shrink-0 transition-opacity active:opacity-60 cursor-pointer -mr-1.5 sm:-mr-1"
          style={{
            color: isSaved
              ? isSin
                ? 'var(--danger)'
                : 'var(--accent)'
              : 'var(--text-muted)',
          }}
        >
          <Bookmark
            className="w-4 h-4"
            fill={isSaved ? 'currentColor' : 'none'}
            strokeWidth={1.85}
          />
        </button>
      </div>
    );
  };

  return (
    <div className="min-h-dvh paper-frame pb-20">
      {/* Full-Bleed Tinted Top Band (matched with SurahListView & DuasView) */}
      <section
        className="w-full safe-top"
        style={{ backgroundColor: 'var(--bg-surface)' }}
      >
        <div className="max-w-2xl mx-auto px-5 pt-5 pb-6 space-y-4">
          <header className="space-y-1">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onBack}
                aria-label="ফিরে যান"
                title="ফিরে যান"
                className="w-10 h-10 sm:w-9 sm:h-9 rounded-full flex items-center justify-center transition-colors active:scale-95 cursor-pointer shrink-0 -ml-1"
                style={{
                  backgroundColor:
                    'color-mix(in srgb, var(--text-primary) 5%, transparent)',
                  color: 'var(--text-primary)',
                }}
              >
                <ArrowLeft className="w-[18px] h-[18px]" strokeWidth={2} />
              </button>
              <div className="min-w-0">
                <h1 className="text-2xl font-semibold leading-tight truncate">
                  আত্মশুদ্ধি গাইড
                </h1>
                <p
                  className="text-xs leading-relaxed mt-0.5 truncate"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {toBanglaDigits(TAZKIYAH_VIRTUE_ITEMS.length)}টি উত্তম গুণাবলী •{' '}
                  {toBanglaDigits(TAZKIYAH_SIN_ITEMS.length)}টি কবীরা গুনাহ
                </p>
              </div>
            </div>
          </header>

          <SoftSearchInput
            elevated
            value={query}
            onChange={setQuery}
            placeholder="গুণাবলী বা কবীরা গুনাহ খুঁজুন (যেমন: ইখলাস, সবর, গীবত, সুদ)..."
          />
        </div>
      </section>

      {/* Open Editorial Canvas Below (matched with SurahListView & DuasView) */}
      <main className="max-w-2xl mx-auto px-5 pt-5 space-y-4">
        <UnderlineTabs
          tabs={tabs}
          value={activeTab}
          onChange={handleSelectTab}
          ariaLabel="আত্মশুদ্ধি বিভাগ"
          accentColor={
            activeTab === 'sins' ? 'var(--danger)' : 'var(--accent)'
          }
        />

        {/* Virtues & Sins Plain Editorial Accordions */}
        {activeTab !== 'saved' && (
          <>
            {filteredCategories.length > 0 ? (
              <div>
                {filteredCategories.map(({ category, items, totalCount }) => {
                  const isExpanded = trimmedQuery
                    ? true
                    : Boolean(openCategories[category.id]);
                  const isSin = category.section === 'sins';

                  return (
                    <section
                      key={category.id}
                      className="border-b last:border-b-0"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <button
                        type="button"
                        onClick={() => toggleCategory(category.id)}
                        aria-expanded={isExpanded}
                        className="w-full py-3.5 transition-opacity active:opacity-75 cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-3 w-full">
                          <div className="min-w-0 text-left space-y-0.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className="text-xs font-semibold tabular-nums"
                                style={{
                                  color: isSin
                                    ? 'var(--danger)'
                                    : 'var(--accent)',
                                }}
                              >
                                অধ্যায় {toBanglaDigits(category.order)} •
                              </span>
                              <h2
                                className="text-sm font-semibold leading-snug"
                                style={{ color: 'var(--text-primary)' }}
                              >
                                {category.titleBangla}
                              </h2>
                            </div>
                            <p
                              className="text-[11px] leading-relaxed"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              {category.subtitleBangla}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className="text-[11px] font-medium tabular-nums"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              {trimmedQuery
                                ? `${toBanglaDigits(items.length)}/${toBanglaDigits(totalCount)}`
                                : `${toBanglaDigits(totalCount)}টি`}
                            </span>
                            <ChevronDown
                              className={`w-4 h-4 transition-transform duration-200 ${
                                isExpanded ? 'rotate-180' : ''
                              }`}
                              style={{ color: 'var(--text-muted)' }}
                            />
                          </div>
                        </div>
                      </button>

                      {isExpanded && (
                        <div className="pb-2">
                          {items.map((item, idx) =>
                            renderEditorialRow(item, idx, {
                              isLast: idx === items.length - 1,
                            })
                          )}
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>
            ) : (
              <div className="py-12 text-center space-y-1.5">
                <p
                  className="text-sm font-medium"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  কোনো ফলাফল পাওয়া যায়নি
                </p>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  অন্য কোনো শব্দ দিয়ে খুঁজে দেখুন বা ট্যাব পরিবর্তন করুন।
                </p>
              </div>
            )}

            {/* Tirmidhi Hadith Quote at bottom of Major Sins tab */}
            {activeTab === 'sins' && !trimmedQuery && (
              <blockquote
                className="rounded-2xl p-4 sm:p-5 space-y-1.5 mt-4"
                style={{ backgroundColor: 'var(--bg-surface)' }}
              >
                <div
                  className="inline-flex items-center gap-1.5 text-xs font-medium"
                  style={{ color: 'var(--accent)' }}
                >
                  <Quote className="w-3.5 h-3.5" />
                  <span>{TAZKIYAH_SINS_QUOTE.leadBangla}</span>
                </div>
                <p className="text-sm font-medium leading-relaxed">
                  {TAZKIYAH_SINS_QUOTE.textBangla}
                </p>
                <footer
                  className="text-xs"
                  style={{ color: 'var(--text-muted)' }}
                >
                  — {TAZKIYAH_SINS_QUOTE.attributionBangla}
                </footer>
              </blockquote>
            )}
          </>
        )}

        {/* Saved (Bookmarked) Tab */}
        {activeTab === 'saved' && (
          <>
            {savedItems.length === 0 ? (
              <div className="py-14 text-center space-y-2">
                <div
                  className="w-10 h-10 rounded-full mx-auto flex items-center justify-center"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent)',
                  }}
                >
                  <Bookmark className="w-4 h-4" />
                </div>
                <h2 className="text-sm font-semibold">
                  এখনও কিছু সংরক্ষণ করা হয়নি
                </h2>
                <p
                  className="text-xs leading-relaxed max-w-xs mx-auto"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  যে উত্তম গুণগুলো অর্জন করতে চান বা যে গুনাহগুলো থেকে বিশেষভাবে
                  সতর্ক থাকতে চান, বুকমার্ক আইকনে ট্যাপ করে সংরক্ষণ করুন।
                </p>
              </div>
            ) : filteredSaved.virtues.length === 0 &&
              filteredSaved.sins.length === 0 ? (
              <div className="py-12 text-center">
                <p
                  className="text-sm font-medium"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  সংরক্ষিত তালিকায় কোনো মিল পাওয়া যায়নি
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                {filteredSaved.virtues.length > 0 && (
                  <section>
                    <div
                      className="pb-2 border-b flex items-center justify-between"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <h2
                        className="text-xs font-semibold"
                        style={{ color: 'var(--accent)' }}
                      >
                        উত্তম গুণাবলী (অর্জনীয়)
                      </h2>
                      <span
                        className="text-[11px] tabular-nums"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {toBanglaDigits(filteredSaved.virtues.length)}টি
                      </span>
                    </div>
                    <div>
                      {filteredSaved.virtues.map((item, idx) =>
                        renderEditorialRow(item, idx, {
                          showCategoryBadge: true,
                          isLast: idx === filteredSaved.virtues.length - 1,
                        })
                      )}
                    </div>
                  </section>
                )}

                {filteredSaved.sins.length > 0 && (
                  <section>
                    <div
                      className="pb-2 border-b flex items-center justify-between"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <h2
                        className="text-xs font-semibold"
                        style={{ color: 'var(--danger)' }}
                      >
                        কবীরা গুনাহ (বর্জনীয়)
                      </h2>
                      <span
                        className="text-[11px] tabular-nums"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {toBanglaDigits(filteredSaved.sins.length)}টি
                      </span>
                    </div>
                    <div>
                      {filteredSaved.sins.map((item, idx) =>
                        renderEditorialRow(item, idx, {
                          showCategoryBadge: true,
                          isLast: idx === filteredSaved.sins.length - 1,
                        })
                      )}
                    </div>
                  </section>
                )}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
