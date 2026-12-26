import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Calculator,
  Check,
  CheckCircle2,
  ChevronRight,
  Compass,
  Flame,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { getDailyAsmaName } from '../data/asmaUlHusna';
import type { DuaItem } from '../data/duas';
import { SURAH_MAP } from '../data/surahs';
import { getDailyTazkiyahPair } from '../data/tazkiyahGuide';
import type { AsmaTabRoute, TazkiyahTabRoute } from '../router';
import {
  computeRoutineProgressMetrics,
  db,
  getCompletedItemIndexes,
  getRoutineItems,
  getRoutineItemTargetDhikirCount,
  isRoutineProgressCurrent,
  sortRoutines,
  type Routine,
  type RoutineProgress,
  type Settings,
} from '../db/database';
import { useIslamicClock } from '../hooks/useIslamicClock';
import {
  useActiveFeaturedCard,
  useDuasCatalog,
  useTazkiyahCatalog,
} from '../services/contentCatalog';
import { countCompleteCachedSurahs } from '../services/quranApi';
import {
  getActiveAnchorsForSettings,
  useHijriCalendarConfig,
} from '../services/hijriCalendarService';
import {
  DEFAULT_FASTING_LOCATION,
  resolveHijriOffsetSettings,
} from '../utils/fasting';
import {
  DAY_NAMES_BN,
  normalizeIndoPakText,
  toBanglaDigits,
} from '../utils/formatters';
import {
  buildDayMetrics,
  buildHistoryMap,
  computeStreaks,
} from '../utils/stats';
import { FastingCard } from './FastingCard';
import { HeroCalligraphy } from './HeroCalligraphy';
import { HomeQazaCard } from './HomeQazaCard';
import { LastReadSurahCard } from './LastReadSurahCard';
import { TwoLineMenuButton } from './NavigationChrome';
import { PrayerTimesCard } from './PrayerTimesCard';
import { SukoonLogo } from './SukoonLogo';
import { Badge, IconButton, PillButton, Section, Surface } from './ui';

interface HomeViewProps {
  settings: Settings;
  menuOpen: boolean;
  onOpenMenu: () => void;
  onOpenSearch: () => void;
  onOpenSettings: () => void;
  onOpenSurah: (surahId: number, targetAyah?: number) => void;
  onOpenDua: (dua: DuaItem) => void;
  onOpenRoutineTemplate: (templateId: string) => void;
  onDismissFeaturedCard: (cardId: string) => Promise<void>;
  onOpenRoutineDetails: (routine: Routine) => void;
  onOpenStats: () => void;
  onOpenFastingSchedule: () => void;
  onOpenPrayerTimes: () => void;
  onOpenNamazGuide: () => void;
  onOpenTazkiyah: (options?: {
    tab?: TazkiyahTabRoute;
    focusItemId?: string;
  }) => void;
  onOpenAsma: (options?: {
    tab?: AsmaTabRoute;
    focusId?: string;
  }) => void;
  onOpenQazaSetup: () => void;
  onOpenQazaRoutine: () => void;
  onGoToRoutines?: () => void;
  onGoToSurahs?: () => void;
}

