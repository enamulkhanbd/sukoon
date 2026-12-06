import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Loader2,
  Pause,
  Play,
  RefreshCw,
  SlidersHorizontal,
  WifiOff,
} from 'lucide-react';
import { SURAH_MAP } from '../data/surahs';
import { useSurahInfo } from '../services/contentCatalog';
import {
  getRoutineItems,
  getSurahResumeAyah,
  updateReadingProgress,
  type CachedSurah,
  type NormalizedSurahRoutineItem,
  type Routine,
  type Settings,
} from '../db/database';
import { useWakeLock } from '../hooks/useWakeLock';
import {
  formatGoalReachedToast,
  useReadingTimer,
} from '../hooks/useReadingTimer';
import { getSurahOfflineFirst } from '../services/quranApi';
import {
  AUTO_SCROLL_SPEEDS,
  formatNormalizedRoutineItemLabel,
  normalizeIndoPakText,
  toBanglaDigits,
} from '../utils/formatters';
import {
  ReaderFreePager,
  ReaderQuickSettingsSheet,
  ReaderRoutinePager,
  TopBar,
  TopBarIconButton,
} from './NavigationChrome';
import { BismillahHeader } from './BismillahHeader';
import { useToast } from './ToastProvider';

interface ReaderViewProps {
  surahId: number;
  initialAyah?: number;
  initialPage?: number;
  routine?: Routine;
  routineItemIndex?: number;
  settings: Settings;
  onClose: () => void;
  onSelectSurah: (
    surahId: number,
    initialAyah?: number,
    routineItemIndex?: number
  ) => void;
  onAdvanceRoutineItem?: (nextIndex: number) => void;
  onUpdateSettings: (patch: Partial<Settings>) => Promise<void>;
}

