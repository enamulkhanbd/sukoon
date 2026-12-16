import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  SlidersHorizontal,
  WifiOff,
} from 'lucide-react';
import { SURAH_MAP, SURAHS, type SurahMeta } from '../data/surahs';
import { updateReadingProgress, type Settings } from '../db/database';
import {
  formatGoalReachedToast,
  useReadingTimer,
} from '../hooks/useReadingTimer';
import { useWakeLock } from '../hooks/useWakeLock';
import {
  getPageFromQuranCom,
  TOTAL_QURAN_PAGES,
  type PageVerse,
  type QuranPageData,
} from '../services/quranApi';
import {
  AUTO_SCROLL_SPEEDS,
  normalizeIndoPakText,
  toBanglaDigits,
} from '../utils/formatters';
import { BismillahHeader } from './BismillahHeader';
import {
  ReaderFreePager,
  ReaderQuickSettingsSheet,
  TopBar,
  TopBarIconButton,
} from './NavigationChrome';
import { useToast } from './ToastProvider';
import { AyahActionSheet, type AyahActionTarget } from './AyahActionSheet';
import { Button, Input, SegmentedControl } from './ui';

interface PageReaderViewProps {
  pageNumber: number;
  settings: Settings;
  onClose: () => void;
  onSelectPage: (pageNumber: number) => void;
  onOpenSurah: (surahId: number, initialAyah?: number) => void;
  onUpdateSettings: (patch: Partial<Settings>) => Promise<void>;
}

interface SurahSection {
  surahId: number;
  meta: SurahMeta | undefined;
  verses: PageVerse[];
  startsSurah: boolean;
}

