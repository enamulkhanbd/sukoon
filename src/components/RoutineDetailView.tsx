import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Edit3,
  Play,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { MUHASABAH_CATEGORIES } from '../data/muhasabah';
import { SURAH_MAP } from '../data/surahs';
import {
  computeRoutineProgressMetrics,
  db,
  getCompletedItemIndexes,
  getRoutineItems,
  getRoutineSummaryCounts,
  isRoutineProgressCurrent,
  resetRoutineProgressForToday,
  sortRoutines,
  toggleRoutineItemCompleted,
  type Routine,
  type RoutineProgress,
  type Settings,
} from '../db/database';
import { useIslamicClock } from '../hooks/useIslamicClock';
import { useDuasCatalog } from '../services/contentCatalog';
import { isCustomDuaId, useCustomDuas } from '../services/customDuas';
import { formatDuaQuranLabel } from '../utils/duaQuran';
import {
  DAY_SHORT_BN,
  formatNormalizedRoutineItemLabel,
  formatRoutineSummaryBn,
  normalizeIndoPakText,
  toBanglaDigits,
} from '../utils/formatters';
import { TopBar, TopBarIconButton } from './NavigationChrome';
import { RoutineEditorModal } from './RoutineEditorModal';
import { useToast } from './ToastProvider';
import {
  Accordion,
  Badge,
  CheckToggle,
  ConfirmDialog,
  PillButton,
  ProgressBar,
  Surface,
} from './ui';

interface RoutineDetailViewProps {
  routineId: string;
  settings: Settings;
  onBack: () => void;
  onStartItem: (
    routine: Routine,
    itemIndex: number,
    progress?: RoutineProgress
  ) => void;
  onOpenQaza?: () => void;
}