export function HomeView({
  settings,
  menuOpen,
  onOpenMenu,
  onOpenSearch,
  onOpenSettings,
  onOpenSurah,
  onOpenDua,
  onOpenRoutineTemplate,
  onDismissFeaturedCard,
  onOpenRoutineDetails,
  onOpenStats,
  onOpenFastingSchedule,
  onOpenPrayerTimes,
  onOpenNamazGuide,
  onOpenTazkiyah,
  onOpenAsma,
  onOpenQazaSetup,
  onOpenQazaRoutine,
}: HomeViewProps) {

  const clock = useIslamicClock(settings);
  const { duaMap } = useDuasCatalog();
  const { virtues: tazkiyahVirtues, sins: tazkiyahSins } = useTazkiyahCatalog();
  const todayIso = `${clock.gregorianDate.getFullYear()}-${String(
    clock.gregorianDate.getMonth() + 1
  ).padStart(2, '0')}-${String(clock.gregorianDate.getDate()).padStart(2, '0')}`;
  const featuredCard = useActiveFeaturedCard(
    todayIso,
    settings.dismissedFeaturedCardIds ?? []
  );
  const now = clock.now;
  const todayIndex = clock.islamicWeekday;
  const fastingLocation = settings.fastingLocation ?? DEFAULT_FASTING_LOCATION;
  const fastingMethod = settings.fastingMethod ?? 'karachi';
  const fastingTimeFormat = settings.fastingTimeFormat ?? '12h';
  const { hijriOffsetDays, hijriOffsetMode } = resolveHijriOffsetSettings(
    fastingLocation,
    settings.hijriOffsetDays,
    settings.hijriOffsetMode
  );
  const hijriConfig = useHijriCalendarConfig();
  const hijriMonthAnchors = getActiveAnchorsForSettings(
    hijriConfig,
    fastingLocation,
    hijriOffsetMode
  );
  const dailyGoalMinutes = Math.max(0, Math.floor(settings.dailyGoalMinutes ?? 0));

  const lastRead = useLiveQuery(
    async () => (await db.globalLastRead.get('current')) ?? null,
    []
  );
  const routines = useLiveQuery(
    async () => sortRoutines(await db.routines.toArray()),
    []
  );
  const progressList = useLiveQuery(() => db.routineProgress.toArray(), []);
  const cachedCount = useLiveQuery(() => countCompleteCachedSurahs(), []);
  const historyRows = useLiveQuery(() => db.readingHistory.toArray(), []);

  const { todayMetrics, streaks } = useMemo(() => {
    const map = buildHistoryMap(historyRows ?? []);
    const todayKey = clock.islamicDayKey;
    return {
      todayMetrics: buildDayMetrics(
        clock.islamicDate,
        map.get(todayKey),
        todayKey
      ),
      streaks: computeStreaks(map, clock.islamicDate),
    };
  }, [historyRows, clock.islamicDate, clock.islamicDayKey]);

  // Only include progress records belonging to the active Islamic day (Maghrib-to-Maghrib)
  const progressMap = useMemo(() => {
    const map = new Map<string, RoutineProgress>();
    for (const p of progressList ?? []) {
      if (
        isRoutineProgressCurrent(
          p,
          clock.islamicDayKey,
          fastingLocation,
          fastingMethod
        )
      ) {
        map.set(p.routineId, p);
      }
    }
    return map;
  }, [progressList, clock.islamicDayKey, fastingLocation, fastingMethod]);

  const todaysRoutines = (routines ?? []).filter((r) =>
    r.assignedDays.includes(todayIndex)
  );

  const todayCompletedRoutinesCount = todaysRoutines.filter(
    (r) => (progressMap.get(r.id)?.percentage ?? 0) >= 100
  ).length;

  const todayTargets = useMemo(() => {
    let dhikir = 0;
    let duas = 0;
    let ayahs = 0;
    let muhasabah = 0;
    for (const r of todaysRoutines) {
      for (const item of getRoutineItems(r)) {
        if (item.kind === 'checklist') {
          muhasabah += 1;
        } else if (item.kind === 'dua') {
          duas += 1;
          dhikir += getRoutineItemTargetDhikirCount(item);
        } else {
          ayahs += item.endAyah - item.startAyah + 1;
        }
      }
    }
    return { dhikir, duas, ayahs, muhasabah };
  }, [todaysRoutines]);

  const todayReadingSeconds = todayMetrics.readingSeconds;
  const todayReadingMinutes = Math.floor(todayReadingSeconds / 60);
  const goalTargetSeconds = dailyGoalMinutes * 60;
  const goalPercent =
    goalTargetSeconds > 0
      ? Math.min(100, Math.round((todayReadingSeconds / goalTargetSeconds) * 100))
      : 0;
  const goalCompleted =
    dailyGoalMinutes > 0 && todayReadingSeconds >= goalTargetSeconds;

  const dailyTazkiyah = useMemo(
    () =>
      getDailyTazkiyahPair(clock.islamicDayKey, tazkiyahVirtues, tazkiyahSins),
    [clock.islamicDayKey, tazkiyahVirtues, tazkiyahSins]
  );

  const dailyAsma = useMemo(
    () => getDailyAsmaName(clock.islamicDayKey),
    [clock.islamicDayKey]
  );

  const todayFormatted = new Intl.DateTimeFormat('bn-BD', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(clock.gregorianDate);

  /** Clean minimal routine row with Apple-style circular progress ring (no dead bars or boxes). */
  const renderRoutineRow = (routine: Routine) => {
    const prog = progressMap.get(routine.id);
    const items = getRoutineItems(routine);
    const completedIndexes = getCompletedItemIndexes(routine, prog);
    const completedItemsCount = completedIndexes.length;
    const partialSurah =
      prog?.lastReadItemIndex !== undefined &&
      prog.lastReadAyah !== undefined &&
      !completedIndexes.includes(prog.lastReadItemIndex)
        ? { itemIndex: prog.lastReadItemIndex, ayahNumber: prog.lastReadAyah }
        : undefined;
    const percentage = prog
      ? computeRoutineProgressMetrics(routine, completedIndexes, partialSurah)
          .percentage
      : 0;
    const isCompleted = percentage >= 100;

    const ringRadius = 11;
    const ringCircumference = 2 * Math.PI * ringRadius;
    const ringOffset = ringCircumference * (1 - Math.min(100, Math.max(0, percentage)) / 100);

    return (
      <div
        key={routine.id}
        role="button"
        tabIndex={0}
        onClick={() => onOpenRoutineDetails(routine)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpenRoutineDetails(routine);
          }
        }}
        className="py-3.5 sm:py-2.5 flex items-center justify-between gap-3 transition-opacity active:opacity-70 cursor-pointer group"
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          {/* Compact 28px circular progress ring */}
          <div className="w-7 h-7 shrink-0 flex items-center justify-center relative">
            {isCompleted ? (
              <span
                className="w-7 h-7 rounded-full flex items-center justify-center"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent)',
                }}
              >
                <CheckCircle2 className="w-4 h-4" />
              </span>
            ) : (
              <svg
                width="28"
                height="28"
                viewBox="0 0 28 28"
                className="-rotate-90"
                aria-hidden="true"
              >
                <circle
                  cx="14"
                  cy="14"
                  r={ringRadius}
                  fill="none"
                  stroke="color-mix(in srgb, var(--text-primary) 12%, transparent)"
                  strokeWidth="2.5"
                />
                {percentage > 0 && (
                  <circle
                    cx="14"
                    cy="14"
                    r={ringRadius}
                    fill="none"
                    stroke="var(--accent)"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                  />
                )}
              </svg>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <h3 className="font-semibold text-[15px] sm:text-sm leading-snug truncate">
              {routine.title}
            </h3>
            <p
              className="text-[13px] sm:text-xs mt-0.5 truncate tabular-nums"
              style={{ color: 'var(--text-muted)' }}
            >
              {toBanglaDigits(completedItemsCount)}/{toBanglaDigits(items.length)}টি অংশ সম্পন্ন
            </p>
          </div>
        </div>

        <ChevronRight
          className="w-4 h-4 shrink-0 transition-transform group-hover:translate-x-0.5"
          style={{ color: 'var(--text-muted)' }}
        />
      </div>
    );
  };

  const lastReadMeta = lastRead ? SURAH_MAP[lastRead.surahId] : undefined;

  return (
    <div className="pb-28">
      {/* Full-Bleed Warm Tinted Top Hero Band */}
      <section
        className="w-full safe-top"
        style={{ backgroundColor: 'var(--bg-surface)' }}
      >
        <div className="max-w-2xl mx-auto px-5 pt-5 pb-6 space-y-6">
          {/* Minimal Top Brand Bar */}
          <div className="flex items-center justify-between gap-3">
            <SukoonLogo />
            <div className="flex items-center gap-2.5 sm:gap-2 shrink-0">
              <IconButton
                variant="tint"
                size="lg"
                label="সূরা, আয়াত, দুআ, পারা বা রুটিন খুঁজুন"
                title="খুঁজুন (⌘K)"
                onClick={onOpenSearch}
              >
                <Search className="w-[18px] h-[18px] sm:w-[17px] sm:h-[17px]" strokeWidth={1.9} />
              </IconButton>
              <TwoLineMenuButton open={menuOpen} onClick={onOpenMenu} />
            </div>
          </div>

          {/* Serene Thuluth Calligraphic Centerpiece */}
          <HeroCalligraphy />
        </div>
      </section>

      {/* Clean Editorial Canvas Below Hero */}
      <div className="max-w-2xl mx-auto px-5 pt-5 space-y-6">
        {/* Date, Sehri & Iftar Card Outside Header */}
        <FastingCard
          now={now}
          gregorianDateLabel={`${DAY_NAMES_BN[clock.gregorianDate.getDay()]}, ${todayFormatted}`}
          location={fastingLocation}
          method={fastingMethod}
          timeFormat={fastingTimeFormat}
          hijriOffsetDays={hijriOffsetDays}
          monthAnchors={hijriMonthAnchors}
          onOpenSchedule={onOpenFastingSchedule}
        />

        {/* Prayer Times: current waqt + contextual Nafl; tap opens /prayers */}
        <PrayerTimesCard
          now={now}
          location={fastingLocation}
          method={fastingMethod}
          asrMadhab={settings.asrMadhab ?? 'auto'}
          timeFormat={fastingTimeFormat}
          onOpenPrayerTimes={onOpenPrayerTimes}
        />

        {/* Admin-Published Home Spotlight Card */}
        {featuredCard && (
          <section
            aria-label="বিশেষ আমল"
            className="rounded-2xl p-4 sm:p-5 border border-subtle bg-elevated space-y-3 relative"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1 min-w-0">
                <div className="inline-flex items-center gap-1.5 text-xs sm:text-[11px] font-semibold text-accent">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{featuredCard.badgeLabel || 'বিশেষ আমল'}</span>
                </div>
                <h2 className="text-base font-semibold leading-snug">
                  {featuredCard.titleBangla}
                </h2>
              </div>
              <IconButton
                variant="ghost"
                size="sm"
                label="কার্ডটি বন্ধ করুন"
                onClick={() => void onDismissFeaturedCard(featuredCard.id)}
                className="-mr-1.5 -mt-1.5 sm:-mr-1 sm:-mt-1"
              >
                <X className="w-4 h-4" />
              </IconButton>
            </div>

            {featuredCard.arabicSnippet && (
              <p
                dir="rtl"
                className="font-indopak text-xl sm:text-2xl leading-[2.1] text-right px-3 py-2 rounded-xl bg-surface text-primary"
              >
                {normalizeIndoPakText(featuredCard.arabicSnippet)}
              </p>
            )}

            <p className="text-sm sm:text-[13px] leading-relaxed whitespace-pre-line text-secondary">
              {featuredCard.bodyBangla}
            </p>

            {featuredCard.action && featuredCard.action.type !== 'none' && (
              <div className="pt-0.5">
                <PillButton
                  variant="primary"
                  onClick={() => {
                    const act = featuredCard.action;
                    if (!act) return;
                    if (act.type === 'surah' && act.surahId) {
                      onOpenSurah(act.surahId, act.startAyah ?? 1);
                    } else if (act.type === 'dua' && act.duaId) {
                      const d = duaMap[act.duaId];
                      if (d) onOpenDua(d);
                    } else if (act.type === 'routineTemplate' && act.templateId) {
                      onOpenRoutineTemplate(act.templateId);
                    }
                  }}
                >
                  <span>
                    {featuredCard.action.ctaLabel ||
                      (featuredCard.action.type === 'routineTemplate'
                        ? 'রুটিন দেখুন'
                        : 'পাঠ করুন')}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </PillButton>
              </div>
            )}
          </section>
        )}

        {/* Continue Reading — Single Focal Surface */}
        <Section title="সর্বশেষ তিলাওয়াত">
          {lastRead && lastReadMeta ? (
            <LastReadSurahCard lastRead={lastRead} onOpenSurah={onOpenSurah} />
          ) : lastRead !== undefined ? (
            <Surface variant="surface" padding="md" className="space-y-3">
              <div className="space-y-1.5 sm:space-y-1">
                <div
                  className="inline-flex items-center gap-1.5 text-[13px] sm:text-xs font-medium"
                  style={{ color: 'var(--accent)' }}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>বিসমিল্লাহ দিয়ে শুরু করুন</span>
                </div>
                <h3 className="text-base font-semibold">
                  প্রথম তিলাওয়াত শুরু করুন
                </h3>
                <p className="text-sm sm:text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  আপনি যে আয়াতে থামবেন, সুকূন তা স্বয়ংক্রিয়ভাবে মনে রাখবে।
                </p>
              </div>
              <div className="flex items-center gap-2.5 pt-0.5">
                <PillButton variant="primary" onClick={() => onOpenSurah(1, 1)}>
                  সূরা ফাতিহা
                  <ArrowRight className="w-3.5 h-3.5" />
                </PillButton>
              </div>
            </Surface>
          ) : null}
        </Section>

        {/* Today's Ibadah + Daily Goal (Unified, Tight & Proportional) */}
        <section
          role="button"
          tabIndex={0}
          aria-label="আজকের আমল — পরিসংখ্যান দেখুন"
          onClick={onOpenStats}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onOpenStats();
            }
          }}
          className="space-y-3 sm:space-y-2.5 transition-opacity active:opacity-75 cursor-pointer group"
        >
          <div className="flex items-center gap-2">
            <h2 className="text-base sm:text-sm font-semibold">আজকের আমল</h2>
            {streaks.currentStreak > 0 && (
              <Badge variant="gold" className="leading-none py-1">
                <Flame className="w-3 h-3 shrink-0" />
                <span className="translate-y-[1px]">
                  টানা {toBanglaDigits(streaks.currentStreak)} দিন
                </span>
              </Badge>
            )}
          </div>

          <div className="grid grid-cols-4 gap-1 pt-0.5">
            {[
              {
                label: 'জিকির',
                current: todayMetrics.dhikir,
                target: todayTargets.dhikir,
                active: todayMetrics.dhikir > 0,
              },
              {
                label: 'দুআ',
                current: todayMetrics.duas,
                target: todayTargets.duas,
                active: todayMetrics.duas > 0,
              },
              {
                label: 'রুটিন',
                current:
                  todaysRoutines.length > 0
                    ? todayCompletedRoutinesCount
                    : todayMetrics.routines,
                target: todaysRoutines.length,
                active:
                  todayCompletedRoutinesCount > 0 || todayMetrics.routines > 0,
              },
              {
                label: 'আয়াত',
                current: todayMetrics.ayahs,
                target: todayTargets.ayahs,
                active: todayMetrics.ayahs > 0,
              },
              // Hidden from homepage Today's Amal for now (restore grid-cols-5 if re-enabled)
              // {
              //   label: 'মুহাসাবা',
              //   current: todayMetrics.muhasabah,
              //   target: todayTargets.muhasabah,
              //   active: todayMetrics.muhasabah > 0,
              // },
            ].map((stat) => (
              <div key={stat.label} className="text-center py-1 min-w-0">
                <div className="inline-flex items-baseline justify-center tabular-nums leading-none whitespace-nowrap">
                  <span
                    className="text-[17px] sm:text-base font-semibold tracking-tight"
                    style={{
                      color: stat.active
                        ? 'var(--accent)'
                        : 'var(--text-primary)',
                      opacity: stat.active ? 1 : 0.72,
                    }}
                  >
                    {toBanglaDigits(stat.current)}
                  </span>
                  {stat.target > 0 && (
                    <span
                      className="text-[13px] sm:text-xs font-normal ml-[1px]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      /{toBanglaDigits(stat.target)}
                    </span>
                  )}
                </div>
                <div
                  className="text-xs sm:text-[11px] mt-1.5 font-medium tracking-tight"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {stat.label}
                </div>
              </div>
            ))}
          </div>

          {dailyGoalMinutes > 0 && (
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between gap-2 text-[13px] sm:text-xs">
                <span className="flex items-center gap-1.5 min-w-0">
                  <span style={{ color: 'var(--text-secondary)' }}>
                    দৈনিক তিলাওয়াত লক্ষ্য:{' '}
                    <strong
                      className="tabular-nums font-semibold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {toBanglaDigits(todayReadingMinutes)}/{toBanglaDigits(dailyGoalMinutes)} মি.
                    </strong>
                  </span>
                  {goalCompleted && (
                    <Badge variant="accent" className="gap-0.5">
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                      সম্পন্ন
                    </Badge>
                  )}
                </span>
              </div>
              <div
                className="h-[3px] w-full rounded-full overflow-hidden"
                style={{
                  backgroundColor:
                    'color-mix(in srgb, var(--text-primary) 10%, transparent)',
                }}
              >
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${goalPercent}%`,
                    backgroundColor: 'var(--accent)',
                  }}
                />
              </div>
            </div>
          )}
        </section>

        {/* Today's Routines */}
        <Section title="আজকের রুটিন">
          {todaysRoutines.length > 0 ? (
            <div>{todaysRoutines.map((r) => renderRoutineRow(r))}</div>
          ) : (
            <div className="py-4 text-center space-y-1.5 sm:space-y-1">
              <p className="text-sm sm:text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                আজকের জন্য নির্ধারিত কোনো রুটিন নেই
              </p>
              <p className="text-[13px] sm:text-[11px]" style={{ color: 'var(--text-muted)' }}>
                আপনার সুবিধামতো দৈনিক বা সাপ্তাহিক রুটিন তৈরি করে নিতে পারেন।
              </p>
            </div>
          )}
        </Section>

        {/* Qaza Namaz Read-Only Stats / Setup Card */}
        <HomeQazaCard
          todayKey={clock.islamicDayKey}
          onOpenQazaSetup={onOpenQazaSetup}
          onOpenQazaRoutine={onOpenQazaRoutine}
        />

        {/* Quick-Access Group for Core Guides & Ibadah */}
        <Section title="গাইড ও আমল">
          <nav
            aria-label="গাইড ও আমল"
            className="grid grid-cols-2 gap-2.5 sm:gap-3"
          >
            {[
              {
                id: 'namaz-guide',
                label: 'নামাজ গাইড',
                subtitle: 'ধাপে ধাপে নিয়ম ও দুআ',
                icon: Compass,
                onClick: onOpenNamazGuide,
              },
              {
                id: 'qaza',
                label: 'কাজা নামাজ',
                subtitle: 'হিসাব ও দৈনিক আদায়',
                icon: Calculator,
                onClick: onOpenQazaSetup,
              },
              {
                id: 'asma',
                label: 'আল্লাহর ৯৯ নাম',
                subtitle: 'অর্থ, ব্যাখ্যা ও জিকির',
                icon: BookOpen,
                onClick: () => onOpenAsma(),
              },
              {
                id: 'tazkiyah',
                label: 'আত্মশুদ্ধি গাইড',
                subtitle: 'উত্তম গুণ ও সতর্কতা',
                icon: Sparkles,
                onClick: () => onOpenTazkiyah(),
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onClick}
                  className="p-3.5 sm:p-4 rounded-2xl flex items-center gap-3 text-left transition-opacity active:opacity-75 cursor-pointer group min-h-[72px]"
                  style={{ backgroundColor: 'var(--bg-surface)' }}
                >
                  <span
                    className="w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-[1.04] group-active:scale-95"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent)',
                    }}
                  >
                    <Icon
                      className="w-5 h-5"
                      strokeWidth={1.9}
                    />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div
                      className="text-[15px] sm:text-sm font-semibold leading-snug truncate"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {item.label}
                    </div>
                    <div
                      className="text-xs sm:text-[11px] leading-snug truncate mt-0.5"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {item.subtitle}
                    </div>
                  </div>
                </button>
              );
            })}
          </nav>
        </Section>

        {/* Daily Name of Allah (Asma-ul-Husna) */}
        <Section
          title="আজকের নাম"
          rightAction={
            <button
              type="button"
              onClick={() => onOpenAsma()}
              className="inline-flex items-center gap-0.5 -my-2 sm:my-0 py-2 sm:py-0 text-[13px] sm:text-xs font-medium cursor-pointer transition-opacity active:opacity-70 text-accent"
            >
              <span>সব ৯৯ নাম</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          }
        >
          <Surface variant="elevated" bordered padding="none" className="overflow-hidden">
            <button
              type="button"
              onClick={() => onOpenAsma({ focusId: dailyAsma.id })}
              className="w-full p-4 sm:p-3.5 text-left flex items-center justify-between gap-4 transition-opacity active:opacity-75 cursor-pointer group"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[16px] sm:text-[15px] font-semibold leading-snug">
                    {dailyAsma.transliterationBn}
                  </span>
                  <Badge variant="surface" size="sm" className="tabular-nums">
                    {toBanglaDigits(dailyAsma.order)}/৯৯
                  </Badge>
                </div>
                <p
                  className="text-sm sm:text-[13px] leading-snug"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {dailyAsma.meaningBn}
                </p>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                <span
                  dir="rtl"
                  lang="ar"
                  className="font-indopak text-[26px] sm:text-2xl leading-none"
                  style={{ color: 'var(--accent)' }}
                >
                  {normalizeIndoPakText(dailyAsma.arabic)}
                </span>
                <ChevronRight
                  className="w-4 h-4 shrink-0 transition-transform group-hover:translate-x-0.5"
                  style={{ color: 'var(--text-muted)' }}
                />
              </div>
            </button>
          </Surface>
        </Section>

        {/* Daily Tazkiyah Reflection Card (1 Noble Quality + 1 Major Sin Warning) */}
        <Section title="আজকের আত্মশুদ্ধি">
          <Surface variant="elevated" bordered padding="none" className="overflow-hidden">
            {/* 1. Daily Noble Quality */}
            <button
              type="button"
              onClick={() =>
                onOpenTazkiyah({
                  tab: 'virtues',
                  focusItemId: dailyTazkiyah.virtue.id,
                })
              }
              className="w-full p-4 sm:p-3.5 text-left flex items-start justify-between gap-3 transition-colors active:opacity-75 cursor-pointer group"
            >
              <div className="space-y-1.5 sm:space-y-1 min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className="inline-flex items-center gap-1 text-xs sm:text-[11px] font-semibold"
                    style={{ color: 'var(--accent)' }}
                  >
                    <Sparkles className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                    <span>উত্তম গুণ</span>
                  </span>
                  {dailyTazkiyah.virtue.arabic && (
                    <span
                      dir="rtl"
                      className="font-indopak text-base sm:text-sm leading-none"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {normalizeIndoPakText(dailyTazkiyah.virtue.arabic)}
                    </span>
                  )}
                </div>
                <p
                  className="text-sm sm:text-[13px] leading-relaxed"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {dailyTazkiyah.virtue.textBangla}
                </p>
              </div>
              <ChevronRight
                className="w-4 h-4 shrink-0 mt-1 transition-transform group-hover:translate-x-0.5"
                style={{ color: 'var(--text-muted)' }}
              />
            </button>

            <div
              className="h-px w-full"
              style={{ backgroundColor: 'var(--border-subtle)' }}
            />

            {/* 2. Daily Major Sin Warning */}
            <button
              type="button"
              onClick={() =>
                onOpenTazkiyah({
                  tab: 'sins',
                  focusItemId: dailyTazkiyah.sin.id,
                })
              }
              className="w-full p-4 sm:p-3.5 text-left flex items-start justify-between gap-3 transition-colors active:opacity-75 cursor-pointer group"
            >
              <div className="space-y-1.5 sm:space-y-1 min-w-0 flex-1">
                <span
                  className="inline-flex items-center gap-1 text-xs sm:text-[11px] font-semibold"
                  style={{ color: 'var(--danger)' }}
                >
                  <AlertTriangle className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                  <span>বর্জনীয় (কবীরা গুনাহ)</span>
                </span>
                <p
                  className="text-sm sm:text-[13px] leading-relaxed"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {dailyTazkiyah.sin.textBangla}
                </p>
              </div>
              <ChevronRight
                className="w-4 h-4 shrink-0 mt-1 transition-transform group-hover:translate-x-0.5"
                style={{ color: 'var(--text-muted)' }}
              />
            </button>
          </Surface>
        </Section>

        {/* Quiet Offline Footnote */}
        {typeof cachedCount === 'number' && cachedCount < 114 && (
          <div className="text-center pt-1">
            <button
              type="button"
              onClick={onOpenSettings}
              className="min-h-[40px] sm:min-h-0 py-2 px-3 sm:p-0 text-[13px] sm:text-[11px] cursor-pointer transition-opacity active:opacity-70"
              style={{ color: 'var(--text-muted)' }}
            >
              অফলাইনে সংরক্ষিত সূরা: {toBanglaDigits(cachedCount)} / ১১৪ •{' '}
              <span style={{ color: 'var(--accent)' }}>সেটিংস থেকে ডাউনলোড করুন</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
