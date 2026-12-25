import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  ArrowUpDown,
  Check,
  CheckCircle2,
  ChevronRight,
  Edit3,
  GripVertical,
  Minus,
  MoreVertical,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { ActiveRoutineTemplate } from '../data/cmsTypes';
import type { MuhasabahCategoryKey } from '../data/muhasabah';
import { SURAH_MAP } from '../data/surahs';
import {
  computeRoutineProgressMetrics,
  db,
  getCompletedItemIndexes,
  getNextRoutineSortOrder,
  getRoutineItems,
  getRoutineSummaryCounts,
  isRoutineProgressCurrent,
  remapRoutineProgressAfterItemUpdate,
  resetRoutineProgressForToday,
  sortRoutines,
  type NormalizedRoutineItem,
  type Routine,
  type RoutineItem,
  type RoutineProgress,
  type Settings,
} from '../db/database';
import { useIslamicClock } from '../hooks/useIslamicClock';
import { useRoutineTemplates } from '../services/contentCatalog';
import { isCustomDuaId } from '../services/customDuas';
import {
  DAY_NAMES_BN,
  DAY_SHORT_BN,
  formatNormalizedRoutineItemLabel,
  formatRoutineSummaryBn,
  toBanglaDigits,
} from '../utils/formatters';
import {
  TabHeader,
  TwoLineMenuButton,
  UnderlineTabs,
} from './NavigationChrome';
import { QazaRoutineTab } from './QazaRoutineTab';
import { RoutineEditorModal } from './RoutineEditorModal';
import { useToast } from './ToastProvider';
import {
  Badge,
  BottomSheet,
  Button,
  ConfirmDialog,
  EmptyState,
  FloatingPopover,
  IconButton,
  PillButton,
  ProgressBar,
  Section,
} from './ui';

interface RoutinesViewProps {
  settings: Settings;
  menuOpen: boolean;
  onOpenMenu: () => void;
  onOpenRoutineDetails: (routine: Routine) => void;
  onOpenQaza: () => void;
  activeSubTab?: 'qaza' | null;
  onChangeSubTab?: (subTab: 'qaza' | null) => void;
  shouldOpenCreate?: boolean;
  onHandledCreate?: () => void;
  highlightTemplateId?: string | null;
  onClearHighlightTemplate?: () => void;
}