export function PageReaderView({
  pageNumber,
  settings,
  onClose,
  onSelectPage,
  onOpenSurah,
  onUpdateSettings,
}: PageReaderViewProps) {
  const toast = useToast();
  const [ayahActionTarget, setAyahActionTarget] = useState<AyahActionTarget | null>(null);
  const [pageData, setPageData] = useState<QuranPageData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [chromeVisible, setChromeVisible] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [activeVerseKey, setActiveVerseKey] = useState<string | null>(null);
  const [autoScrollPaused, setAutoScrollPaused] = useState(false);
  const [jumpPageInput, setJumpPageInput] = useState('');

  const { supported: wakeLockSupported, active: wakeLockActive } = useWakeLock(
    settings.keepScreenAwake
  );

  useReadingTimer({
    enabled: !loading && !error && Boolean(pageData),
    autoScrollActive:
      settings.autoScrollSpeed > 0 && !autoScrollPaused && !settingsOpen,
    dailyGoalMinutes: settings.dailyGoalMinutes ?? 0,
    onGoalReached: (goalMinutes) => {
      toast.success(formatGoalReachedToast(goalMinutes));
    },
  });

  const visitedAyahsRef = useRef<Set<string>>(new Set());
  const saveTimerRef = useRef<number | null>(null);

  const loadPage = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const data = await getPageFromQuranCom(pageNumber, signal);
        if (signal?.aborted) return;
        setPageData(data);
        const first = data.verses[0];
        setActiveVerseKey(first?.verse_key ?? null);

        // Quietly warm the next page so flipping pages feels instant
        if (
          pageNumber < TOTAL_QURAN_PAGES &&
          typeof navigator !== 'undefined' &&
          navigator.onLine
        ) {
          getPageFromQuranCom(pageNumber + 1).catch(() => {});
        }
      } catch (err) {
        if (signal?.aborted) return;
        setError(
          err instanceof Error
            ? err.message
            : 'পৃষ্ঠা লোড করা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করুন।'
        );
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [pageNumber]
  );

  useEffect(() => {
    const controller = new AbortController();
    window.scrollTo({ top: 0, behavior: 'auto' });
    loadPage(controller.signal);
    return () => controller.abort();
  }, [loadPage]);

  const sections = useMemo<SurahSection[]>(() => {
    if (!pageData || pageData.verses.length === 0) return [];
    const groups: SurahSection[] = [];
    for (const v of pageData.verses) {
      const last = groups[groups.length - 1];
      if (last && last.surahId === v.surahId) {
        last.verses.push(v);
      } else {
        groups.push({
          surahId: v.surahId,
          meta: SURAH_MAP[v.surahId],
          verses: [v],
          startsSurah: v.verse_number === 1,
        });
      }
    }
    return groups;
  }, [pageData]);

  const fallbackSurahs = useMemo(
    () => SURAHS.filter((s) => pageNumber >= s.pages[0] && pageNumber <= s.pages[1]),
    [pageNumber]
  );

  const surahNamesLabel = useMemo(() => {
    const list =
      sections.length > 0
        ? sections.map((sec) => sec.meta).filter((m): m is SurahMeta => Boolean(m))
        : fallbackSurahs;
    return list.map((s) => `সূরা ${s.nameBangla}`).join(' • ');
  }, [sections, fallbackSurahs]);

  const juzLabel = useMemo(() => {
    const juzs = pageData?.juzNumbers ?? [];
    if (juzs.length === 0) return '';
    if (juzs.length === 1) return `পারা ${toBanglaDigits(juzs[0])}`;
    return `পারা ${toBanglaDigits(juzs[0])}–${toBanglaDigits(juzs[juzs.length - 1])}`;
  }, [pageData]);

  const persistVerse = useCallback(
    (surahId: number, ayahNum: number, pageNum: number, explicit = false) => {
      const key = `${surahId}:${ayahNum}`;
      let increment = 0;
      if (!visitedAyahsRef.current.has(key)) {
        visitedAyahsRef.current.add(key);
        increment = 1;
      }

      updateReadingProgress({
        surahId,
        ayahNumber: ayahNum,
        pageNumber: pageNum,
        incrementTodayAyahs: increment,
      }).catch(() => {});

      if (explicit) {
        const surahName = SURAH_MAP[surahId]?.nameBangla;
        toast.success(
          surahName
            ? `সূরা ${surahName}, আয়াত ${toBanglaDigits(ayahNum)} সর্বশেষ পঠিত হিসেবে সংরক্ষিত`
            : `আয়াত ${toBanglaDigits(ayahNum)} সর্বশেষ পঠিত হিসেবে সংরক্ষিত`
        );
      }
    },
    [toast]
  );

  // Scroll tracking for Smart Last-Read Memory
  useEffect(() => {
    if (loading || !pageData || pageData.verses.length === 0) return;

    const findCurrentVerse = () => {
      const elements = document.querySelectorAll<HTMLElement>('[data-verse-key]');
      if (elements.length === 0) return;

      const nearBottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 40;
      if (nearBottom) {
        const last = pageData.verses[pageData.verses.length - 1];
        if (last) {
          setActiveVerseKey(last.verse_key);
          persistVerse(last.surahId, last.verse_number, last.page_number);
          return;
        }
      }

      const focusY = window.innerHeight * 0.32;
      let bestEl: HTMLElement | null = null;
      let bestDist = Infinity;

      for (const el of elements) {
        const rect = el.getBoundingClientRect();
        if (rect.bottom < 0 || rect.top > window.innerHeight) continue;
        const dist = Math.abs(rect.top - focusY);
        if (dist < bestDist) {
          bestDist = dist;
          bestEl = el;
        }
      }

      if (bestEl) {
        const vKey = bestEl.dataset.verseKey;
        const sId = Number(bestEl.dataset.surah);
        const aNum = Number(bestEl.dataset.ayah);
        if (vKey && !Number.isNaN(sId) && !Number.isNaN(aNum)) {
          setActiveVerseKey(vKey);
          persistVerse(sId, aNum, pageNumber);
        }
      }
    };

    const handleScroll = () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(findCurrentVerse, 420);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [loading, pageData, pageNumber, persistVerse]);

  // Auto-scroll loop
  useEffect(() => {
    const speedConfig = AUTO_SCROLL_SPEEDS.find(
      (s) => s.value === settings.autoScrollSpeed
    );
    if (
      !speedConfig ||
      speedConfig.pxPerSec <= 0 ||
      autoScrollPaused ||
      settingsOpen ||
      loading
    ) {
      return;
    }

    let rafId = 0;
    let lastTime = performance.now();
    let fractionalScroll = 0;

    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;
      fractionalScroll += speedConfig.pxPerSec * dt;
      if (fractionalScroll >= 1) {
        const step = Math.floor(fractionalScroll);
        fractionalScroll -= step;
        window.scrollBy(0, step);
      }
      const atBottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 4;
      if (!atBottom) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);

    const pauseOnUserTouch = () => setAutoScrollPaused(true);
    window.addEventListener('touchstart', pauseOnUserTouch, { passive: true });
    window.addEventListener('wheel', pauseOnUserTouch, { passive: true });

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('touchstart', pauseOnUserTouch);
      window.removeEventListener('wheel', pauseOnUserTouch);
    };
  }, [settings.autoScrollSpeed, autoScrollPaused, settingsOpen, loading]);

  const handleJumpToPage = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number.parseInt(jumpPageInput.trim(), 10);
    if (Number.isNaN(num)) return;
    const clamped = Math.min(Math.max(num, 1), TOTAL_QURAN_PAGES);
    setJumpPageInput('');
    setSettingsOpen(false);
    if (clamped !== pageNumber) {
      onSelectPage(clamped);
    }
  };

  const handleTurnPage = (targetPage: number) => {
    if (pageData && pageData.verses.length > 0) {
      const last = pageData.verses[pageData.verses.length - 1];
      persistVerse(last.surahId, last.verse_number, pageNumber);
    }
    onSelectPage(targetPage);
  };

  const prevPage = pageNumber > 1 ? pageNumber - 1 : null;
  const nextPage = pageNumber < TOTAL_QURAN_PAGES ? pageNumber + 1 : null;

  const wakeLockSubtitle = !wakeLockSupported
    ? 'এই ব্রাউজারে ওয়েক-লক সমর্থিত নয়'
    : wakeLockActive
      ? 'সক্রিয় রয়েছে (স্ক্রিন বন্ধ হবে না)'
      : 'তিলাওয়াতের সময় স্ক্রিন জাগ্রত রাখবে';

  const subtitle = [surahNamesLabel, juzLabel].filter(Boolean).join(' • ');

  return (
    <div className="min-h-dvh paper-frame relative">
      <TopBar
        mode="fixed"
        visible={chromeVisible}
        onBack={onClose}
        backLabel="ফিরুন"
        title={`পৃষ্ঠা ${toBanglaDigits(pageNumber)}`}
        subtitle={subtitle || `মোট ${toBanglaDigits(TOTAL_QURAN_PAGES)} পৃষ্ঠা`}
        rightActions={
          <TopBarIconButton
            onClick={() => setSettingsOpen(true)}
            label="পাঠ সেটিংস"
            active={settingsOpen}
          >
            <SlidersHorizontal className="w-4 h-4" />
          </TopBarIconButton>
        }
      />

      {/* Main Mushaf Page Canvas */}
      <main
        className="max-w-2xl mx-auto px-5 sm:px-8 pt-20 pb-28"
        onClick={(e) => {
          const target = e.target as HTMLElement;
          if (target.closest('button, a, input, [data-ayah-marker]')) return;
          setChromeVisible((v) => !v);
        }}
      >
        {/* Quiet Editorial Page Meta Header */}
        <div
          className="flex items-center justify-between gap-3 pb-3 mb-6 border-b text-xs tabular-nums"
          style={{
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          <span className="truncate font-medium">{surahNamesLabel}</span>
          <span className="shrink-0" style={{ color: 'var(--text-muted)' }}>
            {juzLabel ? `${juzLabel} • ` : ''}
            পৃষ্ঠা {toBanglaDigits(pageNumber)}/{toBanglaDigits(TOTAL_QURAN_PAGES)}
          </span>
        </div>

        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center gap-3">
            <Loader2
              className="w-7 h-7 animate-spin"
              style={{ color: 'var(--accent)' }}
            />
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              পৃষ্ঠা {toBanglaDigits(pageNumber)} প্রস্তুত করা হচ্ছে...
            </p>
          </div>
        ) : error ? (
          <div className="py-12 text-center space-y-3 my-4">
            <WifiOff
              className="w-7 h-7 mx-auto"
              style={{ color: 'var(--gold)' }}
            />
            <h2 className="font-semibold text-sm">পৃষ্ঠা লোড করা যায়নি</h2>
            <p
              className="text-xs max-w-xs mx-auto leading-relaxed"
              style={{ color: 'var(--text-secondary)' }}
            >
              {error}
            </p>
            <button
              type="button"
              onClick={() => loadPage()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium cursor-pointer transition-opacity active:opacity-85"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-text)',
              }}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              আবার চেষ্টা করুন
            </button>
          </div>
        ) : pageData ? (
          <>
            <div className="space-y-8">
              {sections.map((section, secIdx) => {
                const meta = section.meta;
                const firstAyah = section.verses[0]?.verse_number ?? 1;
                const lastAyah =
                  section.verses[section.verses.length - 1]?.verse_number ??
                  firstAyah;

                return (
                  <section key={`${section.surahId}-${secIdx}`}>
                    {section.startsSurah && meta ? (
                      <div
                        className="rounded-2xl px-4 py-4 sm:px-5 sm:py-4 mb-5 flex items-center justify-between gap-3"
                        style={{ backgroundColor: 'var(--bg-surface)' }}
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <span
                            className="font-surah-names font-surah-names-tight shrink-0 select-none text-[2.5rem] sm:text-[2.85rem] leading-none"
                            style={{ color: 'var(--text-primary)' }}
                            aria-hidden="true"
                          >
                            {String(meta.id).padStart(3, '0')}
                          </span>
                          <div className="min-w-0">
                            <h2
                              className="text-base font-semibold leading-snug truncate"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {toBanglaDigits(meta.id)}. সূরা {meta.nameBangla}
                            </h2>
                            <p
                              className="text-xs truncate"
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              {meta.meaningBangla} •{' '}
                              {toBanglaDigits(meta.versesCount)} আয়াত
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => onOpenSurah(meta.id, 1)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-1.5 rounded-full shrink-0 cursor-pointer transition-opacity active:opacity-75"
                          style={{
                            backgroundColor: 'var(--bg-elevated)',
                            color: 'var(--accent)',
                          }}
                        >
                          <BookOpen className="w-3 h-3" />
                          <span>পূর্ণ সূরা</span>
                        </button>
                      </div>
                    ) : meta ? (
                      <div className="flex items-center justify-between gap-2 mb-4">
                        <span
                          className="text-xs font-medium tabular-nums"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          সূরা {meta.nameBangla} • আয়াত{' '}
                          {toBanglaDigits(firstAyah)}
                          {lastAyah > firstAyah
                            ? `–${toBanglaDigits(lastAyah)}`
                            : ''}
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenSurah(meta.id, firstAyah)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer transition-opacity active:opacity-75"
                          style={{ color: 'var(--accent)' }}
                        >
                          <BookOpen className="w-3 h-3" />
                          <span>পূর্ণ সূরা</span>
                        </button>
                      </div>
                    ) : null}

                    {section.startsSurah && meta?.bismillahPre && (
                      <BismillahHeader />
                    )}

                    {/* Flowing Mushaf Indo-Pak Text */}
                    <div
                      className="font-indopak text-right select-text"
                      style={{
                        fontSize: `${settings.fontSize}px`,
                        lineHeight: 1.95,
                      }}
                    >
                      {section.verses.map((verse) => {
                        const isActive = activeVerseKey === verse.verse_key;
                        return (
                          <span
                            key={verse.id}
                            data-verse-key={verse.verse_key}
                            data-surah={verse.surahId}
                            data-ayah={verse.verse_number}
                            data-page={verse.page_number}
                            data-juz={verse.juz_number}
                            className="rounded-md transition-colors duration-300 py-0.5"
                            style={{
                              backgroundColor: isActive
                                ? 'var(--ayah-highlight)'
                                : 'transparent',
                            }}
                          >
                            {normalizeIndoPakText(verse.text_indopak)}{' '}
                            <button
                              type="button"
                              data-ayah-marker
                              dir="ltr"
                              onClick={() => {
                                setActiveVerseKey(verse.verse_key);
                                persistVerse(
                                  verse.surahId,
                                  verse.verse_number,
                                  verse.page_number,
                                  true
                                );
                                setAyahActionTarget({
                                  surahName: section.meta?.nameBangla ?? '',
                                  surahId: verse.surahId,
                                  ayahNumber: verse.verse_number,
                                  arabicText: normalizeIndoPakText(verse.text_indopak),
                                });
                              }}
                              title={`আয়াত ${toBanglaDigits(verse.verse_number)} চিহ্নিত করুন`}
                              aria-label={`আয়াত ${toBanglaDigits(verse.verse_number)}`}
                              className="relative after:absolute after:-inset-2.5 after:content-[''] inline-flex items-center justify-center min-w-[1.65em] h-[1.65em] px-[0.38em] mx-1 rounded-full border align-middle font-semibold leading-none tracking-normal cursor-pointer transition-transform active:scale-90"
                              style={{
                                fontFamily: '"Noto Sans Bengali", sans-serif',
                                fontSize: '0.42em',
                                backgroundColor: isActive
                                  ? 'var(--accent-soft)'
                                  : 'var(--gold-soft)',
                                borderColor: isActive
                                  ? 'var(--accent)'
                                  : 'color-mix(in srgb, var(--gold) 45%, transparent)',
                                color: isActive
                                  ? 'var(--accent)'
                                  : 'var(--gold)',
                              }}
                            >
                              {toBanglaDigits(verse.verse_number)}
                            </button>{' '}
                          </span>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>

            {/* Borderless Tonal End-of-Page Footer */}
            <div
              className="mt-12 rounded-2xl p-6 text-center space-y-4"
              style={{ backgroundColor: 'var(--bg-surface)' }}
            >
              <p
                className="text-sm sm:text-xs tabular-nums"
                style={{ color: 'var(--text-secondary)' }}
              >
                পৃষ্ঠা {toBanglaDigits(pageNumber)} সমাপ্ত
                {juzLabel ? ` • ${juzLabel}` : ''}
              </p>

              <ReaderFreePager
                elevated
                prevLabel="পূর্ববর্তী পৃষ্ঠা"
                prevTitle={
                  prevPage ? `পৃষ্ঠা ${toBanglaDigits(prevPage)}` : null
                }
                onPrev={prevPage ? () => handleTurnPage(prevPage) : undefined}
                nextLabel="পরবর্তী পৃষ্ঠা"
                nextTitle={
                  nextPage ? `পৃষ্ঠা ${toBanglaDigits(nextPage)}` : null
                }
                onNext={nextPage ? () => handleTurnPage(nextPage) : undefined}
              />
            </div>
          </>
        ) : null}
      </main>

      {/* Floating Auto-Scroll Controller Pill */}
      {settings.autoScrollSpeed > 0 &&
        !loading &&
        !error &&
        (chromeVisible || autoScrollPaused) && (
          <div className="fixed bottom-5 right-4 z-30 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAutoScrollPaused((p) => !p)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full sukoon-glass-pill text-xs font-medium cursor-pointer outline-none transition-transform active:scale-95"
              style={{ color: 'var(--accent)' }}
            >
              {autoScrollPaused ? (
                <Play className="w-3.5 h-3.5" />
              ) : (
                <Pause className="w-3.5 h-3.5" />
              )}
              <span>
                অটো-স্ক্রল{' '}
                {
                  AUTO_SCROLL_SPEEDS.find(
                    (s) => s.value === settings.autoScrollSpeed
                  )?.label
                }
              </span>
            </button>
          </div>
        )}

      <ReaderQuickSettingsSheet
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onUpdateSettings={onUpdateSettings}
        wakeLockSubtitle={wakeLockSubtitle}
      >
        {/* Auto-Scroll Speed */}
        <div className="space-y-2.5">
          <label className="block text-sm sm:text-xs font-medium">
            অটো-স্ক্রল গতি
          </label>
          <SegmentedControl
            size="sm"
            surface="surface"
            ariaLabel="অটো-স্ক্রল গতি"
            value={settings.autoScrollSpeed}
            options={AUTO_SCROLL_SPEEDS.map((sp) => ({
              value: sp.value,
              label: sp.label,
            }))}
            onChange={(speed) => {
              setAutoScrollPaused(false);
              onUpdateSettings({ autoScrollSpeed: speed });
            }}
          />
        </div>

        {/* Jump to Page */}
        <form onSubmit={handleJumpToPage} className="space-y-2">
          <label className="block text-sm sm:text-xs font-medium">
            নির্দিষ্ট পৃষ্ঠায় যান ({toBanglaDigits(1)} –{' '}
            {toBanglaDigits(TOTAL_QURAN_PAGES)})
          </label>
          <div className="flex gap-2">
            <Input
              type="number"
              size="sm"
              shape="compact"
              min={1}
              max={TOTAL_QURAN_PAGES}
              value={jumpPageInput}
              onChange={(e) => setJumpPageInput(e.target.value)}
              placeholder={`পৃষ্ঠা নম্বর (বর্তমান: ${toBanglaDigits(pageNumber)})`}
              className="flex-1 border-transparent"
            />
            <Button type="submit" variant="primary" shape="compact">
              যান
            </Button>
          </div>
        </form>
      </ReaderQuickSettingsSheet>

      <AyahActionSheet
        target={ayahActionTarget}
        onClose={() => setAyahActionTarget(null)}
      />
    </div>
  );
}