export function ReaderView({
  surahId,
  initialAyah = 1,
  initialPage,
  routine,
  routineItemIndex,
  settings,
  onClose,
  onSelectSurah,
  onAdvanceRoutineItem,
  onUpdateSettings,
}: ReaderViewProps) {
  const meta = SURAH_MAP[surahId];
  const routineItems = useMemo(
    () => (routine ? getRoutineItems(routine) : []),
    [routine]
  );
  const activeRoutineItem = useMemo<NormalizedSurahRoutineItem | null>(() => {
    if (!routine || routineItems.length === 0) return null;
    const indexed =
      routineItemIndex !== undefined ? routineItems[routineItemIndex] : undefined;
    if (indexed && indexed.kind === 'surah' && indexed.surahId === surahId) {
      return indexed;
    }
    return (
      routineItems.find(
        (it): it is NormalizedSurahRoutineItem =>
          it.kind === 'surah' && it.surahId === surahId
      ) ?? null
    );
  }, [routine, routineItems, routineItemIndex, surahId]);
  const [surahData, setSurahData] = useState<CachedSurah | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const surahInfo = useSurahInfo(surahId);
  const toast = useToast();
  const [chromeVisible, setChromeVisible] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [activeAyah, setActiveAyah] = useState(initialAyah);
  const [activePage, setActivePage] = useState(meta?.pages[0] ?? 1);
  const [activeJuz, setActiveJuz] = useState(1);
  const [autoScrollPaused, setAutoScrollPaused] = useState(false);
  const [jumpAyahInput, setJumpAyahInput] = useState('');
  const [flashedAyah, setFlashedAyah] = useState<number | null>(null);

  const { supported: wakeLockSupported, active: wakeLockActive } = useWakeLock(
    settings.keepScreenAwake
  );

  useReadingTimer({
    enabled: !loading && !error && Boolean(surahData),
    autoScrollActive:
      settings.autoScrollSpeed > 0 && !autoScrollPaused && !settingsOpen,
    dailyGoalMinutes: settings.dailyGoalMinutes ?? 0,
    onGoalReached: (goalMinutes) => {
      toast.success(formatGoalReachedToast(goalMinutes));
    },
  });

  const visitedAyahsRef = useRef<Set<string>>(new Set());
  const saveTimerRef = useRef<number | null>(null);
  const hasRestoredScrollRef = useRef(false);

  // Load Surah offline-first
  const loadSurah = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    hasRestoredScrollRef.current = false;
    try {
      const data = await getSurahOfflineFirst(surahId, signal);
      if (signal?.aborted) return;
      setSurahData(data);
      const targetVerse =
        (initialAyah <= 1 && initialPage
          ? data.verses.find((v) => v.page_number === initialPage)
          : undefined) ??
        data.verses.find((v) => v.verse_number === initialAyah) ??
        data.verses[0];
      if (targetVerse) {
        setActiveAyah(targetVerse.verse_number);
        setActivePage(targetVerse.page_number);
        setActiveJuz(targetVerse.juz_number);
      }
    } catch (err) {
      if (signal?.aborted) return;
      setError(
        err instanceof Error
          ? err.message
          : 'সূরা লোড করা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করুন।'
      );
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, [surahId, initialAyah, initialPage]);

  useEffect(() => {
    const controller = new AbortController();
    loadSurah(controller.signal);
    return () => controller.abort();
  }, [loadSurah]);

  const displayedVerses = useMemo(() => {
    if (!surahData) return [];
    if (!activeRoutineItem) return surahData.verses;
    return surahData.verses.filter(
      (v) =>
        v.verse_number >= activeRoutineItem.startAyah &&
        v.verse_number <= activeRoutineItem.endAyah
    );
  }, [surahData, activeRoutineItem]);

  // Restore scroll position to initialAyah / initialPage once verses mount + flash target ayah
  useEffect(() => {
    if (loading || !surahData || hasRestoredScrollRef.current) return;
    hasRestoredScrollRef.current = true;

    const startAnchor = activeRoutineItem?.startAyah ?? 1;
    const resolvedTargetAyah =
      initialAyah > startAnchor
        ? initialAyah
        : initialPage
          ? (surahData.verses.find((v) => v.page_number === initialPage)
              ?.verse_number ?? startAnchor)
          : startAnchor;

    if (resolvedTargetAyah > startAnchor) {
      setFlashedAyah(resolvedTargetAyah);
      requestAnimationFrame(() => {
        const el = document.querySelector(`[data-ayah="${resolvedTargetAyah}"]`);
        if (el) {
          el.scrollIntoView({ behavior: 'auto', block: 'center' });
        }
      });
      const timer = window.setTimeout(() => setFlashedAyah(null), 2600);
      return () => window.clearTimeout(timer);
    } else {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [loading, surahData, initialAyah, initialPage, activeRoutineItem?.startAyah]);

  // Persist last read & increment today's newly visited ayahs
  const persistAyah = useCallback(
    (ayahNum: number, pageNum: number, explicit = false) => {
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
        routineId: routine?.id,
        routineItemIndex,
        incrementTodayAyahs: increment,
      }).catch(() => { });

      if (explicit) {
        toast.success(
          `আয়াত ${toBanglaDigits(ayahNum)} সর্বশেষ পঠিত হিসেবে সংরক্ষিত`
        );
      }
    },
    [surahId, routine?.id, routineItemIndex, toast]
  );

  // Scroll tracking for Smart Last-Read Memory
  useEffect(() => {
    if (loading || displayedVerses.length === 0) return;

    const findCurrentReadingAyah = () => {
      const elements = document.querySelectorAll<HTMLElement>('[data-ayah]');
      if (elements.length === 0) return;

      // If near bottom of page, mark the final ayah
      const nearBottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 40;
      if (nearBottom) {
        const last = displayedVerses[displayedVerses.length - 1];
        if (last) {
          setActiveAyah(last.verse_number);
          setActivePage(last.page_number);
          setActiveJuz(last.juz_number);
          persistAyah(last.verse_number, last.page_number);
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
        const ayahNum = Number(bestEl.dataset.ayah);
        const pageNum = Number(bestEl.dataset.page);
        const juzNum = Number(bestEl.dataset.juz);
        if (!Number.isNaN(ayahNum)) {
          setActiveAyah(ayahNum);
          if (!Number.isNaN(pageNum)) setActivePage(pageNum);
          if (!Number.isNaN(juzNum)) setActiveJuz(juzNum);
          persistAyah(ayahNum, Number.isNaN(pageNum) ? activePage : pageNum);
        }
      }
    };

    const handleScroll = () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(findCurrentReadingAyah, 420);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [loading, displayedVerses, persistAyah, activePage]);

  // Auto-scroll loop
  useEffect(() => {
    const speedConfig = AUTO_SCROLL_SPEEDS.find(
      (s) => s.value === settings.autoScrollSpeed
    );
    if (!speedConfig || speedConfig.pxPerSec <= 0 || autoScrollPaused || settingsOpen || loading) {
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

  // Routine navigation context
  const routineNav = useMemo(() => {
    if (!routine || routineItems.length === 0) return null;
    const indexed =
      routineItemIndex !== undefined ? routineItems[routineItemIndex] : undefined;
    const idx =
      indexed && indexed.kind === 'surah' && indexed.surahId === surahId
        ? routineItemIndex!
        : routineItems.findIndex(
          (it) => it.kind === 'surah' && it.surahId === surahId
        );
    if (idx === -1) return null;
    const nextItem =
      idx + 1 < routineItems.length ? routineItems[idx + 1] : null;
    return {
      index: idx,
      total: routineItems.length,
      nextItem,
      nextIndex: idx + 1,
      isLast: idx === routineItems.length - 1,
    };
  }, [routine, routineItems, routineItemIndex, surahId]);

  const handleJumpToAyah = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseInt(jumpAyahInput.trim(), 10);
    if (!surahData || Number.isNaN(num)) return;
    const minAyah = activeRoutineItem?.startAyah ?? 1;
    const maxAyah = activeRoutineItem?.endAyah ?? surahData.totalVerses;
    const clamped = Math.min(Math.max(num, minAyah), maxAyah);
    const el = document.querySelector(`[data-ayah="${clamped}"]`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const verse = displayedVerses.find((v) => v.verse_number === clamped);
      if (verse) {
        setActiveAyah(verse.verse_number);
        setActivePage(verse.page_number);
        setActiveJuz(verse.juz_number);
        persistAyah(verse.verse_number, verse.page_number, true);
      }
    }
    setJumpAyahInput('');
    setSettingsOpen(false);
  };

  const handleFinishSurahAndNext = async (
    nextId: number,
    nextStartAyah?: number,
    nextItemIndex?: number
  ) => {
    if (displayedVerses.length > 0) {
      const last = displayedVerses[displayedVerses.length - 1];
      await updateReadingProgress({
        surahId,
        ayahNumber: last.verse_number,
        pageNumber: last.page_number,
        routineId: routine?.id,
        routineItemIndex,
        markItemCompleted: true,
      });
    }
    const targetAyah =
      nextStartAyah ?? (await getSurahResumeAyah(nextId));
    onSelectSurah(nextId, targetAyah, nextItemIndex);
  };

  const handleGoToPrevFreeSurah = async (prevId: number) => {
    const targetAyah = await getSurahResumeAyah(prevId);
    onSelectSurah(prevId, targetAyah);
  };

  const handleCompleteRoutine = async () => {
    if (displayedVerses.length > 0) {
      const last = displayedVerses[displayedVerses.length - 1];
      await updateReadingProgress({
        surahId,
        ayahNumber: last.verse_number,
        pageNumber: last.page_number,
        routineId: routine?.id,
        routineItemIndex,
        markItemCompleted: true,
      });
    }
    if (routine) {
      toast.success(`মাশাআল্লাহ! “${routine.title}” সম্পন্ন হয়েছে`);
    }
    onClose();
  };

  if (!meta) return null;

  const prevSurah = surahId > 1 ? SURAH_MAP[surahId - 1] : null;
  const nextSurah = surahId < 114 ? SURAH_MAP[surahId + 1] : null;
  const wakeLockSubtitle = !wakeLockSupported
    ? 'এই ব্রাউজারে ওয়েক-লক সমর্থিত নয়'
    : wakeLockActive
      ? 'সক্রিয় রয়েছে (স্ক্রিন বন্ধ হবে না)'
      : 'তিলাওয়াতের সময় স্ক্রিন জাগ্রত রাখবে';

  return (
    <div className="min-h-dvh paper-frame relative">
      <TopBar
        mode="fixed"
        visible={chromeVisible}
        onBack={onClose}
        backLabel="ফিরুন"
        title={meta.nameBangla}
        titleBadge={
          routine && routineNav ? (
            <span
              className="text-[11px] font-medium px-2 py-0.5 rounded-full shrink-0"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent)',
              }}
            >
              {toBanglaDigits(routineNav.index + 1)}/{toBanglaDigits(routineNav.total)}
            </span>
          ) : undefined
        }
        subtitle={`আয়াত ${toBanglaDigits(activeAyah)}/${toBanglaDigits(meta.versesCount)} • পৃষ্ঠা ${toBanglaDigits(activePage)} • পারা ${toBanglaDigits(activeJuz)}`}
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

      {/* Main Recitation Canvas */}
      <main
        className="max-w-2xl mx-auto px-5 sm:px-8 pt-20 pb-28"
        onClick={(e) => {
          // Toggle distraction-free chrome on background/text tap (ignore interactive elements)
          const target = e.target as HTMLElement;
          if (target.closest('button, a, input, [data-ayah-marker]')) return;
          setChromeVisible((v) => !v);
        }}
      >
        {/* Borderless Tonal Surah Title Header */}
        <div
          className="rounded-2xl px-5 py-5 sm:px-6 sm:py-6 mb-7 space-y-3 text-left"
          style={{ backgroundColor: 'var(--bg-surface)' }}
        >
          {routine && (
            <div>
              <span
                className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-0.5 rounded-full"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent)',
                }}
              >
                {routine.title}
              </span>
            </div>
          )}
          <div className="flex items-center justify-start gap-4">
            <span
              className="font-surah-names font-surah-names-tight shrink-0 select-none text-[3.25rem] sm:text-[3.75rem]"
              style={{ color: 'var(--text-primary)' }}
              aria-hidden="true"
            >
              {String(meta.id).padStart(3, '0')}
            </span>
            <div className="text-left min-w-0">
              <h1
                className="text-lg sm:text-xl font-semibold leading-snug"
                style={{ color: 'var(--text-primary)' }}
              >
                {toBanglaDigits(meta.id)}. সূরা {meta.nameBangla}
              </h1>
              <p
                className="text-sm font-medium leading-snug"
                style={{ color: 'var(--text-secondary)' }}
              >
                {meta.meaningBangla}
              </p>
            </div>
          </div>
          {surahInfo?.descriptionBangla && (
            <p
              className="text-[13px] sm:text-sm leading-relaxed"
              style={{ color: 'var(--text-secondary)' }}
            >
              {surahInfo.descriptionBangla}
            </p>
          )}
          {surahInfo?.fazilatBangla && (
            <div
              className="rounded-xl px-3.5 py-2.5 text-left space-y-1 border"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <p
                className="text-[11px] font-semibold"
                style={{ color: 'var(--accent)' }}
              >
                ফযীলত
              </p>
              <p
                className="text-sm sm:text-xs leading-relaxed"
                style={{ color: 'var(--text-secondary)' }}
              >
                {surahInfo.fazilatBangla}
              </p>
              {surahInfo.fazilatRef && (
                <p
                  className="text-xs sm:text-[11px]"
                  style={{ color: 'var(--text-muted)' }}
                >
                  — {surahInfo.fazilatRef}
                </p>
              )}
            </div>
          )}
          {surahInfo && surahInfo.occasionTags.length > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-1.5">
              {surahInfo.occasionTags.map((tag) => (
                <span
                  key={tag}
                  className="px-3 py-1 sm:px-2.5 sm:py-0.5 rounded-full text-xs sm:text-[11px] font-medium"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent)',
                  }}
                >
                  {tag}
                </span>
              ))}
            </div>
          )}
          <div
            className="text-[13px] sm:text-xs leading-relaxed tabular-nums"
            style={{ color: 'var(--text-muted)' }}
          >
            {meta.revelationPlace === 'makkah' ? 'মক্কায় অবতীর্ণ' : 'মদীনায় অবতীর্ণ'} •{' '}
            {activeRoutineItem &&
              (activeRoutineItem.startAyah > 1 ||
                activeRoutineItem.endAyah < meta.versesCount)
              ? `আয়াত ${toBanglaDigits(activeRoutineItem.startAyah)}–${toBanglaDigits(
                activeRoutineItem.endAyah
              )} (${toBanglaDigits(meta.versesCount)} আয়াত)`
              : `${toBanglaDigits(meta.versesCount)} আয়াত`}{' '}
            • পৃষ্ঠা {toBanglaDigits(meta.pages[0])}–{toBanglaDigits(meta.pages[1])}
          </div>
        </div>

        {/* Loading / Error / Verses */}
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center gap-3">
            <Loader2
              className="w-7 h-7 animate-spin"
              style={{ color: 'var(--accent)' }}
            />
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              সূরা {meta.nameBangla} প্রস্তুত করা হচ্ছে...
            </p>
          </div>
        ) : error ? (
          <div className="py-12 text-center space-y-3 my-4">
            <WifiOff className="w-7 h-7 mx-auto" style={{ color: 'var(--gold)' }} />
            <h2 className="font-semibold text-sm">অফলাইনে পাওয়া যায়নি</h2>
            <p className="text-xs max-w-xs mx-auto leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {error}
            </p>
            <button
              type="button"
              onClick={() => loadSurah()}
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
        ) : surahData ? (
          <>
            {/* Bismillah Header (all Surahs except Al-Fatihah #1 and At-Tawbah #9, and only when starting from Ayah 1) */}
            {meta.bismillahPre &&
              (!activeRoutineItem || activeRoutineItem.startAyah === 1) && (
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
              {displayedVerses.map((verse, idx) => {
                const prevVerse = idx > 0 ? displayedVerses[idx - 1] : null;
                const pageChanged =
                  prevVerse !== null && prevVerse.page_number !== verse.page_number;
                const isActive = activeAyah === verse.verse_number;

                return (
                  <span key={verse.id}>
                    {pageChanged && (
                      <span
                        className="block my-6 py-1.5 px-3 rounded-xl text-center text-xs font-sans tracking-normal"
                        dir="ltr"
                        style={{
                          fontFamily: '"Noto Sans Bengali", sans-serif',
                          backgroundColor: 'var(--bg-surface)',
                          color: 'var(--text-muted)',
                        }}
                      >
                        পৃষ্ঠা {toBanglaDigits(verse.page_number)} • পারা{' '}
                        {toBanglaDigits(verse.juz_number)}
                      </span>
                    )}
                    <span
                      data-ayah={verse.verse_number}
                      data-page={verse.page_number}
                      data-juz={verse.juz_number}
                      className={`rounded-md transition-colors duration-300 py-0.5${
                        flashedAyah === verse.verse_number
                          ? ' sukoon-ayah-flash'
                          : ''
                      }`}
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
                        onClick={() =>
                          persistAyah(verse.verse_number, verse.page_number, true)
                        }
                        title={`আয়াত ${toBanglaDigits(verse.verse_number)} চিহ্নিত করুন`}
                        aria-label={`আয়াত ${toBanglaDigits(verse.verse_number)}`}
                        className="inline-flex items-center justify-center min-w-[1.65em] h-[1.65em] px-[0.38em] mx-1 rounded-full border align-middle font-semibold leading-none tracking-normal cursor-pointer transition-transform active:scale-90"
                        style={{
                          fontFamily: '"Noto Sans Bengali", sans-serif',
                          fontSize: '0.42em',
                          backgroundColor: isActive
                            ? 'var(--accent-soft)'
                            : 'var(--gold-soft)',
                          borderColor: isActive
                            ? 'var(--accent)'
                            : 'color-mix(in srgb, var(--gold) 45%, transparent)',
                          color: isActive ? 'var(--accent)' : 'var(--gold)',
                        }}
                      >
                        {toBanglaDigits(verse.verse_number)}
                      </button>{' '}
                    </span>
                  </span>
                );
              })}
            </div>

            {/* Borderless Tonal End-of-Surah Footer */}
            <div
              className="mt-12 rounded-2xl p-6 text-center space-y-4"
              style={{ backgroundColor: 'var(--bg-surface)' }}
            >
              <div
                className="font-indopak text-2xl"
                style={{ color: 'var(--gold)' }}
              >
                صَدَقَ اللّٰهُ الْعَظِیْمُ
              </div>
              <p className="text-sm sm:text-xs" style={{ color: 'var(--text-secondary)' }}>
                {activeRoutineItem &&
                  (activeRoutineItem.startAyah > 1 ||
                    activeRoutineItem.endAyah < meta.versesCount)
                  ? `সূরা ${meta.nameBangla} (আয়াত ${toBanglaDigits(
                    activeRoutineItem.startAyah
                  )}–${toBanglaDigits(activeRoutineItem.endAyah)}) সমাপ্ত হয়েছে`
                  : `সূরা ${meta.nameBangla} সমাপ্ত হয়েছে (${toBanglaDigits(
                    meta.versesCount
                  )} আয়াত)`}
              </p>

              {routineNav ? (
                <ReaderRoutinePager
                  routineTitle={routine?.title}
                  hasPrev={routineNav.index > 0 && Boolean(onAdvanceRoutineItem)}
                  onPrev={() => onAdvanceRoutineItem?.(routineNav.index - 1)}
                  nextLabel={
                    routineNav.nextItem
                      ? formatNormalizedRoutineItemLabel(routineNav.nextItem)
                      : null
                  }
                  onNext={
                    routineNav.nextItem
                      ? async () => {
                        const next = routineNav.nextItem!;
                        if (onAdvanceRoutineItem) {
                          if (displayedVerses.length > 0) {
                            const last = displayedVerses[displayedVerses.length - 1];
                            await updateReadingProgress({
                              surahId,
                              ayahNumber: last.verse_number,
                              pageNumber: last.page_number,
                              routineId: routine?.id,
                              routineItemIndex,
                              markItemCompleted: true,
                            });
                          }
                          onAdvanceRoutineItem(routineNav.nextIndex);
                        } else if (next.kind === 'surah') {
                          await handleFinishSurahAndNext(
                            next.surahId,
                            next.startAyah,
                            routineNav.nextIndex
                          );
                        }
                      }
                      : undefined
                  }
                  onComplete={handleCompleteRoutine}
                />
              ) : (
                <ReaderFreePager
                  elevated
                  prevLabel="পূর্ববর্তী সূরা"
                  prevTitle={prevSurah?.nameBangla ?? null}
                  onPrev={
                    prevSurah
                      ? () => handleGoToPrevFreeSurah(prevSurah.id)
                      : undefined
                  }
                  nextLabel="পরবর্তী সূরা"
                  nextTitle={nextSurah?.nameBangla ?? null}
                  onNext={
                    nextSurah
                      ? () => handleFinishSurahAndNext(nextSurah.id)
                      : undefined
                  }
                />
              )}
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
              style={{
                color: 'var(--accent)',
              }}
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
          <label className="block text-sm sm:text-xs font-medium">অটো-স্ক্রল গতি</label>
          <div
            className="grid grid-cols-5 gap-1 p-1 rounded-2xl"
            style={{ backgroundColor: 'var(--bg-surface)' }}
          >
            {AUTO_SCROLL_SPEEDS.map((sp) => {
              const active = settings.autoScrollSpeed === sp.value;
              return (
                <button
                  key={sp.value}
                  type="button"
                  onClick={() => {
                    setAutoScrollPaused(false);
                    onUpdateSettings({ autoScrollSpeed: sp.value });
                  }}
                  className="min-h-[40px] sm:min-h-0 py-2 sm:py-1.5 rounded-xl text-[13px] sm:text-xs font-medium transition-colors cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--accent)' : 'transparent',
                    color: active ? 'var(--accent-text)' : 'var(--text-secondary)',
                  }}
                >
                  {sp.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Jump to Ayah */}
        {surahData && (
          <form onSubmit={handleJumpToAyah} className="space-y-2">
            <label className="block text-sm sm:text-xs font-medium">
              নির্দিষ্ট আয়াতে যান ({toBanglaDigits(activeRoutineItem?.startAyah ?? 1)} –{' '}
              {toBanglaDigits(activeRoutineItem?.endAyah ?? surahData.totalVerses)})
            </label>
            <div className="flex gap-2">
              <input
                type="number"
                min={activeRoutineItem?.startAyah ?? 1}
                max={activeRoutineItem?.endAyah ?? surahData.totalVerses}
                value={jumpAyahInput}
                onChange={(e) => setJumpAyahInput(e.target.value)}
                placeholder={`আয়াত নম্বর (বর্তমান: ${activeAyah})`}
                className="flex-1 min-h-[44px] sm:min-h-0 px-3.5 py-2.5 sm:py-2 rounded-xl text-base sm:text-xs outline-none"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                }}
              />
              <button
                type="submit"
                className="min-h-[44px] sm:min-h-0 px-5 py-2.5 sm:px-4 sm:py-2 rounded-xl text-sm sm:text-xs font-medium cursor-pointer transition-opacity active:opacity-85"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-text)',
                }}
              >
                যান
              </button>
            </div>
          </form>
        )}
      </ReaderQuickSettingsSheet>
    </div>
  );
}