export function RoutineDetailView({
  routineId,
  settings,
  onBack,
  onStartItem,
  onOpenQaza,
}: RoutineDetailViewProps) {
  const { duaMap: DUA_MAP, chapterMap: DUA_CHAPTER_MAP } = useDuasCatalog();
  const { customDuaMap } = useCustomDuas();
  const toast = useToast();
  const clock = useIslamicClock(settings);
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);
  const [openChecklistCats, setOpenChecklistCats] = useState<
    Record<string, boolean>
  >({});
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  useEffect(() => {
    setExpandedIndex(null);
    setOpenChecklistCats({});
  }, [routineId]);

  const routine = useLiveQuery(
    async () => (await db.routines.get(routineId)) ?? null,
    [routineId]
  );
  const allRoutines = useLiveQuery(
    async () => sortRoutines(await db.routines.toArray()),
    []
  );
  const rawProgress = useLiveQuery(
    () => db.routineProgress.get(routineId),
    [routineId]
  );
  const qazaProfile = useLiveQuery(() => db.qazaProfile.get('default'), []);
  const todayHistory = useLiveQuery(
    () => db.readingHistory.get(clock.islamicDayKey),
    [clock.islamicDayKey]
  );
  const todayQazaCompleted = todayHistory?.qazaCompletedCount ?? 0;
  const progress = isRoutineProgressCurrent(
    rawProgress,
    clock.islamicDayKey,
    settings.fastingLocation,
    settings.fastingMethod
  )
    ? rawProgress
    : undefined;

  if (routine === undefined) {
    return (
      <div className="min-h-dvh paper-frame flex items-center justify-center">
        <p className="text-xs text-muted">লোড হচ্ছে...</p>
      </div>
    );
  }

  if (routine === null) {
    return (
      <div className="min-h-dvh paper-frame flex flex-col items-center justify-center gap-3 px-6 text-center">
        <p className="text-sm font-medium">রুটিনটি পাওয়া যায়নি</p>
        <PillButton variant="primary" onClick={onBack}>
          ফিরে যান
        </PillButton>
      </div>
    );
  }

  const items = getRoutineItems(routine);
  const summary = getRoutineSummaryCounts(routine);
  const completedIndexes = getCompletedItemIndexes(routine, progress);
  const completedSet = new Set(completedIndexes);

  const partialSurah =
    progress?.lastReadItemIndex !== undefined &&
    progress.lastReadAyah !== undefined &&
    !completedSet.has(progress.lastReadItemIndex)
      ? {
          itemIndex: progress.lastReadItemIndex,
          ayahNumber: progress.lastReadAyah,
        }
      : undefined;

  const percentage = progress
    ? computeRoutineProgressMetrics(routine, completedIndexes, partialSurah)
        .percentage
    : 0;
  const isAllCompleted =
    items.length > 0 && (percentage >= 100 || completedSet.size === items.length);
  const hasAnyProgress = Boolean(
    progress &&
      (progress.completedAyahsCount > 0 ||
        completedSet.size > 0 ||
        partialSurah !== undefined)
  );

  // Next unread readable item (Surah or Dua) for 1-tap "শুরু করুন / চালিয়ে যান"
  const nextReadableIndex = (() => {
    if (isAllCompleted) return -1;
    if (
      partialSurah &&
      items[partialSurah.itemIndex] &&
      items[partialSurah.itemIndex].kind !== 'checklist'
    ) {
      return partialSurah.itemIndex;
    }
    return items.findIndex(
      (it, idx) => it.kind !== 'checklist' && !completedSet.has(idx)
    );
  })();
  const nextReadableItem =
    nextReadableIndex >= 0 ? items[nextReadableIndex] : null;
  const nextReadableLabel = nextReadableItem
    ? formatNormalizedRoutineItemLabel(nextReadableItem)
    : null;

  const scheduleText =
    routine.assignedDays.length === 7
      ? 'প্রতিদিন'
      : routine.assignedDays.length === 0
        ? 'ম্যানুয়াল রুটিন'
        : routine.assignedDays.map((d) => DAY_SHORT_BN[d]).join(', ');

  const handleToggleItem = async (itemIndex: number, nextChecked: boolean) => {
    const updated = await toggleRoutineItemCompleted({
      routineId: routine.id,
      itemIndex,
      completed: nextChecked,
    });
    if (nextChecked && updated && updated.percentage >= 100) {
      toast.success(`মাশাআল্লাহ! “${routine.title}” সম্পন্ন হয়েছে`);
    } else if (nextChecked) {
      const grant = updated?.manualGrantedByItem?.[String(itemIndex)];
      const toggledItem = items[itemIndex];
      if (
        toggledItem?.kind === 'checklist' &&
        toggledItem.checklistId === 'mh-11-qaza-salah' &&
        qazaProfile?.configured &&
        todayQazaCompleted === 0 &&
        onOpenQaza
      ) {
        toast.showToast(
          'মুহাসাবায় টিক হয়েছে — কাজার হিসাব থেকে কমাতে কাজা নামাজে আদায় মার্ক করুন',
          {
            variant: 'info',
            durationMs: 6000,
            action: {
              label: 'কাজা খুলুন',
              onClick: onOpenQaza,
            },
          }
        );
      } else if (grant?.checklist && grant.checklist > 0) {
        // Silent smooth tick for fast checklist completion (no toast spam)
      } else if (grant?.dhikir && grant.dhikir > 0) {
        toast.success(
          `পড়া হয়েছে • +${toBanglaDigits(grant.dhikir)} জিকির যুক্ত হয়েছে`
        );
      } else if (grant?.ayahs && grant.ayahs > 0) {
        toast.success(
          `পড়া হয়েছে • +${toBanglaDigits(grant.ayahs)} আয়াত যুক্ত হয়েছে`
        );
      } else {
        toast.success('পড়া হয়েছে হিসেবে চিহ্নিত করা হয়েছে');
      }
    } else {
      const toggled = items[itemIndex];
      if (toggled?.kind !== 'checklist') {
        toast.info('বাকি হিসেবে চিহ্নিত করা হয়েছে');
      }
    }
  };

  const handleConfirmReset = async () => {
    setResetConfirmOpen(false);
    await resetRoutineProgressForToday(routine.id, clock.islamicDayKey);
    toast.info(`“${routine.title}”-এর আজকের অগ্রগতি রিসেট করা হয়েছে`);
  };

  return (
    <div className="min-h-dvh paper-frame pb-24">
      <TopBar
        mode="sticky"
        surface="tinted"
        onBack={onBack}
        backLabel="ফিরে যান"
        title={routine.title}
        subtitle={`${scheduleText} • ${toBanglaDigits(items.length)}টি অংশ`}
        rightActions={
          <div className="flex items-center gap-1.5 shrink-0">
            {hasAnyProgress && (
              <TopBarIconButton
                label="আজকের অগ্রগতি রিসেট করুন"
                onClick={() => setResetConfirmOpen(true)}
              >
                <RotateCcw className="w-4 h-4" />
              </TopBarIconButton>
            )}
            <TopBarIconButton
              label="রুটিন সম্পাদনা করুন"
              onClick={() => setIsEditorOpen(true)}
            >
              <Edit3 className="w-4 h-4" />
            </TopBarIconButton>
          </div>
        }
      />

      {/* Open Editorial Canvas Below */}
      <div className="max-w-2xl mx-auto px-5 pt-5 space-y-6">
        {/* Elevated Overall Progress Summary */}
        <Surface variant="elevated" bordered padding="sm" className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-sm sm:text-xs font-semibold text-primary">
                  সামগ্রিক অগ্রগতি ({formatRoutineSummaryBn(summary)})
                </p>
                {isAllCompleted && (
                  <Badge variant="accent" size="sm" className="gap-0.5">
                    <CheckCircle2 className="w-3 h-3 sm:w-2.5 sm:h-2.5" />
                    সম্পন্ন
                  </Badge>
                )}
              </div>
              <p className="text-[13px] sm:text-[11px] mt-0.5 tabular-nums text-secondary">
                {toBanglaDigits(completedSet.size)}/
                {toBanglaDigits(items.length)}টি অংশ সম্পন্ন •{' '}
                {toBanglaDigits(percentage)}%
              </p>
            </div>
          </div>

          <ProgressBar value={percentage} />

          {/* 1-Tap Continue / Start CTA for readable routines */}
          {nextReadableIndex >= 0 && nextReadableLabel && (
            <div className="pt-1 flex items-center justify-between gap-3 flex-wrap">
              <p className="text-xs text-muted truncate min-w-0 flex-1">
                পরবর্তী:{' '}
                <span className="font-medium text-secondary">
                  {nextReadableLabel}
                </span>
              </p>
              <PillButton
                variant="primary"
                size="sm"
                onClick={() => onStartItem(routine, nextReadableIndex, progress)}
                className="shrink-0"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>
                  {hasAnyProgress ? 'পড়া চালিয়ে যান' : 'পড়া শুরু করুন'}
                </span>
              </PillButton>
            </div>
          )}
        </Surface>

        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base sm:text-sm font-semibold">রুটিনের তালিকা</h2>
            <span className="text-[13px] sm:text-[11px] text-muted">
              {items.every((it) => it.kind === 'checklist')
                ? 'ট্যাপ করে টিক দিন'
                : 'বামে টিক দিয়ে পড়া মার্ক করুন'}
            </span>
          </div>

          {items.length > 0 &&
          items.every(
            (it) => it.kind === 'checklist' && Boolean(it.categoryKey)
          ) ? (
            <div>
              {MUHASABAH_CATEGORIES.map((cat) => {
                const catEntries = items
                  .map((item, idx) => ({ item, idx }))
                  .filter(
                    ({ item }) =>
                      item.kind === 'checklist' && item.categoryKey === cat.key
                  );
                if (catEntries.length === 0) return null;
                const doneInCat = catEntries.filter(({ idx }) =>
                  completedSet.has(idx)
                ).length;
                const isOpen = Boolean(openChecklistCats[cat.key]);

                return (
                  <Accordion
                    key={cat.key}
                    divided={cat.key !== MUHASABAH_CATEGORIES[0].key}
                    title={cat.titleBangla}
                    subtitle={cat.subtitleBangla}
                    badge={
                      <span
                        className={`text-xs sm:text-[11px] font-medium tabular-nums ${
                          doneInCat === catEntries.length
                            ? 'text-accent'
                            : 'text-muted'
                        }`}
                      >
                        {toBanglaDigits(doneInCat)}/
                        {toBanglaDigits(catEntries.length)}
                      </span>
                    }
                    open={isOpen}
                    onToggle={() =>
                      setOpenChecklistCats((prev) => ({
                        ...prev,
                        [cat.key]: !prev[cat.key],
                      }))
                    }
                  >
                    <div className="pl-1">
                      {catEntries.map(({ item, idx }, entryIdx) => {
                        if (item.kind !== 'checklist') return null;
                        const isChecked = completedSet.has(idx);
                        const showQazaBridge =
                          item.checklistId === 'mh-11-qaza-salah' &&
                          Boolean(qazaProfile?.configured) &&
                          Boolean(onOpenQaza);
                        return (
                          <div
                            key={`${item.checklistId}-${idx}`}
                            className={
                              entryIdx > 0 ? 'sukoon-divider-soft-top' : ''
                            }
                          >
                            <button
                              type="button"
                              role="checkbox"
                              aria-checked={isChecked}
                              onClick={() =>
                                void handleToggleItem(idx, !isChecked)
                              }
                              className="w-full py-3 flex items-start gap-2.5 text-left transition-opacity active:opacity-75 cursor-pointer"
                            >
                              <span
                                className="w-5 h-5 rounded-md border-[1.5px] flex items-center justify-center shrink-0 mt-0.5 transition-colors"
                                style={{
                                  backgroundColor: isChecked
                                    ? 'var(--accent)'
                                    : 'var(--bg-elevated)',
                                  borderColor: isChecked
                                    ? 'var(--accent)'
                                    : 'var(--text-muted)',
                                  color: 'var(--accent-text)',
                                }}
                              >
                                {isChecked && (
                                  <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                                )}
                              </span>
                              <span
                                className={`text-[15px] sm:text-sm leading-snug ${
                                  isChecked
                                    ? 'line-through text-muted'
                                    : 'text-primary'
                                }`}
                              >
                                {item.titleBangla}
                              </span>
                            </button>
                            {showQazaBridge && (
                              <div className="pl-7 pb-3 -mt-1 flex items-center justify-between gap-2 flex-wrap">
                                <span
                                  className={`text-xs sm:text-[11px] tabular-nums ${
                                    todayQazaCompleted > 0
                                      ? 'text-accent'
                                      : 'text-muted'
                                  }`}
                                >
                                  {todayQazaCompleted > 0
                                    ? `আজ ${toBanglaDigits(todayQazaCompleted)} ওয়াক্ত কাজা হিসাব থেকে বাদ হয়েছে`
                                    : 'হিসাব থেকে কমাতে কাজা নামাজে ওয়াক্ত মার্ক করুন'}
                                </span>
                                <button
                                  type="button"
                                  onClick={onOpenQaza}
                                  className="inline-flex items-center gap-1 text-xs sm:text-[11px] font-semibold cursor-pointer transition-opacity active:opacity-75 text-accent"
                                >
                                  <span>কাজা খুলুন</span>
                                  <ArrowRight className="w-3 h-3" />
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </Accordion>
                );
              })}
            </div>
          ) : (
            <div>
              {items.map((item, idx) => {
                const isChecked = completedSet.has(idx);
                const isExpanded = expandedIndex === idx;
                const label = formatNormalizedRoutineItemLabel(item);

                if (item.kind === 'checklist') {
                  return (
                    <button
                      key={`c-${item.checklistId}-${idx}`}
                      type="button"
                      role="checkbox"
                      aria-checked={isChecked}
                      onClick={() => void handleToggleItem(idx, !isChecked)}
                      className={`w-full py-3.5 flex items-start gap-2.5 text-left transition-opacity active:opacity-75 cursor-pointer ${
                        idx > 0 ? 'sukoon-divider-soft-top' : ''
                      }`}
                    >
                      <span
                        className="w-5 h-5 rounded-md border-[1.5px] flex items-center justify-center shrink-0 mt-0.5 transition-colors"
                        style={{
                          backgroundColor: isChecked
                            ? 'var(--accent)'
                            : 'var(--bg-elevated)',
                          borderColor: isChecked
                            ? 'var(--accent)'
                            : 'var(--text-muted)',
                          color: 'var(--accent-text)',
                        }}
                      >
                        {isChecked && (
                          <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                        )}
                      </span>
                      <span
                        className={`text-sm leading-snug ${
                          isChecked ? 'line-through text-muted' : 'text-primary'
                        }`}
                      >
                        {label}
                      </span>
                    </button>
                  );
                }

                const isSurah = item.kind === 'surah';
                const surahMeta = isSurah ? SURAH_MAP[item.surahId] : undefined;
                const isCustomDua = !isSurah && isCustomDuaId(item.duaId);
                const dua = !isSurah
                  ? isCustomDua
                    ? customDuaMap[item.duaId]
                    : DUA_MAP[item.duaId]
                  : undefined;
                const duaChapter =
                  dua && !isCustomDua
                    ? DUA_CHAPTER_MAP[dua.chapterId]
                    : undefined;

                const span = isSurah ? item.endAyah - item.startAyah + 1 : 0;
                const isPartialActive =
                  !isChecked &&
                  isSurah &&
                  progress?.lastReadItemIndex === idx &&
                  progress.lastReadAyah >= item.startAyah;

                return (
                  <div
                    key={`${isSurah ? `s-${item.surahId}` : `d-${item.duaId}`}-${idx}`}
                    className={`py-2 ${idx > 0 ? 'sukoon-divider-soft-top' : ''}`}
                  >
                    {/* Plain Unboxed Editorial Row Header */}
                    <div className="flex items-center gap-2 sm:gap-1.5">
                      <CheckToggle
                        checked={isChecked}
                        ariaLabel={`${label} ${isChecked ? 'বাকি মার্ক করুন' : 'পড়া হয়েছে মার্ক করুন'}`}
                        onChange={(next) => void handleToggleItem(idx, next)}
                        className="ml-0"
                      />

                      <button
                        type="button"
                        onClick={() =>
                          setExpandedIndex((prev) =>
                            prev === idx ? null : idx
                          )
                        }
                        aria-expanded={isExpanded}
                        className="flex-1 min-w-0 flex items-center justify-between gap-2 py-2 text-left cursor-pointer"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-medium tabular-nums shrink-0 text-muted">
                              {toBanglaDigits(idx + 1)}.
                            </span>
                            {!isSurah && (
                              <Sparkles className="w-3.5 h-3.5 shrink-0 text-accent" />
                            )}
                            <span
                              className={`text-[15px] sm:text-sm font-semibold truncate ${
                                isChecked ? 'line-through opacity-55' : ''
                              }`}
                            >
                              {isSurah
                                ? `সূরা ${surahMeta?.nameBangla ?? item.surahId}`
                                : dua?.titleBangla ?? item.duaId}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 flex-wrap text-xs sm:text-[11px] mt-0.5 tabular-nums text-secondary">
                            {isSurah ? (
                              <span>
                                আয়াত {toBanglaDigits(item.startAyah)}–
                                {toBanglaDigits(item.endAyah)} (
                                {toBanglaDigits(span)}টি)
                              </span>
                            ) : (
                              <span>
                                {formatDuaQuranLabel(dua) ||
                                  (isCustomDua
                                    ? 'আমার দুআ'
                                    : duaChapter?.titleBangla ?? 'দুআ')}{' '}
                                •{' '}
                                {toBanglaDigits(
                                  item.targetCount ?? dua?.repeatCount ?? 1
                                )}{' '}
                                বার
                              </span>
                            )}

                            {isPartialActive && progress && (
                              <span className="px-1.5 py-0.5 rounded-md font-medium bg-accent-soft text-accent">
                                চলমান: {toBanglaDigits(progress.lastReadAyah)}{' '}
                                নং আয়াত
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {isSurah && surahMeta && (
                            <span
                              className="font-indopak text-base hidden xs:inline sm:inline text-secondary"
                              dir="rtl"
                            >
                              {surahMeta.nameArabic}
                            </span>
                          )}
                          <ChevronDown
                            className={`w-4 h-4 transition-transform duration-200 text-muted ${
                              isExpanded ? 'rotate-180' : ''
                            }`}
                          />
                        </div>
                      </button>
                    </div>

                    {/* Expanded Inline Detail */}
                    {isExpanded && (
                      <div className="mt-2 mb-1.5 ml-8 rounded-2xl p-4 space-y-3 bg-surface">
                        {isSurah && surahMeta ? (
                          <>
                            <p className="text-xs text-secondary">
                              অর্থ:{' '}
                              <span className="font-medium text-primary">
                                {surahMeta.meaningBangla}
                              </span>{' '}
                              •{' '}
                              {surahMeta.revelationPlace === 'makkah'
                                ? 'মাক্কী'
                                : 'মাদানী'}{' '}
                              • মোট {toBanglaDigits(surahMeta.versesCount)} আয়াত
                            </p>

                            <div className="flex items-center justify-end gap-2">
                              <PillButton
                                variant="primary"
                                size="sm"
                                onClick={() =>
                                  onStartItem(routine, idx, progress)
                                }
                              >
                                <BookOpen className="w-3.5 h-3.5" />
                                <span>
                                  {isPartialActive
                                    ? 'পড়া চালিয়ে যান'
                                    : 'রিডারে পড়ুন'}
                                </span>
                                <ArrowRight className="w-3.5 h-3.5" />
                              </PillButton>
                            </div>
                          </>
                        ) : dua ? (
                          <>
                            {dua.occasionNote && (
                              <p className="text-xs leading-relaxed text-secondary">
                                {dua.occasionNote}
                              </p>
                            )}
                            {dua.arabic.trim().length > 0 && (
                              <p
                                className="font-indopak text-lg leading-loose text-right py-1"
                                dir="rtl"
                                lang="ar"
                              >
                                {normalizeIndoPakText(dua.arabic)}
                              </p>
                            )}
                            {(dua.translationBangla.trim() ||
                              (dua.transliteration ?? '').trim()) && (
                              <p className="text-xs leading-relaxed whitespace-pre-line text-secondary">
                                {dua.translationBangla.trim() ||
                                  (dua.transliteration ?? '').trim()}
                              </p>
                            )}
                            {dua.reference && (
                              <p className="text-[11px] text-muted">
                                সূত্র: {dua.reference}
                              </p>
                            )}
                            <div className="flex items-center justify-end pt-0.5">
                              <PillButton
                                variant="primary"
                                size="sm"
                                onClick={() =>
                                  onStartItem(routine, idx, progress)
                                }
                              >
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>দুআ রিডারে পড়ুন</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                              </PillButton>
                            </div>
                          </>
                        ) : (
                          <p className="text-xs text-muted">
                            এই অংশের বিস্তারিত পাওয়া যায়নি।
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Quick Reset Confirmation Dialog */}
      <ConfirmDialog
        open={resetConfirmOpen}
        title="আজকের অগ্রগতি রিসেট করবেন?"
        description={`“${routine.title}”-এর আজকের সম্পন্ন অংশগুলো মুছে নতুন করে শুরু হবে।`}
        confirmLabel="রিসেট করুন"
        variant="danger"
        onConfirm={handleConfirmReset}
        onCancel={() => setResetConfirmOpen(false)}
      />

      {/* Quick Edit Routine Modal */}
      <RoutineEditorModal
        open={isEditorOpen}
        editingRoutine={routine}
        allRoutines={allRoutines ?? []}
        settings={settings}
        onClose={() => setIsEditorOpen(false)}
      />
    </div>
  );
}