function RoutineProgressRing({ percentage }: { percentage: number }) {
  const isCompleted = percentage >= 100;
  const ringRadius = 11;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const clamped = Math.min(100, Math.max(0, percentage));
  const ringOffset = ringCircumference * (1 - clamped / 100);

  return (
    <div className="w-7 h-7 shrink-0 flex items-center justify-center relative">
      {isCompleted ? (
        <span
          className="w-7 h-7 rounded-full flex items-center justify-center bg-accent-soft text-accent"
          aria-hidden="true"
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
          {clamped > 0 && (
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
  );
}

export function RoutinesView({
  settings,
  menuOpen,
  onOpenMenu,
  onOpenRoutineDetails,
  onOpenQaza,
  activeSubTab = null,
  onChangeSubTab,
  shouldOpenCreate = false,
  onHandledCreate,
  highlightTemplateId = null,
  onClearHighlightTemplate,
}: RoutinesViewProps) {
  const toast = useToast();
  const clock = useIslamicClock(settings);
  const { templates: routineTemplates, templateMap: routineTemplateMap } =
    useRoutineTemplates();
  const [activeTab, setActiveTab] = useState<'mine' | 'suggested' | 'qaza'>(
    activeSubTab === 'qaza' ? 'qaza' : 'mine'
  );

  useEffect(() => {
    if (activeSubTab === 'qaza') {
      setActiveTab('qaza');
    } else if (activeTab === 'qaza') {
      setActiveTab('mine');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSubTab]);

  const handleSelectTab = (next: 'mine' | 'suggested' | 'qaza') => {
    setActiveTab(next);
    if (next === 'qaza') {
      onChangeSubTab?.('qaza');
    } else if (activeSubTab === 'qaza') {
      onChangeSubTab?.(null);
    }
  };

  const [previewTemplate, setPreviewTemplate] =
    useState<ActiveRoutineTemplate | null>(null);
  const [updateCandidate, setUpdateCandidate] = useState<{
    routine: Routine;
    template: ActiveRoutineTemplate;
  } | null>(null);
  const [deleteCandidate, setDeleteCandidate] = useState<Routine | null>(null);

  const routines = useLiveQuery(
    async () => sortRoutines(await db.routines.toArray()),
    []
  );
  const progressList = useLiveQuery(() => db.routineProgress.toArray(), []);

  // Reorder Mode state
  const [isReordering, setIsReordering] = useState(false);
  const [openMenuState, setOpenMenuState] = useState<{
    routineId: string;
    anchorEl: HTMLButtonElement;
  } | null>(null);
  const closeRoutineMenu = useCallback(() => setOpenMenuState(null), []);
  const [reorderDraftIds, setReorderDraftIds] = useState<string[]>([]);
  const [dragSession, setDragSession] = useState<{
    id: string;
    fromIndex: number;
    targetIndex: number;
    stepY: number;
  } | null>(null);
  const reorderRowRefs = useRef<Map<string, HTMLDivElement | null>>(new Map());
  const dragStateRef = useRef<{
    id: string;
    fromIndex: number;
    targetIndex: number;
    startY: number;
    draggedMidY: number;
    stepY: number;
    minDy: number;
    maxDy: number;
    rects: Array<{ top: number; height: number; midY: number }>;
  } | null>(null);

  const progressMap = useMemo(() => {
    const map = new Map<string, RoutineProgress>();
    for (const p of progressList ?? []) {
      if (
        isRoutineProgressCurrent(
          p,
          clock.islamicDayKey,
          settings.fastingLocation,
          settings.fastingMethod
        )
      ) {
        map.set(p.routineId, p);
      }
    }
    return map;
  }, [
    progressList,
    clock.islamicDayKey,
    settings.fastingLocation,
    settings.fastingMethod,
  ]);

  const [editingRoutine, setEditingRoutine] = useState<Routine | null>(null);
  const [isEditorOpen, setIsEditorOpen] = useState(false);

  const openCreateModal = useCallback(() => {
    setEditingRoutine(null);
    setIsEditorOpen(true);
  }, []);

  const openEditModal = useCallback((routine: Routine) => {
    setEditingRoutine(routine);
    setIsEditorOpen(true);
  }, []);

  useEffect(() => {
    if (shouldOpenCreate) {
      openCreateModal();
      onHandledCreate?.();
    }
  }, [shouldOpenCreate, onHandledCreate, openCreateModal]);

  const handleConfirmDelete = async () => {
    if (!deleteCandidate) return;
    const target = deleteCandidate;
    setDeleteCandidate(null);
    await db.transaction('rw', [db.routines, db.routineProgress], async () => {
      await db.routines.delete(target.id);
      await db.routineProgress.delete(target.id);
    });
    toast.warning(`“${target.title}” রুটিন মুছে ফেলা হয়েছে`);
  };

  const handleResetProgress = async (routine: Routine) => {
    await resetRoutineProgressForToday(routine.id, clock.islamicDayKey);
    toast.info(`“${routine.title}”-এর অগ্রগতি রিসেট করা হয়েছে`);
  };

  useEffect(() => {
    setOpenMenuState(null);
  }, [activeTab, isReordering]);

  useEffect(() => {
    if (
      isReordering &&
      (activeTab !== 'mine' || (routines?.length ?? 0) < 2)
    ) {
      setIsReordering(false);
      setDragSession(null);
      dragStateRef.current = null;
    }
  }, [isReordering, activeTab, routines?.length]);

  const enterReorderMode = () => {
    if (!routines || routines.length < 2) return;
    setReorderDraftIds(routines.map((r) => r.id));
    setDragSession(null);
    dragStateRef.current = null;
    setIsReordering(true);
  };

  const cancelReorderMode = () => {
    setIsReordering(false);
    setDragSession(null);
    dragStateRef.current = null;
  };

  const handleDragPointerDown = (
    id: string,
    e: ReactPointerEvent<HTMLElement>
  ) => {
    const fromIndex = reorderDraftIds.indexOf(id);
    if (fromIndex === -1) return;

    const rects = reorderDraftIds.map((rowId) => {
      const el = reorderRowRefs.current.get(rowId);
      const rect = el?.getBoundingClientRect();
      return rect
        ? {
            top: rect.top,
            height: rect.height,
            midY: rect.top + rect.height / 2,
          }
        : { top: 0, height: 60, midY: 30 };
    });

    const gap =
      rects.length >= 2
        ? Math.max(0, rects[1].top - (rects[0].top + rects[0].height))
        : 8;
    const draggedRect = rects[fromIndex];
    const stepY = draggedRect.height + gap;
    const minDy = rects[0].top - draggedRect.top;
    const maxDy =
      rects[rects.length - 1].top +
      rects[rects.length - 1].height -
      (draggedRect.top + draggedRect.height);

    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);

    dragStateRef.current = {
      id,
      fromIndex,
      targetIndex: fromIndex,
      startY: e.clientY,
      draggedMidY: draggedRect.midY,
      stepY,
      minDy,
      maxDy,
      rects,
    };
    setDragSession({ id, fromIndex, targetIndex: fromIndex, stepY });

    const draggedEl = reorderRowRefs.current.get(id);
    if (draggedEl) {
      draggedEl.style.transform = 'translate3d(0, 0px, 0) scale(1.015)';
    }
  };

  const handleDragPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    const state = dragStateRef.current;
    if (!state) return;

    const rawDy = e.clientY - state.startY;
    const dy = Math.max(state.minDy - 10, Math.min(state.maxDy + 10, rawDy));

    const draggedEl = reorderRowRefs.current.get(state.id);
    if (draggedEl) {
      draggedEl.style.transform = `translate3d(0, ${dy}px, 0) scale(1.015)`;
    }

    const currentMidY = state.draggedMidY + dy;
    let nextTarget = state.fromIndex;
    if (dy > 0) {
      for (let i = state.fromIndex + 1; i < state.rects.length; i++) {
        if (currentMidY > state.rects[i].midY) {
          nextTarget = i;
        }
      }
    } else if (dy < 0) {
      for (let i = state.fromIndex - 1; i >= 0; i--) {
        if (currentMidY < state.rects[i].midY) {
          nextTarget = i;
        }
      }
    }

    if (nextTarget !== state.targetIndex) {
      state.targetIndex = nextTarget;
      setDragSession((prev) =>
        prev ? { ...prev, targetIndex: nextTarget } : null
      );
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(8);
        } catch {
          // Ignore unsupported haptic APIs
        }
      }
    }
  };

  const handleDragPointerEnd = () => {
    const state = dragStateRef.current;
    if (!state) return;

    const draggedEl = reorderRowRefs.current.get(state.id);
    if (draggedEl) {
      draggedEl.style.transform = '';
    }

    const { fromIndex, targetIndex } = state;
    dragStateRef.current = null;
    setDragSession(null);

    if (targetIndex !== fromIndex) {
      setReorderDraftIds((prev) => {
        if (
          fromIndex < 0 ||
          fromIndex >= prev.length ||
          targetIndex < 0 ||
          targetIndex >= prev.length
        ) {
          return prev;
        }
        const next = [...prev];
        const [moved] = next.splice(fromIndex, 1);
        next.splice(targetIndex, 0, moved);
        return next;
      });
    }
  };

  const handleSaveReorder = async () => {
    if (!routines) {
      cancelReorderMode();
      return;
    }
    const byId = new Map(routines.map((r) => [r.id, r]));
    const orderedRoutines = reorderDraftIds
      .map((id) => byId.get(id))
      .filter((r): r is Routine => Boolean(r));
    for (const r of routines) {
      if (!reorderDraftIds.includes(r.id)) {
        orderedRoutines.push(r);
      }
    }

    const nowTs = Date.now();
    const toUpdate: Routine[] = [];
    orderedRoutines.forEach((routine, idx) => {
      if (routine.sortOrder !== idx) {
        toUpdate.push({
          ...routine,
          sortOrder: idx,
          updatedAt: nowTs,
        });
      }
    });

    if (toUpdate.length > 0) {
      await db.transaction('rw', [db.routines], async () => {
        await db.routines.bulkPut(toUpdate);
      });
      toast.success('রুটিনের ক্রম সংরক্ষিত হয়েছে');
    }
    cancelReorderMode();
  };

  const routinesById = useMemo(
    () => new Map((routines ?? []).map((r) => [r.id, r])),
    [routines]
  );

  useEffect(() => {
    if (highlightTemplateId && routineTemplateMap[highlightTemplateId]) {
      setActiveTab('suggested');
      setPreviewTemplate(routineTemplateMap[highlightTemplateId]);
      onClearHighlightTemplate?.();
    }
  }, [highlightTemplateId, routineTemplateMap, onClearHighlightTemplate]);

  useEffect(() => {
    if (activeTab === 'suggested' && routineTemplates.length === 0) {
      setActiveTab('mine');
    }
  }, [activeTab, routineTemplates.length]);

  const adoptedRoutineByTemplateId = useMemo(() => {
    const map = new Map<string, Routine>();
    for (const r of routines ?? []) {
      if (r.sourceTemplateId && !map.has(r.sourceTemplateId)) {
        map.set(r.sourceTemplateId, r);
      }
    }
    return map;
  }, [routines]);

  const { unadoptedTemplates, adoptedTemplates } = useMemo(() => {
    const unadopted: ActiveRoutineTemplate[] = [];
    const adopted: ActiveRoutineTemplate[] = [];
    for (const tpl of routineTemplates) {
      if (adoptedRoutineByTemplateId.has(tpl.id)) {
        adopted.push(tpl);
      } else {
        unadopted.push(tpl);
      }
    }
    return { unadoptedTemplates: unadopted, adoptedTemplates: adopted };
  }, [routineTemplates, adoptedRoutineByTemplateId]);

  const templateToRoutineItems = (
    tpl: ActiveRoutineTemplate
  ): { items: RoutineItem[]; surahIds: number[] } => {
    const normalizedItems: RoutineItem[] = [];
    const surahIds: number[] = [];
    for (const raw of tpl.items) {
      if (
        raw.kind === 'checklist' &&
        raw.checklistId &&
        raw.titleBangla?.trim()
      ) {
        normalizedItems.push({
          kind: 'checklist',
          checklistId: raw.checklistId,
          titleBangla: raw.titleBangla.trim(),
          categoryKey: raw.categoryKey as MuhasabahCategoryKey | undefined,
        });
      } else if (raw.kind === 'dua' && raw.duaId) {
        normalizedItems.push({
          kind: 'dua',
          duaId: raw.duaId,
          targetCount: raw.targetCount,
        });
      } else if (typeof raw.surahId === 'number' && SURAH_MAP[raw.surahId]) {
        normalizedItems.push({
          kind: 'surah',
          surahId: raw.surahId,
          startAyah: raw.startAyah,
          endAyah: raw.endAyah,
        });
        if (!surahIds.includes(raw.surahId)) surahIds.push(raw.surahId);
      }
    }
    return { items: normalizedItems, surahIds };
  };

  const handleAdoptTemplate = async (
    tpl: ActiveRoutineTemplate,
    openEditorAfter = false
  ) => {
    const { items: tplItems, surahIds } = templateToRoutineItems(tpl);
    if (tplItems.length === 0) {
      toast.warning('এই টেমপ্লেটে কোনো বৈধ আইটেম পাওয়া যায়নি।');
      return;
    }
    const nowTs = Date.now();
    const newRoutine: Routine = {
      id: `routine-${nowTs}-${Math.random().toString(36).slice(2, 6)}`,
      title: tpl.title,
      assignedDays: [...tpl.assignedDays],
      surahIds,
      items: tplItems,
      sourceTemplateId: tpl.id,
      sourceTemplateVersion: tpl.version,
      sortOrder: getNextRoutineSortOrder(routines ?? []),
      createdAt: nowTs,
      updatedAt: nowTs,
    };
    await db.routines.put(newRoutine);
    setPreviewTemplate(null);
    toast.success(`“${tpl.title}” আপনার রুটিনে যুক্ত হয়েছে`);
    if (openEditorAfter) {
      setActiveTab('mine');
      openEditModal(newRoutine);
    }
  };

  const handleApplyTemplateUpdate = async (
    routine: Routine,
    tpl: ActiveRoutineTemplate
  ) => {
    const { items: tplItems, surahIds } = templateToRoutineItems(tpl);
    if (tplItems.length === 0) {
      toast.warning('এই টেমপ্লেটে কোনো বৈধ আইটেম পাওয়া যায়নি।');
      return;
    }
    const updatedRoutine: Routine = {
      ...routine,
      surahIds,
      items: tplItems,
      sourceTemplateVersion: tpl.version,
      updatedAt: Date.now(),
    };
    await db.routines.put(updatedRoutine);
    await remapRoutineProgressAfterItemUpdate({
      prevRoutine: routine,
      nextRoutine: updatedRoutine,
      currentDayKey: clock.islamicDayKey,
      location: settings.fastingLocation,
      method: settings.fastingMethod,
    });
    setUpdateCandidate(null);
    toast.success(`“${routine.title}” নতুন ভার্সনে আপডেট হয়েছে`);
  };

  const handleDismissTemplateUpdate = async (
    routine: Routine,
    tpl: ActiveRoutineTemplate
  ) => {
    await db.routines.put({
      ...routine,
      sourceTemplateVersion: tpl.version,
      updatedAt: Date.now(),
    });
    setUpdateCandidate(null);
    toast.info('আপনার কাস্টম রুটিনটি অপরিবর্তিত রাখা হয়েছে।');
  };

  const templateDiff = useMemo(() => {
    if (!updateCandidate) return null;
    const oldItems = getRoutineItems(updateCandidate.routine);
    const { items: tplRawItems, surahIds: tplSurahIds } =
      templateToRoutineItems(updateCandidate.template);
    const newItems = getRoutineItems({
      surahIds: tplSurahIds,
      items: tplRawItems,
    });

    const formatDetail = (it: NormalizedRoutineItem): string =>
      it.kind === 'checklist'
        ? 'চেকলিস্ট'
        : it.kind === 'dua'
          ? `${toBanglaDigits(it.targetCount)} বার`
          : `আয়াত ${toBanglaDigits(it.startAyah)}–${toBanglaDigits(it.endAyah)}`;

    const matchedOld = new Set<number>();
    const matchedNew = new Set<number>();
    const modified: Array<{ label: string; from: string; to: string }> = [];

    for (let i = 0; i < oldItems.length; i++) {
      const o = oldItems[i];
      const matchIdx = newItems.findIndex((n, j) => {
        if (matchedNew.has(j) || o.kind !== n.kind) return false;
        if (o.kind === 'checklist' && n.kind === 'checklist') {
          return o.checklistId === n.checklistId;
        }
        if (o.kind === 'dua' && n.kind === 'dua') return o.duaId === n.duaId;
        if (o.kind === 'surah' && n.kind === 'surah') {
          return (
            o.surahId === n.surahId &&
            o.startAyah === n.startAyah &&
            o.endAyah === n.endAyah
          );
        }
        return false;
      });
      if (matchIdx !== -1) {
        matchedOld.add(i);
        matchedNew.add(matchIdx);
        const n = newItems[matchIdx];
        if (
          o.kind === 'dua' &&
          n.kind === 'dua' &&
          o.targetCount !== n.targetCount
        ) {
          modified.push({
            label: formatNormalizedRoutineItemLabel(n),
            from: formatDetail(o),
            to: formatDetail(n),
          });
        }
      }
    }

    for (let i = 0; i < oldItems.length; i++) {
      if (matchedOld.has(i)) continue;
      const o = oldItems[i];
      if (o.kind !== 'surah') continue;
      const matchIdx = newItems.findIndex(
        (n, j) =>
          !matchedNew.has(j) && n.kind === 'surah' && n.surahId === o.surahId
      );
      if (matchIdx !== -1) {
        matchedOld.add(i);
        matchedNew.add(matchIdx);
        const n = newItems[matchIdx];
        modified.push({
          label: `সূরা ${SURAH_MAP[n.kind === 'surah' ? n.surahId : 1]?.nameBangla ?? ''}`,
          from: formatDetail(o),
          to: formatDetail(n),
        });
      }
    }

    const added = newItems
      .filter((_, j) => !matchedNew.has(j))
      .map((it) => ({
        label: formatNormalizedRoutineItemLabel(it),
        detail: formatDetail(it),
      }));

    const removed = oldItems
      .filter((_, i) => !matchedOld.has(i))
      .map((it) => ({
        label: formatNormalizedRoutineItemLabel(it),
        detail: formatDetail(it),
        isPersonalCustomDua: it.kind === 'dua' && isCustomDuaId(it.duaId),
      }));

    const reordered =
      added.length === 0 &&
      removed.length === 0 &&
      modified.length === 0 &&
      oldItems.length === newItems.length &&
      oldItems.some((o, idx) => {
        const n = newItems[idx];
        if (!n || o.kind !== n.kind) return true;
        return o.kind === 'dua' && n.kind === 'dua'
          ? o.duaId !== n.duaId
          : o.kind === 'surah' && n.kind === 'surah'
            ? o.surahId !== n.surahId
            : false;
      });

    const hasPersonalCustomRemoval = removed.some((r) => r.isPersonalCustomDua);
    const hasChanges =
      added.length > 0 || removed.length > 0 || modified.length > 0 || reordered;

    return {
      oldCount: oldItems.length,
      newCount: newItems.length,
      added,
      removed,
      modified,
      reordered,
      hasPersonalCustomRemoval,
      hasChanges,
    };
  }, [updateCandidate]);

  // Split routines into Today's Scheduled vs Other/Manual
  const todayWeekday = clock.islamicWeekday;
  const { todayRoutines, otherRoutines, todayCompletedCount, todayAvgPercent } =
    useMemo(() => {
      const today: Routine[] = [];
      const other: Routine[] = [];
      let completedCount = 0;
      let percentSum = 0;

      for (const r of routines ?? []) {
        if (r.assignedDays.includes(todayWeekday)) {
          today.push(r);
          const prog = progressMap.get(r.id);
          const completedIndexes = getCompletedItemIndexes(r, prog);
          const partialSurah =
            prog?.lastReadItemIndex !== undefined &&
            prog.lastReadAyah !== undefined &&
            !completedIndexes.includes(prog.lastReadItemIndex)
              ? { itemIndex: prog.lastReadItemIndex, ayahNumber: prog.lastReadAyah }
              : undefined;
          const pct = prog
            ? computeRoutineProgressMetrics(r, completedIndexes, partialSurah)
                .percentage
            : 0;
          percentSum += Math.min(100, Math.max(0, pct));
          if (pct >= 100) completedCount += 1;
        } else {
          other.push(r);
        }
      }

      const avgPct =
        today.length > 0 ? Math.round(percentSum / today.length) : 0;

      return {
        todayRoutines: today,
        otherRoutines: other,
        todayCompletedCount: completedCount,
        todayAvgPercent: avgPct,
      };
    }, [routines, todayWeekday, progressMap]);

  const renderRoutineRow = (routine: Routine, index: number) => {
    const prog = progressMap.get(routine.id);
    const routineItems = getRoutineItems(routine);
    const summary = getRoutineSummaryCounts(routine);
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
    const isMenuOpen = openMenuState?.routineId === routine.id;
    const hasProgress = Boolean(
      prog && (prog.completedAyahsCount > 0 || completedItemsCount > 0)
    );
    const scheduleText =
      routine.assignedDays.length === 7
        ? 'প্রতিদিন'
        : routine.assignedDays.length === 0
          ? 'ম্যানুয়াল'
          : routine.assignedDays.map((d) => DAY_SHORT_BN[d]).join(', ');

    const hasTemplateUpdate = Boolean(
      routine.sourceTemplateId &&
        routineTemplateMap[routine.sourceTemplateId] &&
        routineTemplateMap[routine.sourceTemplateId].version >
          (routine.sourceTemplateVersion ?? 0)
    );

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
        className={`py-3.5 sm:py-3 flex items-center justify-between gap-3 transition-opacity active:opacity-75 cursor-pointer group ${
          index > 0 ? 'sukoon-divider-soft-top' : 'pt-1'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <RoutineProgressRing percentage={percentage} />

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3
                className={`font-semibold text-[15px] leading-snug truncate ${
                  isCompleted ? 'text-secondary' : 'text-primary'
                }`}
              >
                {routine.title}
              </h3>
              {hasTemplateUpdate && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setUpdateCandidate({
                      routine,
                      template: routineTemplateMap[routine.sourceTemplateId!],
                    });
                  }}
                  className="inline-flex items-center gap-1 min-h-[28px] sm:min-h-0 px-2 py-0.5 rounded-full text-[11px] sm:text-[10px] font-semibold cursor-pointer transition-opacity active:opacity-75 bg-accent-soft text-accent"
                >
                  <Sparkles className="w-2.5 h-2.5" />
                  আপডেট
                </button>
              )}
            </div>
            <p className="text-xs mt-0.5 truncate text-muted">
              {scheduleText} • {formatRoutineSummaryBn(summary)}
            </p>
          </div>
        </div>

        <div
          className="flex items-center gap-1 shrink-0 -mr-1.5 relative"
          data-routine-menu
        >
          <span
            className={`text-xs font-medium tabular-nums pr-0.5 ${
              isCompleted ? 'text-accent' : 'text-muted'
            }`}
          >
            {toBanglaDigits(completedItemsCount)}/
            {toBanglaDigits(routineItems.length)}
          </span>

          <IconButton
            variant="ghost"
            size="sm"
            active={isMenuOpen}
            label={`${routine.title} অপশন`}
            title="আরও অপশন"
            aria-expanded={isMenuOpen}
            aria-haspopup="menu"
            onClick={(e) => {
              e.stopPropagation();
              const trigger = e.currentTarget;
              setOpenMenuState((prev) =>
                prev?.routineId === routine.id
                  ? null
                  : { routineId: routine.id, anchorEl: trigger }
              );
            }}
          >
            <MoreVertical className="w-4 h-4" />
          </IconButton>

          <FloatingPopover
            open={isMenuOpen}
            anchorEl={isMenuOpen ? openMenuState?.anchorEl ?? null : null}
            onClose={closeRoutineMenu}
            role="menu"
            ariaLabel={`${routine.title} অপশন`}
            preferredSide="bottom"
            align="end"
            offset={6}
            className="min-w-[172px] rounded-2xl border py-1.5 shadow-lg bg-elevated border-subtle"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                closeRoutineMenu();
                openEditModal(routine);
              }}
              className="w-full px-3.5 py-2.5 sm:py-2 text-left text-xs font-medium flex items-center gap-2.5 cursor-pointer transition-opacity active:opacity-70 text-primary"
            >
              <Edit3 className="w-3.5 h-3.5 shrink-0 text-muted" />
              সম্পাদনা করুন
            </button>
            {hasProgress && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  closeRoutineMenu();
                  void handleResetProgress(routine);
                }}
                className="w-full px-3.5 py-2.5 sm:py-2 text-left text-xs font-medium flex items-center gap-2.5 cursor-pointer transition-opacity active:opacity-70 text-primary"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0 text-muted" />
                অগ্রগতি রিসেট
              </button>
            )}
            <div className="my-1 border-t border-subtle" />
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                closeRoutineMenu();
                setDeleteCandidate(routine);
              }}
              className="w-full px-3.5 py-2.5 sm:py-2 text-left text-xs font-medium flex items-center gap-2.5 cursor-pointer transition-opacity active:opacity-70 text-danger"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              মুছে ফেলুন
            </button>
          </FloatingPopover>
        </div>
      </div>
    );
  };

  const renderTemplateRow = (tpl: ActiveRoutineTemplate, index: number) => {
    const isAdopted = adoptedRoutineByTemplateId.has(tpl.id);
    const { items: tplItems } = templateToRoutineItems(tpl);
    const summary = getRoutineSummaryCounts(tplItems);
    const scheduleText =
      tpl.assignedDays.length === 7
        ? 'প্রতিদিন'
        : tpl.assignedDays.length === 0
          ? 'ম্যানুয়াল'
          : tpl.assignedDays.map((d) => DAY_SHORT_BN[d]).join(', ');

    return (
      <div
        key={tpl.id}
        className={`py-3.5 sm:py-3 flex items-center justify-between gap-3 group ${
          index > 0 ? 'sukoon-divider-soft-top' : 'pt-1'
        } ${isAdopted ? 'opacity-80' : ''}`}
      >
        <button
          type="button"
          onClick={() => setPreviewTemplate(tpl)}
          className="min-w-0 flex-1 text-left space-y-0.5 cursor-pointer rounded-lg transition-opacity active:opacity-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <h3 className="font-semibold text-[15px] leading-snug truncate">
              {tpl.title}
            </h3>
            {tpl.seasonTag && (
              <Badge variant="gold" size="sm" className="shrink-0">
                {tpl.seasonTag}
              </Badge>
            )}
          </div>
          {tpl.description && (
            <p className="text-xs leading-relaxed line-clamp-2 text-secondary">
              {tpl.description}
            </p>
          )}
          <p className="text-[11px] truncate text-muted pt-0.5">
            {scheduleText} • {formatRoutineSummaryBn(summary)}
          </p>
        </button>

        {isAdopted ? (
          <button
            type="button"
            onClick={() => setPreviewTemplate(tpl)}
            aria-label={`${tpl.title} বিস্তারিত দেখুন`}
            className="flex items-center gap-1.5 shrink-0 min-h-[40px] sm:min-h-0 px-1 rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
          >
            <span
              className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-accent-soft text-accent"
              title="যোগ করা আছে"
            >
              <Check className="w-3.5 h-3.5" />
            </span>
            <ChevronRight className="w-4 h-4 shrink-0 transition-transform group-hover:translate-x-0.5 text-muted" />
          </button>
        ) : (
          <PillButton
            variant="soft"
            size="sm"
            onClick={() => {
              void handleAdoptTemplate(tpl, false);
            }}
            aria-label={`${tpl.title} যোগ করুন`}
            className="shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            যোগ
          </PillButton>
        )}
      </div>
    );
  };

  const showTodaySummary =
    activeTab === 'mine' && !isReordering && todayRoutines.length > 0;
  const allTodayDone =
    todayRoutines.length > 0 && todayCompletedCount === todayRoutines.length;

  return (
    <div className="pb-28">
      {/* Full-Bleed Tinted Top Band */}
      <section className="w-full safe-top bg-surface">
        <div className="max-w-2xl mx-auto px-5 pt-5 pb-5 space-y-4">
          <TabHeader
            title="আমলের রুটিন"
            subtitle="দৈনিক ও সাপ্তাহিক তিলাওয়াত, দুআ এবং মুহাসাবার সূচি"
            rightAction={
              <div className="flex items-center gap-2 shrink-0">
                <PillButton
                  variant="primary"
                  size="sm"
                  onClick={openCreateModal}
                  aria-label="নতুন রুটিন তৈরি করুন"
                >
                  <Plus className="w-4 h-4" />
                  <span>নতুন</span>
                </PillButton>
                <TwoLineMenuButton open={menuOpen} onClick={onOpenMenu} />
              </div>
            }
          />

          {/* Calm Editorial Today's Summary Strip */}
          {showTodaySummary && (
            <div className="pt-3 sukoon-divider-top space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-sm sm:text-xs font-semibold tabular-nums text-primary">
                    আজকের আমল ({DAY_NAMES_BN[todayWeekday]}) •{' '}
                    {toBanglaDigits(todayCompletedCount)}/
                    {toBanglaDigits(todayRoutines.length)}টি সম্পন্ন
                  </span>
                  {allTodayDone && (
                    <Badge variant="accent" size="sm" className="gap-0.5">
                      <Check className="w-3 h-3 sm:w-2.5 sm:h-2.5 stroke-[3]" />
                      সব সম্পন্ন
                    </Badge>
                  )}
                </div>
                <span className="text-xs font-medium tabular-nums text-muted">
                  {toBanglaDigits(todayAvgPercent)}%
                </span>
              </div>
              <ProgressBar value={todayAvgPercent} />
            </div>
          )}
        </div>
      </section>

      {/* Open Editorial Canvas Below (Zero Heavy Cards) */}
      <div className="max-w-2xl mx-auto px-5 pt-4 space-y-5">
        <UnderlineTabs<'mine' | 'suggested' | 'qaza'>
          value={activeTab}
          onChange={handleSelectTab}
          ariaLabel="রুটিন বিভাগ নির্বাচন"
          tabs={[
            {
              id: 'mine',
              label: 'আমার রুটিন',
              count:
                (routines ?? []).length > 0
                  ? toBanglaDigits((routines ?? []).length)
                  : undefined,
            },
            ...(routineTemplates.length > 0
              ? [
                  {
                    id: 'suggested' as const,
                    label: 'সাজেস্টেড',
                    count: toBanglaDigits(routineTemplates.length),
                  },
                ]
              : []),
            {
              id: 'qaza',
              label: 'কাজা নামাজ',
            },
          ]}
          rightAction={
            activeTab === 'mine' && (routines ?? []).length >= 2 ? (
              <IconButton
                variant="ghost"
                size="sm"
                active={isReordering}
                onClick={isReordering ? cancelReorderMode : enterReorderMode}
                title={isReordering ? 'ক্রম সাজানো বাতিল করুন' : 'ক্রম সাজান'}
                label={
                  isReordering
                    ? 'ক্রম সাজানো বাতিল করুন'
                    : 'রুটিনের ক্রম সাজান'
                }
                aria-pressed={isReordering}
              >
                <ArrowUpDown className="w-4 h-4" />
              </IconButton>
            ) : undefined
          }
        />

        {activeTab === 'qaza' ? (
          <QazaRoutineTab
            todayKey={clock.islamicDayKey}
            onOpenQazaDetails={onOpenQaza}
          />
        ) : activeTab === 'suggested' && routineTemplates.length > 0 ? (
          <div className="space-y-6">
            {unadoptedTemplates.length > 0 && (
              <Section
                title={
                  adoptedTemplates.length > 0 ? 'নতুন প্রস্তাবিত রুটিন' : undefined
                }
              >
                <div>
                  {unadoptedTemplates.map((tpl, idx) =>
                    renderTemplateRow(tpl, idx)
                  )}
                </div>
              </Section>
            )}

            {adoptedTemplates.length > 0 && (
              <Section
                title="ইতিমধ্যে যুক্ত"
                badge={
                  <Badge variant="surface" size="sm">
                    {toBanglaDigits(adoptedTemplates.length)}টি
                  </Badge>
                }
                divided={unadoptedTemplates.length > 0}
              >
                <div>
                  {adoptedTemplates.map((tpl, idx) =>
                    renderTemplateRow(tpl, idx)
                  )}
                </div>
              </Section>
            )}
          </div>
        ) : (routines ?? []).length === 0 ? (
          <EmptyState
            title="এখনো কোনো রুটিন তৈরি করা হয়নি"
            description="যেমন: জুমুআ রুটিন (সূরা কাহফ), বা দৈনিক রাতের আমল (সাজদাহ ও মুলক)।"
            action={
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <PillButton variant="primary" onClick={openCreateModal}>
                  <Plus className="w-4 h-4" />
                  প্রথম রুটিন তৈরি করুন
                </PillButton>
                {routineTemplates.length > 0 && (
                  <Button
                    variant="outline"
                    shape="pill"
                    onClick={() => setActiveTab('suggested')}
                    className="bg-surface"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-accent" />
                    সাজেস্টেড দেখুন ({toBanglaDigits(routineTemplates.length)}টি)
                  </Button>
                )}
              </div>
            }
          />
        ) : isReordering ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm sm:text-xs font-medium text-secondary">
                টেনে উপরে-নিচে ক্রম সাজান
              </p>
              <div className="flex items-center gap-1.5 shrink-0">
                <PillButton
                  variant="subtle"
                  size="sm"
                  onClick={cancelReorderMode}
                >
                  বাতিল
                </PillButton>
                <PillButton
                  variant="primary"
                  size="sm"
                  onClick={() => void handleSaveReorder()}
                >
                  <Check className="w-3.5 h-3.5" />
                  সংরক্ষণ
                </PillButton>
              </div>
            </div>

            <div className="space-y-2">
              {reorderDraftIds.map((id, idx) => {
                const routine = routinesById.get(id);
                if (!routine) return null;
                const isDragging = dragSession?.id === id;

                let shiftY = 0;
                let displayIndex = idx;
                if (dragSession) {
                  if (isDragging) {
                    displayIndex = dragSession.targetIndex;
                  } else if (
                    dragSession.fromIndex < dragSession.targetIndex &&
                    idx > dragSession.fromIndex &&
                    idx <= dragSession.targetIndex
                  ) {
                    shiftY = -dragSession.stepY;
                    displayIndex = idx - 1;
                  } else if (
                    dragSession.fromIndex > dragSession.targetIndex &&
                    idx >= dragSession.targetIndex &&
                    idx < dragSession.fromIndex
                  ) {
                    shiftY = dragSession.stepY;
                    displayIndex = idx + 1;
                  }
                }

                const itemCount = getRoutineItems(routine).length;
                const scheduleText =
                  routine.assignedDays.length === 7
                    ? 'প্রতিদিন'
                    : routine.assignedDays.length === 0
                      ? 'ম্যানুয়াল'
                      : routine.assignedDays
                          .map((d) => DAY_SHORT_BN[d])
                          .join(', ');

                return (
                  <div
                    key={id}
                    ref={(el) => {
                      reorderRowRefs.current.set(id, el);
                    }}
                    onPointerDown={(e) => handleDragPointerDown(id, e)}
                    onPointerMove={handleDragPointerMove}
                    onPointerUp={handleDragPointerEnd}
                    onPointerCancel={handleDragPointerEnd}
                    className={`relative rounded-2xl px-3 py-3 border flex items-center gap-2.5 select-none touch-none ${
                      isDragging
                        ? 'z-20 shadow-xl cursor-grabbing bg-elevated border-accent'
                        : 'z-0 cursor-grab bg-surface border-subtle'
                    }`}
                    style={
                      isDragging
                        ? { willChange: 'transform' }
                        : dragSession
                          ? {
                              transform: `translate3d(0, ${shiftY}px, 0)`,
                              transition:
                                'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)',
                              willChange: 'transform',
                            }
                          : undefined
                    }
                  >
                    <span
                      aria-hidden="true"
                      className={`p-1.5 -ml-1 rounded-xl shrink-0 ${
                        isDragging ? 'text-accent' : 'text-muted'
                      }`}
                    >
                      <GripVertical className="w-4 h-4" />
                    </span>

                    <span className="w-6 h-6 rounded-full text-[11px] font-semibold tabular-nums flex items-center justify-center shrink-0 bg-accent-soft text-accent">
                      {toBanglaDigits(displayIndex + 1)}
                    </span>

                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold truncate">
                        {routine.title}
                      </p>
                      <p className="text-[11px] truncate text-muted">
                        {scheduleText} • {toBanglaDigits(itemCount)}টি অংশ
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {todayRoutines.length > 0 && (
              <Section
                title="আজকের রুটিন"
                badge={
                  <Badge variant="accent" size="sm">
                    {toBanglaDigits(todayRoutines.length)}টি
                  </Badge>
                }
              >
                <div>
                  {todayRoutines.map((routine, idx) =>
                    renderRoutineRow(routine, idx)
                  )}
                </div>
              </Section>
            )}

            {otherRoutines.length > 0 && (
              <Section
                title={
                  todayRoutines.length > 0
                    ? 'অন্যান্য ও ম্যানুয়াল'
                    : 'আপনার রুটিনসমূহ'
                }
                badge={
                  <Badge variant="surface" size="sm">
                    {toBanglaDigits(otherRoutines.length)}টি
                  </Badge>
                }
                divided={todayRoutines.length > 0}
              >
                <div>
                  {otherRoutines.map((routine, idx) =>
                    renderRoutineRow(routine, idx)
                  )}
                </div>
              </Section>
            )}
          </div>
        )}
      </div>

      {/* Template Preview & Adopt BottomSheet */}
      {(() => {
        const adoptedRoutine = previewTemplate
          ? adoptedRoutineByTemplateId.get(previewTemplate.id)
          : undefined;
        const previewItems = previewTemplate
          ? getRoutineItems({
              surahIds: [],
              items: templateToRoutineItems(previewTemplate).items,
            })
          : [];
        return (
          <BottomSheet
            open={Boolean(previewTemplate)}
            onClose={() => setPreviewTemplate(null)}
            title={previewTemplate?.title ?? ''}
            subtitle={
              previewTemplate
                ? `${toBanglaDigits(previewItems.length)}টি অংশ${
                    previewTemplate.seasonTag
                      ? ` • ${previewTemplate.seasonTag}`
                      : ''
                  }${adoptedRoutine ? ' • যোগ করা আছে' : ''}`
                : undefined
            }
            icon={<Sparkles className="w-4 h-4" />}
            footer={
              previewTemplate ? (
                adoptedRoutine ? (
                  <>
                    <Button
                      variant="outline"
                      shape="pill"
                      className="flex-1 bg-surface"
                      onClick={() =>
                        void handleAdoptTemplate(previewTemplate, false)
                      }
                    >
                      আরেকটি কপি
                    </Button>
                    <PillButton
                      variant="primary"
                      className="flex-1"
                      onClick={() => {
                        setPreviewTemplate(null);
                        onOpenRoutineDetails(adoptedRoutine);
                      }}
                    >
                      রুটিন খুলুন
                      <ChevronRight className="w-3.5 h-3.5" />
                    </PillButton>
                  </>
                ) : (
                  <>
                    <Button
                      variant="outline"
                      shape="pill"
                      className="flex-1 bg-surface"
                      onClick={() =>
                        void handleAdoptTemplate(previewTemplate, true)
                      }
                    >
                      যোগ করে এডিট
                    </Button>
                    <PillButton
                      variant="primary"
                      className="flex-1"
                      onClick={() =>
                        void handleAdoptTemplate(previewTemplate, false)
                      }
                    >
                      <Plus className="w-3.5 h-3.5" />
                      রুটিনে যোগ করুন
                    </PillButton>
                  </>
                )
              ) : undefined
            }
          >
            {previewTemplate && (
              <>
                {previewTemplate.description && (
                  <p className="text-sm sm:text-xs leading-relaxed text-secondary">
                    {previewTemplate.description}
                  </p>
                )}

                <div className="space-y-1.5">
                  {previewItems.map((it, idx) => (
                    <div
                      key={idx}
                      className="px-3.5 py-2.5 sm:px-3 sm:py-2 rounded-xl text-sm sm:text-xs flex items-center justify-between gap-2 bg-surface"
                    >
                      <span className="font-medium">
                        {toBanglaDigits(idx + 1)}.{' '}
                        {formatNormalizedRoutineItemLabel(it)}
                      </span>
                      <span className="text-xs sm:text-[10px] shrink-0 text-muted">
                        {it.kind === 'checklist'
                          ? 'আমল'
                          : it.kind === 'dua'
                            ? 'দুআ'
                            : 'সূরা'}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </BottomSheet>
        );
      })()}

      {/* Non-Destructive Template Update BottomSheet */}
      <BottomSheet
        open={Boolean(updateCandidate && templateDiff)}
        onClose={() => setUpdateCandidate(null)}
        title={
          updateCandidate
            ? `“${updateCandidate.routine.title}” আপডেট করবেন?`
            : ''
        }
        subtitle={
          updateCandidate && templateDiff
            ? `ভার্সন ${toBanglaDigits(updateCandidate.routine.sourceTemplateVersion ?? 1)} → ${toBanglaDigits(updateCandidate.template.version)} • ${toBanglaDigits(templateDiff.oldCount)}টি → ${toBanglaDigits(templateDiff.newCount)}টি অংশ`
            : undefined
        }
        icon={<Sparkles className="w-4 h-4" />}
        maxWidthClass="max-w-md"
        footer={
          updateCandidate ? (
            <>
              <Button
                variant="outline"
                size="lg"
                className="flex-1 bg-surface"
                onClick={() =>
                  void handleDismissTemplateUpdate(
                    updateCandidate.routine,
                    updateCandidate.template
                  )
                }
              >
                নিজেরটা রাখুন
              </Button>
              <Button
                variant="primary"
                size="lg"
                className="flex-1"
                onClick={() =>
                  void handleApplyTemplateUpdate(
                    updateCandidate.routine,
                    updateCandidate.template
                  )
                }
              >
                নতুন ভার্সনে আপডেট
              </Button>
            </>
          ) : undefined
        }
      >
        {updateCandidate && templateDiff && (
          <>
            <p className="text-xs leading-relaxed text-secondary">
              অ্যাডমিন থেকে এই রুটিনের নতুন সংস্করণ প্রকাশিত হয়েছে। আপনার রুটিনের
              নাম, সময়সূচি ও আজকের পড়া অংশগুলো সংরক্ষিত থাকবে।
            </p>

            {templateDiff.hasChanges ? (
              <div className="rounded-2xl border p-3 space-y-2.5 bg-surface border-subtle">
                {templateDiff.added.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold text-accent">
                      নতুন যুক্ত হয়েছে ({toBanglaDigits(templateDiff.added.length)}
                      টি)
                    </p>
                    <div className="space-y-1">
                      {templateDiff.added.map((entry, idx) => (
                        <div
                          key={`add-${idx}`}
                          className="flex items-center justify-between gap-2 text-xs py-1 px-2 rounded-xl bg-accent-soft"
                        >
                          <span className="flex items-center gap-1.5 min-w-0 font-medium">
                            <Plus className="w-3.5 h-3.5 shrink-0 text-accent" />
                            <span className="truncate">{entry.label}</span>
                          </span>
                          <span className="text-[11px] shrink-0 tabular-nums text-secondary">
                            {entry.detail}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {templateDiff.modified.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold text-gold">
                      পরিবর্তিত হয়েছে (
                      {toBanglaDigits(templateDiff.modified.length)}টি)
                    </p>
                    <div className="space-y-1">
                      {templateDiff.modified.map((entry, idx) => (
                        <div
                          key={`mod-${idx}`}
                          className="flex items-center justify-between gap-2 text-xs py-1 px-2 rounded-xl bg-elevated"
                        >
                          <span className="flex items-center gap-1.5 min-w-0 font-medium">
                            <RefreshCw className="w-3 h-3 shrink-0 text-gold" />
                            <span className="truncate">{entry.label}</span>
                          </span>
                          <span className="text-[11px] shrink-0 tabular-nums text-muted">
                            {entry.from} → {entry.to}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {templateDiff.removed.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold text-muted">
                      নতুন তালিকায় থাকছে না (
                      {toBanglaDigits(templateDiff.removed.length)}টি)
                    </p>
                    <div className="space-y-1">
                      {templateDiff.removed.map((entry, idx) => (
                        <div
                          key={`rem-${idx}`}
                          className={`flex items-center justify-between gap-2 text-xs py-1 px-2 rounded-xl ${
                            entry.isPersonalCustomDua
                              ? 'bg-danger-soft'
                              : 'bg-elevated'
                          }`}
                        >
                          <span className="flex items-center gap-1.5 min-w-0">
                            <Minus
                              className={`w-3.5 h-3.5 shrink-0 ${
                                entry.isPersonalCustomDua
                                  ? 'text-danger'
                                  : 'text-muted'
                              }`}
                            />
                            <span className="truncate">
                              {entry.label}
                              {entry.isPersonalCustomDua ? ' (আমার দুআ)' : ''}
                            </span>
                          </span>
                          <span className="text-[11px] shrink-0 tabular-nums text-muted">
                            {entry.detail}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {templateDiff.reordered && (
                  <p className="text-xs flex items-center gap-1.5 text-secondary">
                    <RefreshCw className="w-3.5 h-3.5 shrink-0 text-accent" />
                    <span>
                      সূরা ও দুআর ক্রম নতুন সংস্করণ অনুযায়ী সাজানো হবে।
                    </span>
                  </p>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border p-3 text-xs bg-surface border-subtle text-secondary">
                তালিকার আইটেমগুলো একই রয়েছে (কেবল টেমপ্লেট বিবরণ বা সময়সূচি
                হালনাগাদ হয়েছে)।
              </div>
            )}

            {templateDiff.hasPersonalCustomRemoval && (
              <div
                className="rounded-2xl px-3 py-2.5 text-[11px] leading-relaxed flex items-start gap-2 border bg-gold-soft text-primary"
                style={{
                  borderColor:
                    'color-mix(in srgb, var(--gold) 28%, transparent)',
                }}
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-gold" />
                <span>
                  এই রুটিনে আপনার যোগ করা <strong>আমার দুআ</strong> রয়েছে।
                  আপডেট করলে রুটিনটি মূল টেমপ্লেটে ফিরে যাবে; নিজের সংস্করণ ধরে
                  রাখতে <strong>“নিজেরটা রাখুন”</strong> চাপুন।
                </span>
              </div>
            )}
          </>
        )}
      </BottomSheet>

      {/* Safe Delete Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(deleteCandidate)}
        title="রুটিনটি মুছে ফেলবেন?"
        description={
          deleteCandidate
            ? `“${deleteCandidate.title}” এবং এর আজকের অগ্রগতি স্থায়ীভাবে মুছে যাবে।`
            : ''
        }
        confirmLabel="মুছে ফেলুন"
        variant="danger"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteCandidate(null)}
      />

      {/* Create / Edit Routine Full-Screen Editor */}
      <RoutineEditorModal
        open={isEditorOpen}
        editingRoutine={editingRoutine}
        allRoutines={routines ?? []}
        settings={settings}
        onClose={() => setIsEditorOpen(false)}
      />
    </div>
  );
}
