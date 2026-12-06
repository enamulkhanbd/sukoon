import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronDown,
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
  X,
} from 'lucide-react';
import {
  RUQYAH_QURAN_ITEM_IDS,
  SALAH_COMMON_DUA_IDS,
  SALAH_FAJR_SPECIAL_IDS,
  SALAH_MAGHRIB_SPECIAL_IDS,
  type DuaItem,
} from '../data/duas';
import type { ActiveRoutineTemplate } from '../data/cmsTypes';
import type { MuhasabahCategoryKey } from '../data/muhasabah';
import { SURAH_MAP, SURAHS } from '../data/surahs';
import {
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
import {
  useDuasCatalog,
  useRoutineTemplates,
} from '../services/contentCatalog';
import {
  isCustomDuaId,
  searchCustomDuas,
  useCustomDuas,
} from '../services/customDuas';
import {
  DAY_SHORT_BN,
  formatNormalizedRoutineItemLabel,
  formatRoutineSummaryBn,
  toBanglaDigits,
} from '../utils/formatters';
import { searchDuas, searchSurahs } from '../utils/searchEngine';
import { QazaRoutineTab } from './QazaRoutineTab';
import {
  SoftSearchInput,
  TabHeader,
  TopBar,
  TwoLineMenuButton,
  UnderlineTabs,
} from './NavigationChrome';
import { useToast } from './ToastProvider';

interface DraftSurahItem {
  uid: string;
  kind: 'surah';
  surahId: number;
  startAyah: number;
  endAyah: number;
  startText: string;
  endText: string;
}

interface DraftDuaItem {
  uid: string;
  kind: 'dua';
  duaId: string;
  targetCount: number;
  countText: string;
}

interface DraftChecklistItem {
  uid: string;
  kind: 'checklist';
  checklistId: string;
  titleBangla: string;
  categoryKey?: MuhasabahCategoryKey;
}

type DraftRoutineItem = DraftSurahItem | DraftDuaItem | DraftChecklistItem;

const BANGLA_DIGIT_MAP: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

function parseAyahNumberInput(raw: string): number | null {
  const normalized = raw
    .trim()
    .replace(/[০-৯]/g, (ch) => BANGLA_DIGIT_MAP[ch] ?? ch);
  if (!/^\d+$/.test(normalized)) return null;
  return parseInt(normalized, 10);
}

let draftUidCounter = 1;
function createDraftSurahItem(
  surahId: number,
  startAyah: number,
  endAyah: number
): DraftSurahItem {
  return {
    uid: `item-${draftUidCounter++}`,
    kind: 'surah',
    surahId,
    startAyah,
    endAyah,
    startText: String(startAyah),
    endText: String(endAyah),
  };
}

function createDraftDuaItem(duaId: string, targetCount: number): DraftDuaItem {
  return {
    uid: `item-${draftUidCounter++}`,
    kind: 'dua',
    duaId,
    targetCount,
    countText: String(targetCount),
  };
}

function createDraftChecklistItem(
  checklistId: string,
  titleBangla: string,
  categoryKey?: MuhasabahCategoryKey
): DraftChecklistItem {
  return {
    uid: `item-${draftUidCounter++}`,
    kind: 'checklist',
    checklistId,
    titleBangla,
    categoryKey,
  };
}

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
  const {
    version: catalogVersion,
    chapters: DUA_CHAPTERS,
    chapterMap: DUA_CHAPTER_MAP,
    duas: DUAS,
    duaMap: DUA_MAP,
  } = useDuasCatalog();
  const {
    customDuaItems,
    customDuaMap,
    version: customVersion,
  } = useCustomDuas();
  const lookupDua = (duaId: string) =>
    isCustomDuaId(duaId) ? customDuaMap[duaId] : DUA_MAP[duaId];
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
  const routines = useLiveQuery(
    async () => sortRoutines(await db.routines.toArray()),
    []
  );
  const progressList = useLiveQuery(() => db.routineProgress.toArray(), []);

  // Reorder Mode state
  const [isReordering, setIsReordering] = useState(false);
  const [openMenuRoutineId, setOpenMenuRoutineId] = useState<string | null>(null);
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
  const [isModalOpen, setIsModalOpen] = useState(false);
  const pushedEditorHistoryRef = useRef(false);

  const closeEditorModal = useCallback(() => {
    if (pushedEditorHistoryRef.current) {
      pushedEditorHistoryRef.current = false;
      window.history.back();
    }
    setIsModalOpen(false);
  }, []);

  // Modal form state
  const [title, setTitle] = useState('');
  const [assignedDays, setAssignedDays] = useState<number[]>([]);
  const [items, setItems] = useState<DraftRoutineItem[]>([]);
  const [pickerTab, setPickerTab] = useState<'surah' | 'dua'>('surah');
  const [pickerQuery, setPickerQuery] = useState('');
  const [expandedDuaCategoryId, setExpandedDuaCategoryId] = useState<
    number | 'custom' | null
  >(null);
  const [formError, setFormError] = useState<string | null>(null);

  const openCreateModal = () => {
    setEditingRoutine(null);
    setTitle('');
    setAssignedDays([]);
    setItems([]);
    setPickerTab('surah');
    setPickerQuery('');
    setExpandedDuaCategoryId(null);
    setFormError(null);
    setIsModalOpen(true);
  };

  useEffect(() => {
    if (shouldOpenCreate) {
      openCreateModal();
      onHandledCreate?.();
    }
  }, [shouldOpenCreate, onHandledCreate]);

  useEffect(() => {
    if (!isModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    try {
      window.history.pushState(
        { sukoonRoutineEditor: true },
        '',
        window.location.href
      );
      pushedEditorHistoryRef.current = true;
    } catch {
      pushedEditorHistoryRef.current = false;
    }

    const handlePopState = () => {
      if (pushedEditorHistoryRef.current) {
        pushedEditorHistoryRef.current = false;
        setIsModalOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeEditorModal();
      }
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isModalOpen, closeEditorModal]);

  const openEditModal = (routine: Routine) => {
    setEditingRoutine(routine);
    setTitle(routine.title);
    setAssignedDays([...routine.assignedDays]);
    setItems(
      getRoutineItems(routine).map((it) =>
        it.kind === 'checklist'
          ? createDraftChecklistItem(
              it.checklistId,
              it.titleBangla,
              it.categoryKey
            )
          : it.kind === 'dua'
            ? createDraftDuaItem(it.duaId, it.targetCount)
            : createDraftSurahItem(it.surahId, it.startAyah, it.endAyah)
      )
    );
    setPickerTab('surah');
    setPickerQuery('');
    setExpandedDuaCategoryId(null);
    setFormError(null);
    setIsModalOpen(true);
  };

  const toggleDay = (dayIndex: number) => {
    setAssignedDays((prev) =>
      prev.includes(dayIndex)
        ? prev.filter((d) => d !== dayIndex)
        : [...prev, dayIndex].sort((a, b) => a - b)
    );
  };

  const addSurahItem = (id: number) => {
    const meta = SURAH_MAP[id];
    if (!meta) return;
    setItems((prev) => [
      ...prev,
      createDraftSurahItem(id, 1, meta.versesCount),
    ]);
    toast.success(`${meta.nameBangla} তালিকায় যুক্ত হয়েছে`);
  };

  const toggleSurahInPicker = (id: number) => {
    const existingIndexes = items
      .map((it, idx) => (it.kind === 'surah' && it.surahId === id ? idx : -1))
      .filter((idx) => idx !== -1);

    if (existingIndexes.length === 0) {
      addSurahItem(id);
      return;
    }

    setItems((prev) =>
      prev.filter((it) => !(it.kind === 'surah' && it.surahId === id))
    );
    const name = SURAH_MAP[id]?.nameBangla ?? 'সূরা';
    toast.info(`${name} তালিকা থেকে সরানো হয়েছে`);
  };

  const addDuaItem = (duaId: string) => {
    const dua = lookupDua(duaId);
    if (!dua) return;
    setItems((prev) => [
      ...prev,
      createDraftDuaItem(duaId, Math.max(1, dua.repeatCount ?? 1)),
    ]);
    toast.success(`“${dua.titleBangla}” যুক্ত হয়েছে`);
  };

  const toggleDuaInPicker = (duaId: string) => {
    const exists = items.some((it) => it.kind === 'dua' && it.duaId === duaId);
    if (!exists) {
      addDuaItem(duaId);
      return;
    }
    setItems((prev) =>
      prev.filter((it) => !(it.kind === 'dua' && it.duaId === duaId))
    );
    const name = lookupDua(duaId)?.titleBangla ?? 'দুআ';
    toast.info(`“${name}” তালিকা থেকে সরানো হয়েছে`);
  };

  const addBulkDuas = (
    ids: readonly string[],
    groupLabel: string,
    alreadyPresentMsg: string
  ) => {
    const existingDuaIds = new Set(
      items.filter((it): it is DraftDuaItem => it.kind === 'dua').map((i) => i.duaId)
    );
    const toAdd = ids.filter((id) => !existingDuaIds.has(id));
    if (toAdd.length === 0) {
      toast.info(alreadyPresentMsg);
      return;
    }
    setItems((prev) => [
      ...prev,
      ...toAdd.map((id) =>
        createDraftDuaItem(id, Math.max(1, lookupDua(id)?.repeatCount ?? 1))
      ),
    ]);
    toast.success(`${toBanglaDigits(toAdd.length)}টি ${groupLabel} যুক্ত হয়েছে`);
  };

  const removeItem = (index: number) => {
    const removed = items[index];
    setItems((prev) => prev.filter((_, i) => i !== index));
    if (removed) {
      const name =
        removed.kind === 'checklist'
          ? removed.titleBangla
          : removed.kind === 'dua'
            ? lookupDua(removed.duaId)?.titleBangla ?? 'দুআ'
            : SURAH_MAP[removed.surahId]?.nameBangla ?? 'সূরা';
      toast.info(`${name} তালিকা থেকে সরানো হয়েছে`);
    }
  };

  const setItemFullSurah = (index: number) => {
    setItems((prev) =>
      prev.map((item, i) => {
        if (i !== index || item.kind !== 'surah') return item;
        const max = SURAH_MAP[item.surahId]?.versesCount ?? 1;
        return {
          ...item,
          startAyah: 1,
          endAyah: max,
          startText: '1',
          endText: String(max),
        };
      })
    );
  };

  const handleRangeTextChange = (
    index: number,
    field: 'start' | 'end',
    rawValue: string
  ) => {
    setItems((prev) =>
      prev.map((item, i) => {
        if (i !== index || item.kind !== 'surah') return item;
        const parsed = parseAyahNumberInput(rawValue);
        if (field === 'start') {
          return {
            ...item,
            startText: rawValue,
            startAyah: parsed ?? item.startAyah,
          };
        }
        return {
          ...item,
          endText: rawValue,
          endAyah: parsed ?? item.endAyah,
        };
      })
    );
  };

  const normalizeItemRangeOnBlur = (index: number) => {
    setItems((prev) =>
      prev.map((item, i) => {
        if (i !== index || item.kind !== 'surah') return item;
        const max = SURAH_MAP[item.surahId]?.versesCount ?? 1;
        const parsedStart = parseAyahNumberInput(item.startText);
        const parsedEnd = parseAyahNumberInput(item.endText);

        const nextStart = Math.min(
          Math.max(parsedStart ?? item.startAyah, 1),
          max
        );
        const nextEnd = Math.min(
          Math.max(parsedEnd ?? item.endAyah, nextStart),
          max
        );
        return {
          ...item,
          startAyah: nextStart,
          endAyah: nextEnd,
          startText: String(nextStart),
          endText: String(nextEnd),
        };
      })
    );
  };

  const handleDuaCountChange = (index: number, rawValue: string) => {
    setItems((prev) =>
      prev.map((item, i) => {
        if (i !== index || item.kind !== 'dua') return item;
        const parsed = parseAyahNumberInput(rawValue);
        return {
          ...item,
          countText: rawValue,
          targetCount: parsed ?? item.targetCount,
        };
      })
    );
  };

  const normalizeDuaCountOnBlur = (index: number) => {
    setItems((prev) =>
      prev.map((item, i) => {
        if (i !== index || item.kind !== 'dua') return item;
        const parsed = parseAyahNumberInput(item.countText);
        const clamped = Math.min(Math.max(parsed ?? item.targetCount, 1), 10000);
        return {
          ...item,
          targetCount: clamped,
          countText: String(clamped),
        };
      })
    );
  };

  const moveItem = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= items.length) return;
    setItems((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const trimmed = title.trim();
    if (!trimmed) {
      const msg = 'রুটিনের একটি নাম দিন।';
      setFormError(msg);
      toast.warning(msg);
      return;
    }
    if (items.length === 0) {
      const msg = 'অন্তত একটি সূরা বা দুআ নির্বাচন করুন।';
      setFormError(msg);
      toast.warning(msg);
      return;
    }

    const validatedItems: RoutineItem[] = [];

    for (const item of items) {
      if (item.kind === 'checklist') {
        validatedItems.push({
          kind: 'checklist',
          checklistId: item.checklistId,
          titleBangla: item.titleBangla,
          categoryKey: item.categoryKey,
        });
      } else if (item.kind === 'dua') {
        const dua = lookupDua(item.duaId);
        if (!dua) continue;
        const count = parseAyahNumberInput(item.countText);
        if (count === null || count < 1 || count > 10000) {
          const msg = `${dua.titleBangla}: সঠিক সংখ্যা দিন (১–১০,০০০)।`;
          setFormError(msg);
          toast.warning(msg);
          return;
        }
        validatedItems.push({
          kind: 'dua',
          duaId: item.duaId,
          targetCount: count,
        });
      } else {
        const meta = SURAH_MAP[item.surahId];
        if (!meta) continue;
        const start = parseAyahNumberInput(item.startText);
        const end = parseAyahNumberInput(item.endText);

        if (
          start === null ||
          end === null ||
          start < 1 ||
          end > meta.versesCount ||
          start > end
        ) {
          const msg = `${meta.nameBangla}: সঠিক আয়াত সংখ্যা দিন (১–${toBanglaDigits(
            meta.versesCount
          )} এবং শুরু ≤ শেষ)।`;
          setFormError(msg);
          toast.warning(msg);
          return;
        }
        validatedItems.push({
          kind: 'surah',
          surahId: item.surahId,
          startAyah: start,
          endAyah: end,
        });
      }
    }

    const nowTs = Date.now();
    const routine: Routine = {
      id: editingRoutine ? editingRoutine.id : `routine-${nowTs}`,
      title: trimmed,
      assignedDays,
      surahIds: validatedItems
        .filter(
          (i): i is Extract<RoutineItem, { surahId: number }> =>
            'surahId' in i && typeof i.surahId === 'number'
        )
        .map((i) => i.surahId),
      items: validatedItems,
      ...(editingRoutine?.sourceTemplateId
        ? {
          sourceTemplateId: editingRoutine.sourceTemplateId,
          sourceTemplateVersion: editingRoutine.sourceTemplateVersion,
        }
        : {}),
      sortOrder: editingRoutine
        ? editingRoutine.sortOrder
        : getNextRoutineSortOrder(routines ?? []),
      createdAt: editingRoutine ? editingRoutine.createdAt : nowTs,
      updatedAt: nowTs,
    };

    await db.routines.put(routine);

    // Remap today's progress safely if this routine was edited
    if (editingRoutine) {
      await remapRoutineProgressAfterItemUpdate({
        prevRoutine: editingRoutine,
        nextRoutine: routine,
        currentDayKey: clock.islamicDayKey,
        location: settings.fastingLocation,
        method: settings.fastingMethod,
      });
    }

    closeEditorModal();
    toast.success(
      editingRoutine
        ? `“${trimmed}” রুটিন আপডেট ও সংরক্ষিত হয়েছে`
        : `“${trimmed}” নতুন রুটিন সংরক্ষিত হয়েছে`
    );
  };

  const handleDelete = async (routine: Routine) => {
    await db.transaction('rw', [db.routines, db.routineProgress], async () => {
      await db.routines.delete(routine.id);
      await db.routineProgress.delete(routine.id);
    });
    toast.warning(`“${routine.title}” রুটিন মুছে ফেলা হয়েছে`);
  };

  const handleResetProgress = async (routine: Routine) => {
    await resetRoutineProgressForToday(routine.id, clock.islamicDayKey);
    toast.info(`“${routine.title}”-এর অগ্রগতি রিসেট করা হয়েছে`);
  };

  useEffect(() => {
    if (!openMenuRoutineId) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest('[data-routine-menu]')) {
        setOpenMenuRoutineId(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuRoutineId(null);
    };
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenuRoutineId]);

  useEffect(() => {
    setOpenMenuRoutineId(null);
  }, [activeTab, isReordering]);

  useEffect(() => {
    if (isReordering && (activeTab !== 'mine' || (routines?.length ?? 0) < 2)) {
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
        ? { top: rect.top, height: rect.height, midY: rect.top + rect.height / 2 }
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

    // Direct 60/120fps GPU transform on the dragged row (zero React re-renders per pixel)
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
    // Include any routine that may have arrived concurrently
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

  const filteredSurahs = useMemo(() => {
    const trimmed = pickerQuery.trim();
    if (!trimmed) return SURAHS;
    return searchSurahs(trimmed).map((r) => r.surah);
  }, [pickerQuery]);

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

  const sortedRoutineTemplates = useMemo(() => {
    const unadopted: ActiveRoutineTemplate[] = [];
    const adopted: ActiveRoutineTemplate[] = [];
    for (const tpl of routineTemplates) {
      if (adoptedRoutineByTemplateId.has(tpl.id)) {
        adopted.push(tpl);
      } else {
        unadopted.push(tpl);
      }
    }
    return [...unadopted, ...adopted];
  }, [routineTemplates, adoptedRoutineByTemplateId]);

  const templateToRoutineItems = (
    tpl: ActiveRoutineTemplate
  ): { items: RoutineItem[]; surahIds: number[] } => {
    const normalizedItems: RoutineItem[] = [];
    const surahIds: number[] = [];
    for (const raw of tpl.items) {
      if (raw.kind === 'checklist' && raw.checklistId && raw.titleBangla?.trim()) {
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

  const filteredCustomDuas = useMemo(() => {
    const trimmed = pickerQuery.trim();
    if (!trimmed) return customDuaItems;
    return searchCustomDuas(trimmed, customDuaItems);
  }, [pickerQuery, customDuaItems, customVersion]);

  const filteredDuas = useMemo(() => {
    const trimmed = pickerQuery.trim();
    if (!trimmed) return DUAS;
    return searchDuas(trimmed).map((r) => r.dua);
  }, [pickerQuery, DUAS, catalogVersion]);

  const groupedDuaCategories = useMemo(() => {
    const byChapter = new Map<number, DuaItem[]>();
    for (const dua of filteredDuas) {
      const list = byChapter.get(dua.chapterId);
      if (list) {
        list.push(dua);
      } else {
        byChapter.set(dua.chapterId, [dua]);
      }
    }
    return DUA_CHAPTERS.map((ch) => ({
      chapter: ch,
      duas: byChapter.get(ch.id) ?? [],
    })).filter((group) => group.duas.length > 0);
  }, [filteredDuas, DUA_CHAPTERS]);

  useEffect(() => {
    if (!updateCandidate) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setUpdateCandidate(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [updateCandidate]);

  const templateDiff = useMemo(() => {
    if (!updateCandidate) return null;
    const oldItems = getRoutineItems(updateCandidate.routine);
    const { items: tplRawItems, surahIds: tplSurahIds } = templateToRoutineItems(
      updateCandidate.template
    );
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

    // Pass 1: exact item matches (same surahId+range or same duaId or same checklistId)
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
        if (o.kind === 'dua' && n.kind === 'dua' && o.targetCount !== n.targetCount) {
          modified.push({
            label: formatNormalizedRoutineItemLabel(n),
            from: formatDetail(o),
            to: formatDetail(n),
          });
        }
      }
    }

    // Pass 2: same surahId with updated ayah range
    for (let i = 0; i < oldItems.length; i++) {
      if (matchedOld.has(i)) continue;
      const o = oldItems[i];
      if (o.kind !== 'surah') continue;
      const matchIdx = newItems.findIndex(
        (n, j) => !matchedNew.has(j) && n.kind === 'surah' && n.surahId === o.surahId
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

  const draftSummary = useMemo(
    () =>
      getRoutineSummaryCounts(
        items.map((it): RoutineItem =>
          it.kind === 'checklist'
            ? {
                kind: 'checklist',
                checklistId: it.checklistId,
                titleBangla: it.titleBangla,
                categoryKey: it.categoryKey,
              }
            : it.kind === 'dua'
              ? { kind: 'dua', duaId: it.duaId, targetCount: it.targetCount }
              : {
                  kind: 'surah',
                  surahId: it.surahId,
                  startAyah: it.startAyah,
                  endAyah: it.endAyah,
                }
        )
      ),
    [items]
  );

  return (
    <div className="pb-28">
      {/* Full-Bleed Tinted Top Band */}
      <section
        className="w-full safe-top"
        style={{ backgroundColor: 'var(--bg-surface)' }}
      >
        <div className="max-w-2xl mx-auto px-5 pt-5 pb-6">
          <TabHeader
            title="আমলের রুটিন"
            subtitle="দৈনিক বা সাপ্তাহিক আমলের জন্য কাস্টম সূরা ও দুআর তালিকা তৈরি করুন"
            rightAction={
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium transition-opacity active:opacity-85 cursor-pointer shrink-0"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-text)',
                  }}
                >
                  <Plus className="w-4 h-4" />
                  নতুন রুটিন
                </button>
                <TwoLineMenuButton open={menuOpen} onClick={onOpenMenu} />
              </div>
            }
          />
        </div>
      </section>

      {/* Open Editorial Canvas Below (Zero Boxes) */}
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
              <button
                type="button"
                onClick={isReordering ? cancelReorderMode : enterReorderMode}
                title={isReordering ? 'ক্রম সাজানো বাতিল করুন' : 'ক্রম সাজান'}
                aria-label={
                  isReordering
                    ? 'ক্রম সাজানো বাতিল করুন'
                    : 'রুটিনের ক্রম সাজান'
                }
                aria-pressed={isReordering}
                className="w-8 h-8 flex items-center justify-center cursor-pointer transition-colors active:opacity-70"
                style={{
                  color: isReordering ? 'var(--accent)' : 'var(--text-muted)',
                }}
              >
                <ArrowUpDown className="w-4 h-4" />
              </button>
            ) : undefined
          }
        />

        {activeTab === 'qaza' ? (
          <QazaRoutineTab
            todayKey={clock.islamicDayKey}
            onOpenQazaDetails={onOpenQaza}
          />
        ) : activeTab === 'suggested' && routineTemplates.length > 0 ? (
          <section>
            {sortedRoutineTemplates.map((tpl) => {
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
                  role="button"
                  tabIndex={0}
                  onClick={() => setPreviewTemplate(tpl)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setPreviewTemplate(tpl);
                    }
                  }}
                  className={`py-3.5 first:pt-1 last:pb-0 border-b last:border-b-0 flex items-center justify-between gap-3 transition-opacity active:opacity-75 cursor-pointer group ${
                    isAdopted ? 'opacity-80' : ''
                  }`}
                  style={{
                    borderColor:
                      'color-mix(in srgb, var(--border-subtle) 70%, transparent)',
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <h3 className="font-semibold text-[15px] leading-snug truncate">
                        {tpl.title}
                      </h3>
                      {tpl.seasonTag && (
                        <span
                          className="px-2.5 py-0.5 sm:px-2 rounded-full text-xs sm:text-[10px] font-semibold shrink-0"
                          style={{
                            backgroundColor: 'var(--gold-soft)',
                            color: 'var(--gold)',
                          }}
                        >
                          {tpl.seasonTag}
                        </span>
                      )}
                    </div>
                    <p
                      className="text-xs mt-0.5 truncate"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {scheduleText} • {formatRoutineSummaryBn(summary)}
                    </p>
                  </div>

                  {isAdopted ? (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className="inline-flex items-center justify-center w-5 h-5 rounded-full"
                        title="যোগ করা আছে"
                        aria-label="যোগ করা আছে"
                        style={{
                          backgroundColor: 'var(--accent-soft)',
                          color: 'var(--accent)',
                        }}
                      >
                        <Check className="w-3 h-3" />
                      </span>
                      <ChevronRight
                        className="w-4 h-4 shrink-0 transition-transform group-hover:translate-x-0.5"
                        style={{ color: 'var(--text-muted)' }}
                      />
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleAdoptTemplate(tpl, false);
                      }}
                      aria-label={`${tpl.title} যোগ করুন`}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium shrink-0 cursor-pointer transition-opacity active:opacity-80"
                      style={{
                        backgroundColor: 'var(--accent-soft)',
                        color: 'var(--accent)',
                      }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      যোগ
                    </button>
                  )}
                </div>
              );
            })}
          </section>
        ) : (routines ?? []).length === 0 ? (
          <div className="py-12 text-center space-y-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold">এখনো কোনো রুটিন তৈরি করা হয়নি</p>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                যেমন: জুমুআ রুটিন (সূরা কাহফ), বা দৈনিক রাতের আমল (সাজদাহ ও মুলক)।
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium cursor-pointer transition-opacity active:opacity-85"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-text)',
                }}
              >
                <Plus className="w-4 h-4" />
                প্রথম রুটিন তৈরি করুন
              </button>
              {routineTemplates.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab('suggested')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium border cursor-pointer transition-opacity active:opacity-80"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                  সাজেস্টেড দেখুন ({toBanglaDigits(routineTemplates.length)}টি)
                </button>
              )}
            </div>
          </div>
        ) : isReordering ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p
                className="text-xs font-medium"
                style={{ color: 'var(--text-secondary)' }}
              >
                টেনে উপরে-নিচে ক্রম সাজান
              </p>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={cancelReorderMode}
                  className="px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-opacity active:opacity-80"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  বাতিল
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveReorder()}
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-opacity active:opacity-85"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-text)',
                  }}
                >
                  <Check className="w-3.5 h-3.5" />
                  সংরক্ষণ
                </button>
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
                      : routine.assignedDays.map((d) => DAY_SHORT_BN[d]).join(', ');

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
                        ? 'z-20 shadow-xl cursor-grabbing'
                        : 'z-0 cursor-grab'
                    }`}
                    style={{
                      backgroundColor: isDragging
                        ? 'var(--bg-elevated)'
                        : 'var(--bg-surface)',
                      borderColor: isDragging
                        ? 'var(--accent)'
                        : 'var(--border-subtle)',
                      ...(isDragging
                        ? { willChange: 'transform' }
                        : dragSession
                          ? {
                              transform: `translate3d(0, ${shiftY}px, 0)`,
                              transition:
                                'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)',
                              willChange: 'transform',
                            }
                          : undefined),
                    }}
                  >
                    <span
                      aria-hidden="true"
                      className="p-1.5 -ml-1 rounded-xl shrink-0"
                      style={{ color: isDragging ? 'var(--accent)' : 'var(--text-muted)' }}
                    >
                      <GripVertical className="w-4 h-4" />
                    </span>

                    <span
                      className="w-6 h-6 rounded-full text-[11px] font-semibold tabular-nums flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: 'var(--accent-soft)',
                        color: 'var(--accent)',
                      }}
                    >
                      {toBanglaDigits(displayIndex + 1)}
                    </span>

                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold truncate">
                        {routine.title}
                      </p>
                      <p
                        className="text-[11px] truncate"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {scheduleText} • {toBanglaDigits(itemCount)}টি অংশ
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div>
            {(routines ?? []).map((routine) => {
              const prog = progressMap.get(routine.id);
              const routineItems = getRoutineItems(routine);
              const summary = getRoutineSummaryCounts(routine);
              const completedItemsCount = getCompletedItemIndexes(
                routine,
                prog
              ).length;
              const percentage = prog?.percentage ?? 0;
              const isMenuOpen = openMenuRoutineId === routine.id;
              const hasProgress = Boolean(prog && prog.completedAyahsCount > 0);
              const scheduleText =
                routine.assignedDays.length === 7
                  ? 'প্রতিদিন'
                  : routine.assignedDays.length === 0
                    ? 'ম্যানুয়াল'
                    : routine.assignedDays.map((d) => DAY_SHORT_BN[d]).join(', ');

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
                  className="py-3.5 first:pt-1 last:pb-0 border-b last:border-b-0 space-y-2 transition-opacity active:opacity-75 cursor-pointer group"
                  style={{
                    borderColor:
                      'color-mix(in srgb, var(--border-subtle) 70%, transparent)',
                  }}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="font-semibold text-[15px] leading-snug truncate">
                          {routine.title}
                        </h2>
                        {routine.sourceTemplateId &&
                          routineTemplateMap[routine.sourceTemplateId] &&
                          routineTemplateMap[routine.sourceTemplateId].version >
                          (routine.sourceTemplateVersion ?? 0) && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setUpdateCandidate({
                                  routine,
                                  template:
                                    routineTemplateMap[routine.sourceTemplateId!],
                                });
                              }}
                              className="inline-flex items-center gap-1 min-h-[32px] sm:min-h-0 px-2.5 py-1 sm:px-2 sm:py-0.5 rounded-full text-xs sm:text-[10px] font-semibold cursor-pointer transition-opacity active:opacity-75"
                              style={{
                                backgroundColor: 'var(--accent-soft)',
                                color: 'var(--accent)',
                              }}
                            >
                              <Sparkles className="w-2.5 h-2.5" />
                              আপডেট আছে
                            </button>
                          )}
                      </div>
                      <p
                        className="text-xs mt-0.5 truncate"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {scheduleText} • {formatRoutineSummaryBn(summary)}
                      </p>
                    </div>

                    <div
                      className="flex items-center gap-1 shrink-0 -mr-1.5 relative"
                      data-routine-menu
                    >
                      <span
                        className="text-xs font-medium tabular-nums pr-0.5"
                        style={{
                          color:
                            percentage >= 100
                              ? 'var(--accent)'
                              : 'var(--text-muted)',
                        }}
                      >
                        {toBanglaDigits(completedItemsCount)}/
                        {toBanglaDigits(routineItems.length)}
                      </span>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMenuRoutineId((prev) =>
                            prev === routine.id ? null : routine.id
                          );
                        }}
                        title="আরও অপশন"
                        aria-label={`${routine.title} অপশন`}
                        aria-expanded={isMenuOpen}
                        aria-haspopup="menu"
                        className="p-1.5 rounded-full transition-opacity active:opacity-60 cursor-pointer"
                        style={{
                          color: isMenuOpen
                            ? 'var(--accent)'
                            : 'var(--text-muted)',
                        }}
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>

                      {isMenuOpen && (
                        <div
                          role="menu"
                          onClick={(e) => e.stopPropagation()}
                          className="absolute right-0 top-full mt-1 z-30 min-w-[168px] rounded-2xl border py-1.5 shadow-lg"
                          style={{
                            backgroundColor: 'var(--bg-elevated)',
                            borderColor: 'var(--border-subtle)',
                          }}
                        >
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenMenuRoutineId(null);
                              openEditModal(routine);
                            }}
                            className="w-full px-3.5 py-2 text-left text-xs font-medium flex items-center gap-2.5 cursor-pointer transition-opacity active:opacity-70"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            <Edit3
                              className="w-3.5 h-3.5 shrink-0"
                              style={{ color: 'var(--text-muted)' }}
                            />
                            সম্পাদনা করুন
                          </button>
                          {hasProgress && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenMenuRoutineId(null);
                                void handleResetProgress(routine);
                              }}
                              className="w-full px-3.5 py-2 text-left text-xs font-medium flex items-center gap-2.5 cursor-pointer transition-opacity active:opacity-70"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              <RotateCcw
                                className="w-3.5 h-3.5 shrink-0"
                                style={{ color: 'var(--text-muted)' }}
                              />
                              অগ্রগতি রিসেট
                            </button>
                          )}
                          <div
                            className="my-1 border-t"
                            style={{ borderColor: 'var(--border-subtle)' }}
                          />
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenMenuRoutineId(null);
                              void handleDelete(routine);
                            }}
                            className="w-full px-3.5 py-2 text-left text-xs font-medium flex items-center gap-2.5 cursor-pointer transition-opacity active:opacity-70"
                            style={{ color: 'var(--danger)' }}
                          >
                            <Trash2 className="w-3.5 h-3.5 shrink-0" />
                            মুছে ফেলুন
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Ultra-Slim Editorial Progress Bar */}
                  <div
                    className="h-[2.5px] rounded-full overflow-hidden"
                    style={{
                      backgroundColor:
                        'color-mix(in srgb, var(--text-primary) 8%, transparent)',
                    }}
                  >
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${percentage}%`,
                        backgroundColor: 'var(--accent)',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Template Preview & Adopt Modal */}
      {previewTemplate && (() => {
        const adoptedRoutine = adoptedRoutineByTemplateId.get(previewTemplate.id);
        return (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-[2px]"
          style={{ backgroundColor: 'var(--backdrop-scrim)' }}
          onClick={() => setPreviewTemplate(null)}
        >
          <div
            className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl border p-5 max-h-[85dvh] flex flex-col gap-4"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                {(previewTemplate.seasonTag || adoptedRoutine) && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {previewTemplate.seasonTag && (
                      <span
                        className="inline-block px-2.5 py-0.5 sm:px-2 rounded-full text-xs sm:text-[10px] font-semibold"
                        style={{
                          backgroundColor: 'var(--gold-soft)',
                          color: 'var(--gold)',
                        }}
                      >
                        {previewTemplate.seasonTag}
                      </span>
                    )}
                    {adoptedRoutine && (
                      <span
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 sm:px-2 rounded-full text-xs sm:text-[10px] font-semibold"
                        style={{
                          backgroundColor: 'var(--accent-soft)',
                          color: 'var(--accent)',
                        }}
                      >
                        <Check className="w-3 h-3 sm:w-2.5 sm:h-2.5" />
                        যোগ করা আছে
                      </span>
                    )}
                  </div>
                )}
                <h3 className="text-base font-semibold leading-snug">
                  {previewTemplate.title}
                </h3>
                {previewTemplate.description && (
                  <p
                    className="text-sm sm:text-xs leading-relaxed"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {previewTemplate.description}
                  </p>
                )}
              </div>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setPreviewTemplate(null)}
                className="w-10 h-10 sm:w-auto sm:h-auto sm:p-1.5 rounded-full flex items-center justify-center cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto space-y-2 sm:space-y-1.5 pr-1">
              {getRoutineItems({
                surahIds: [],
                items: templateToRoutineItems(previewTemplate).items,
              }).map((it, idx) => (
                <div
                  key={idx}
                  className="px-3.5 py-2.5 sm:px-3 sm:py-2 rounded-xl text-sm sm:text-xs flex items-center justify-between gap-2"
                  style={{ backgroundColor: 'var(--bg-surface)' }}
                >
                  <span className="font-medium">
                    {toBanglaDigits(idx + 1)}. {formatNormalizedRoutineItemLabel(it)}
                  </span>
                  <span
                    className="text-xs sm:text-[10px] shrink-0"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {it.kind === 'checklist'
                      ? 'আমল'
                      : it.kind === 'dua'
                        ? 'দুআ'
                        : 'সূরা'}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              {adoptedRoutine ? (
                <>
                  <button
                    type="button"
                    onClick={() => void handleAdoptTemplate(previewTemplate, false)}
                    className="px-4 py-2 rounded-full text-xs font-medium border cursor-pointer transition-opacity active:opacity-80"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    আরেকটি কপি যোগ করুন
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewTemplate(null);
                      onOpenRoutineDetails(adoptedRoutine);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium cursor-pointer transition-opacity active:opacity-85"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-text)',
                    }}
                  >
                    আমার রুটিনে খুলুন
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => void handleAdoptTemplate(previewTemplate, true)}
                    className="px-4 py-2 rounded-full text-xs font-medium border cursor-pointer transition-opacity active:opacity-80"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    যোগ করে এডিট করুন
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleAdoptTemplate(previewTemplate, false)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium cursor-pointer transition-opacity active:opacity-85"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-text)',
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    আমার রুটিনে যোগ করুন
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
        );
      })()}

      {/* Non-Destructive Template Update Confirmation Modal */}
      {updateCandidate && templateDiff && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-[2px]"
          style={{ backgroundColor: 'var(--backdrop-scrim)' }}
          onClick={() => setUpdateCandidate(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="template-update-modal-title"
            className="w-full max-w-md rounded-3xl border overflow-hidden shadow-xl flex flex-col max-h-[85dvh] sukoon-glass-sheet"
            style={{
              borderColor: 'var(--glass-border)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div
              className="px-5 pt-4 pb-3.5 border-b flex items-start justify-between gap-3 shrink-0"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-start gap-3 min-w-0">
                <span
                  className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 mt-0.5"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent)',
                  }}
                >
                  <Sparkles className="w-4 h-4" />
                </span>
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className="text-[11px] font-semibold px-2 py-0.5 rounded-full tabular-nums"
                      style={{
                        backgroundColor: 'var(--accent-soft)',
                        color: 'var(--accent)',
                      }}
                    >
                      ভার্সন {toBanglaDigits(updateCandidate.routine.sourceTemplateVersion ?? 1)} →{' '}
                      {toBanglaDigits(updateCandidate.template.version)}
                    </span>
                    <span
                      className="text-[11px] tabular-nums"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {toBanglaDigits(templateDiff.oldCount)}টি →{' '}
                      {toBanglaDigits(templateDiff.newCount)}টি অংশ
                    </span>
                  </div>
                  <h3
                    id="template-update-modal-title"
                    className="text-base font-semibold leading-snug"
                  >
                    “{updateCandidate.routine.title}” আপডেট করবেন?
                  </h3>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setUpdateCandidate(null)}
                aria-label="বন্ধ করুন"
                className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-colors active:scale-95 shrink-0"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-secondary)',
                }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body: Change Preview & Reassurance */}
            <div className="px-5 py-4 space-y-3.5 overflow-y-auto overscroll-contain">
              <p
                className="text-xs leading-relaxed"
                style={{ color: 'var(--text-secondary)' }}
              >
                অ্যাডমিন থেকে এই রুটিনের নতুন সংস্করণ প্রকাশিত হয়েছে। আপনার রুটিনের নাম, সময়সূচি ও আজকের পড়া অংশগুলো সংরক্ষিত থাকবে।
              </p>

              {templateDiff.hasChanges ? (
                <div
                  className="rounded-2xl border p-3 space-y-2.5"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  {templateDiff.added.length > 0 && (
                    <div className="space-y-1.5">
                      <p
                        className="text-[11px] font-semibold"
                        style={{ color: 'var(--accent)' }}
                      >
                        নতুন যুক্ত হয়েছে ({toBanglaDigits(templateDiff.added.length)}টি)
                      </p>
                      <div className="space-y-1">
                        {templateDiff.added.map((entry, idx) => (
                          <div
                            key={`add-${idx}`}
                            className="flex items-center justify-between gap-2 text-xs py-1 px-2 rounded-xl"
                            style={{ backgroundColor: 'var(--accent-soft)' }}
                          >
                            <span className="flex items-center gap-1.5 min-w-0 font-medium">
                              <Plus
                                className="w-3.5 h-3.5 shrink-0"
                                style={{ color: 'var(--accent)' }}
                              />
                              <span className="truncate">{entry.label}</span>
                            </span>
                            <span
                              className="text-[11px] shrink-0 tabular-nums"
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              {entry.detail}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {templateDiff.modified.length > 0 && (
                    <div className="space-y-1.5">
                      <p
                        className="text-[11px] font-semibold"
                        style={{ color: 'var(--gold)' }}
                      >
                        পরিবর্তিত হয়েছে ({toBanglaDigits(templateDiff.modified.length)}টি)
                      </p>
                      <div className="space-y-1">
                        {templateDiff.modified.map((entry, idx) => (
                          <div
                            key={`mod-${idx}`}
                            className="flex items-center justify-between gap-2 text-xs py-1 px-2 rounded-xl"
                            style={{ backgroundColor: 'var(--bg-elevated)' }}
                          >
                            <span className="flex items-center gap-1.5 min-w-0 font-medium">
                              <RefreshCw
                                className="w-3 h-3 shrink-0"
                                style={{ color: 'var(--gold)' }}
                              />
                              <span className="truncate">{entry.label}</span>
                            </span>
                            <span
                              className="text-[11px] shrink-0 tabular-nums"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              {entry.from} → {entry.to}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {templateDiff.removed.length > 0 && (
                    <div className="space-y-1.5">
                      <p
                        className="text-[11px] font-semibold"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        নতুন তালিকায় থাকছে না ({toBanglaDigits(templateDiff.removed.length)}টি)
                      </p>
                      <div className="space-y-1">
                        {templateDiff.removed.map((entry, idx) => (
                          <div
                            key={`rem-${idx}`}
                            className="flex items-center justify-between gap-2 text-xs py-1 px-2 rounded-xl"
                            style={{
                              backgroundColor: entry.isPersonalCustomDua
                                ? 'var(--danger-soft)'
                                : 'var(--bg-elevated)',
                            }}
                          >
                            <span className="flex items-center gap-1.5 min-w-0">
                              <Minus
                                className="w-3.5 h-3.5 shrink-0"
                                style={{
                                  color: entry.isPersonalCustomDua
                                    ? 'var(--danger)'
                                    : 'var(--text-muted)',
                                }}
                              />
                              <span className="truncate">
                                {entry.label}
                                {entry.isPersonalCustomDua ? ' (আমার দুআ)' : ''}
                              </span>
                            </span>
                            <span
                              className="text-[11px] shrink-0 tabular-nums"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              {entry.detail}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {templateDiff.reordered && (
                    <p
                      className="text-xs flex items-center gap-1.5"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      <RefreshCw className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                      <span>সূরা ও দুআর ক্রম নতুন সংস্করণ অনুযায়ী সাজানো হবে।</span>
                    </p>
                  )}
                </div>
              ) : (
                <div
                  className="rounded-2xl border p-3 text-xs"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  তালিকার আইটেমগুলো একই রয়েছে (কেবল টেমপ্লেট বিবরণ বা সময়সূচি হালনাগাদ হয়েছে)।
                </div>
              )}

              {templateDiff.hasPersonalCustomRemoval && (
                <div
                  className="rounded-2xl px-3 py-2.5 text-[11px] leading-relaxed flex items-start gap-2 border"
                  style={{
                    backgroundColor: 'var(--gold-soft)',
                    borderColor: 'color-mix(in srgb, var(--gold) 28%, transparent)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <AlertTriangle
                    className="w-4 h-4 shrink-0 mt-0.5"
                    style={{ color: 'var(--gold)' }}
                  />
                  <span>
                    এই রুটিনে আপনার যোগ করা <strong>আমার দুআ</strong> রয়েছে। আপডেট করলে রুটিনটি মূল টেমপ্লেটে ফিরে যাবে; নিজের সংস্করণ ধরে রাখতে <strong>“নিজেরটা রাখুন”</strong> চাপুন।
                  </span>
                </div>
              )}
            </div>

            {/* Footer Actions */}
            <div
              className="px-5 py-3.5 border-t flex items-center gap-2.5 shrink-0"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <button
                type="button"
                onClick={() =>
                  void handleDismissTemplateUpdate(
                    updateCandidate.routine,
                    updateCandidate.template
                  )
                }
                className="flex-1 py-2.5 px-3 rounded-2xl text-xs font-medium border cursor-pointer transition-opacity active:opacity-80"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                নিজেরটা রাখুন
              </button>
              <button
                type="button"
                onClick={() =>
                  void handleApplyTemplateUpdate(
                    updateCandidate.routine,
                    updateCandidate.template
                  )
                }
                className="flex-1 py-2.5 px-3 rounded-2xl text-xs font-semibold cursor-pointer transition-opacity active:opacity-85"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-text)',
                }}
              >
                নতুন ভার্সনে আপডেট
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Routine Full-Screen Editor Page */}
      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingRoutine ? 'রুটিন সম্পাদনা' : 'নতুন রুটিন তৈরি'}
          className="fixed inset-0 z-50 flex flex-col paper-frame"
        >
          <TopBar
            mode="sticky"
            surface="tinted"
            onBack={closeEditorModal}
            backLabel="ফিরে যান"
            title={editingRoutine ? 'রুটিন সম্পাদনা' : 'নতুন রুটিন তৈরি'}
            subtitle={
              editingRoutine
                ? 'রুটিনের সূরা, দুআ ও সাপ্তাহিক সময়সূচি আপডেট করুন।'
                : 'দৈনিক বা সাপ্তাহিক তিলাওয়াত ও দুআর তালিকা সাজান।'
            }
          />

          <form
            onSubmit={handleSave}
            noValidate
            className="flex flex-col flex-1 min-h-0"
          >
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
              <div className="w-full max-w-2xl mx-auto min-h-full flex flex-col">
                <div className="px-5 pt-5 pb-4 space-y-5">
                    {/* Title */}
                    <div className="space-y-1.5">
                      <label className="block text-sm sm:text-xs font-medium">রুটিনের নাম</label>
                      <input
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="যেমন: জুমুআ রুটিন, দৈনিক মাগরিব..."
                        className="w-full min-h-[46px] sm:min-h-0 px-3.5 py-3 sm:py-2.5 rounded-2xl text-base sm:text-sm outline-none"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          color: 'var(--text-primary)',
                        }}
                      />
                    </div>

                    {/* Days of week */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-sm sm:text-xs font-medium">সাপ্তাহিক দিন</label>
                        <div className="flex gap-3 sm:gap-2.5 text-[13px] sm:text-[11px] font-medium">
                          <button
                            type="button"
                            onClick={() => setAssignedDays([0, 1, 2, 3, 4, 5, 6])}
                            className="cursor-pointer transition-opacity active:opacity-70"
                            style={{ color: 'var(--accent)' }}
                          >
                            প্রতিদিন
                          </button>
                          <button
                            type="button"
                            onClick={() => setAssignedDays([5])}
                            className="cursor-pointer transition-opacity active:opacity-70"
                            style={{ color: 'var(--accent)' }}
                          >
                            শুক্রবার
                          </button>
                          <button
                            type="button"
                            onClick={() => setAssignedDays([])}
                            className="cursor-pointer transition-opacity active:opacity-70"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            ম্যানুয়াল
                          </button>
                        </div>
                      </div>
                      <div
                        className="grid grid-cols-7 gap-1 p-1 rounded-2xl"
                        style={{ backgroundColor: 'var(--bg-surface)' }}
                      >
                        {DAY_SHORT_BN.map((dayLabel, idx) => {
                          const active = assignedDays.includes(idx);
                          return (
                            <button
                              key={dayLabel}
                              type="button"
                              onClick={() => toggleDay(idx)}
                              className="py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer"
                              style={{
                                backgroundColor: active
                                  ? 'var(--accent)'
                                  : 'transparent',
                                color: active ? 'var(--accent-text)' : 'var(--text-secondary)',
                              }}
                            >
                              {dayLabel}
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        কোনো দিন নির্বাচন না করলে এটি ম্যানুয়াল রুটিন হিসেবে থাকবে।
                      </p>
                    </div>

                    {/* Selected Surahs & Duas */}
                    {items.length > 0 && (
                      <div className="space-y-2">
                        <label
                          className="block text-xs font-medium"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          নির্বাচিত অংশ ({toBanglaDigits(items.length)}টি •{' '}
                          {formatRoutineSummaryBn(draftSummary)})
                        </label>
                        <div className="space-y-2">
                          {items.map((item, idx) => {
                            if (item.kind === 'checklist') {
                              return (
                                <div
                                  key={item.uid}
                                  className="rounded-2xl px-3.5 py-2.5 text-xs flex items-center justify-between gap-2"
                                  style={{ backgroundColor: 'var(--bg-surface)' }}
                                >
                                  <span className="font-semibold truncate inline-flex items-center gap-1.5 min-w-0">
                                    <Check
                                      className="w-3.5 h-3.5 shrink-0"
                                      style={{ color: 'var(--accent)' }}
                                    />
                                    <span className="truncate">
                                      {item.titleBangla}
                                    </span>
                                  </span>
                                  <div className="flex items-center gap-0.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => moveItem(idx, -1)}
                                      disabled={idx === 0}
                                      aria-label="উপরে নিন"
                                      className="p-1 rounded-lg disabled:opacity-30 cursor-pointer"
                                      style={{ color: 'var(--text-secondary)' }}
                                    >
                                      <ArrowUp className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => moveItem(idx, 1)}
                                      disabled={idx === items.length - 1}
                                      aria-label="নিচে নিন"
                                      className="p-1 rounded-lg disabled:opacity-30 cursor-pointer"
                                      style={{ color: 'var(--text-secondary)' }}
                                    >
                                      <ArrowDown className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => removeItem(idx)}
                                      aria-label="সরান"
                                      className="p-1 rounded-lg cursor-pointer"
                                      style={{ color: 'var(--danger)' }}
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              );
                            }

                            if (item.kind === 'dua') {
                              const dua = lookupDua(item.duaId);
                              if (!dua) return null;
                              const isCustom = isCustomDuaId(dua.id);
                              const ch = isCustom
                                ? undefined
                                : DUA_CHAPTER_MAP[dua.chapterId];
                              return (
                                <div
                                  key={item.uid}
                                  className="rounded-2xl px-3.5 py-2.5 text-xs space-y-2"
                                  style={{ backgroundColor: 'var(--bg-surface)' }}
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-semibold truncate inline-flex items-center gap-1.5 min-w-0">
                                      <Sparkles
                                        className="w-3.5 h-3.5 shrink-0"
                                        style={{ color: 'var(--accent)' }}
                                      />
                                      <span className="truncate">
                                        {toBanglaDigits(idx + 1)}. {dua.titleBangla}
                                      </span>
                                    </span>
                                    <div className="flex items-center gap-1 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => moveItem(idx, -1)}
                                        disabled={idx === 0}
                                        className="p-1 rounded disabled:opacity-30 cursor-pointer"
                                      >
                                        <ArrowUp className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => moveItem(idx, 1)}
                                        disabled={idx === items.length - 1}
                                        className="p-1 rounded disabled:opacity-30 cursor-pointer"
                                      >
                                        <ArrowDown className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => removeItem(idx)}
                                        className="p-1 rounded cursor-pointer"
                                        style={{ color: 'var(--text-muted)' }}
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>

                                  <div className="flex items-center justify-between flex-wrap gap-2">
                                    <span
                                      className="text-[11px] truncate"
                                      style={{ color: 'var(--text-muted)' }}
                                    >
                                      {isCustom
                                        ? 'আমার দুআ'
                                        : ch?.titleBangla ?? 'দুআ ও জিকির'}
                                    </span>
                                    <div className="flex items-center gap-1.5 text-[11px]">
                                      <span style={{ color: 'var(--text-muted)' }}>পড়ার সংখ্যা:</span>
                                      <input
                                        type="text"
                                        inputMode="numeric"
                                        value={item.countText}
                                        onChange={(e) =>
                                          handleDuaCountChange(idx, e.target.value)
                                        }
                                        onBlur={() => normalizeDuaCountOnBlur(idx)}
                                        aria-label="পড়ার সংখ্যা"
                                        className="w-14 px-2 py-1 rounded-lg text-center outline-none tabular-nums"
                                        style={{ backgroundColor: 'var(--bg-elevated)' }}
                                      />
                                      <span>বার</span>
                                    </div>
                                  </div>
                                </div>
                              );
                            }

                            const s = SURAH_MAP[item.surahId];
                            if (!s) return null;
                            const isFullSurah =
                              item.startAyah === 1 && item.endAyah === s.versesCount;
                            const span = Math.max(1, item.endAyah - item.startAyah + 1);
                            return (
                              <div
                                key={item.uid}
                                className="rounded-2xl px-3.5 py-2.5 text-xs space-y-2"
                                style={{ backgroundColor: 'var(--bg-surface)' }}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-semibold truncate">
                                    {toBanglaDigits(idx + 1)}. {s.nameBangla}{' '}
                                    <span
                                      className="font-normal"
                                      style={{ color: 'var(--text-muted)' }}
                                    >
                                      ({toBanglaDigits(span)} আয়াত)
                                    </span>
                                  </span>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => moveItem(idx, -1)}
                                      disabled={idx === 0}
                                      className="p-1 rounded disabled:opacity-30 cursor-pointer"
                                    >
                                      <ArrowUp className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => moveItem(idx, 1)}
                                      disabled={idx === items.length - 1}
                                      className="p-1 rounded disabled:opacity-30 cursor-pointer"
                                    >
                                      <ArrowDown className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => removeItem(idx)}
                                      className="p-1 rounded cursor-pointer"
                                      style={{ color: 'var(--text-muted)' }}
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>

                                {/* Full Surah vs Specific Ayah Range Controls */}
                                <div className="flex items-center flex-wrap gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setItemFullSurah(idx)}
                                    className="px-2.5 py-1 rounded-xl text-[11px] font-medium cursor-pointer transition-colors"
                                    style={{
                                      backgroundColor: isFullSurah
                                        ? 'var(--accent)'
                                        : 'var(--bg-elevated)',
                                      color: isFullSurah
                                        ? 'var(--accent-text)'
                                        : 'var(--text-secondary)',
                                    }}
                                  >
                                    সম্পূর্ণ সূরা
                                  </button>

                                  <div className="flex items-center gap-1.5 text-[11px]">
                                    <span style={{ color: 'var(--text-muted)' }}>আয়াত:</span>
                                    <input
                                      type="text"
                                      inputMode="numeric"
                                      value={item.startText}
                                      onChange={(e) =>
                                        handleRangeTextChange(idx, 'start', e.target.value)
                                      }
                                      onBlur={() => normalizeItemRangeOnBlur(idx)}
                                      aria-label="শুরুর আয়াত"
                                      className="w-14 px-2 py-1 rounded-lg text-center outline-none tabular-nums"
                                      style={{ backgroundColor: 'var(--bg-elevated)' }}
                                    />
                                    <span>–</span>
                                    <input
                                      type="text"
                                      inputMode="numeric"
                                      value={item.endText}
                                      onChange={(e) =>
                                        handleRangeTextChange(idx, 'end', e.target.value)
                                      }
                                      onBlur={() => normalizeItemRangeOnBlur(idx)}
                                      aria-label="শেষ আয়াত"
                                      className="w-14 px-2 py-1 rounded-lg text-center outline-none tabular-nums"
                                      style={{ backgroundColor: 'var(--bg-elevated)' }}
                                    />
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Surah / Dua Tonal Picker Header */}
                    <div className="space-y-3">
                      <label
                        className="block text-xs font-medium"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        সূরা বা দুআ যুক্ত করুন
                      </label>

                      <UnderlineTabs
                        value={pickerTab}
                        onChange={setPickerTab}
                        ariaLabel="সূরা বা দুআ নির্বাচন"
                        tabs={[
                          { id: 'surah', label: 'সূরা', count: toBanglaDigits(SURAHS.length) },
                          {
                            id: 'dua',
                            label: 'দুআ ও জিকির',
                            count: toBanglaDigits(DUAS.length + customDuaItems.length),
                          },
                        ]}
                      />

                      <SoftSearchInput
                        compact
                        value={pickerQuery}
                        onChange={setPickerQuery}
                        placeholder={
                          pickerTab === 'surah'
                            ? 'সূরা খুঁজুন (যুক্ত করার পর উপরে আয়াত রেঞ্জ সেট করুন)...'
                            : 'দুআ বা অধ্যায় খুঁজুন (সাইয়েদুল ইস্তেগফার, ঘুম, রুকইয়া, দরুদ)...'
                        }
                      />
                    </div>
                  </div>

                  {/* Borderless Tonal Picker List */}
                  <div className="flex-1 px-5 pb-4 space-y-1.5">
                    {pickerTab === 'surah' ? (
                      filteredSurahs.map((s) => {
                        const countInList = items.filter(
                          (it) => it.kind === 'surah' && it.surahId === s.id
                        ).length;
                        return (
                          <div
                            key={s.id}
                            className="w-full rounded-2xl flex items-center justify-between px-3.5 py-2.5 text-left text-xs transition-colors"
                            style={{
                              backgroundColor:
                                countInList > 0 ? 'var(--accent-soft)' : 'var(--bg-surface)',
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => toggleSurahInPicker(s.id)}
                              className="flex-1 flex items-center justify-between gap-2 text-left cursor-pointer"
                            >
                              <span>
                                {toBanglaDigits(s.id)}. {s.nameBangla}{' '}
                                <span style={{ color: 'var(--text-muted)' }}>
                                  ({toBanglaDigits(s.versesCount)})
                                </span>
                              </span>
                              <span
                                className="font-surah-names font-surah-names-tight text-2xl leading-none select-none"
                                aria-hidden="true"
                              >
                                {String(s.id).padStart(3, '0')}
                              </span>
                            </button>

                            {countInList > 0 ? (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => addSurahItem(s.id)}
                                  title="একই সূরার আরেকটি আয়াত অংশ যোগ করুন"
                                  className="inline-flex items-center gap-0.5 text-[11px] font-medium px-2 py-0.5 rounded-full cursor-pointer"
                                  style={{
                                    backgroundColor: 'var(--bg-elevated)',
                                    color: 'var(--accent)',
                                  }}
                                >
                                  <Plus className="w-3 h-3" />
                                  অংশ
                                </button>
                                <button
                                  type="button"
                                  onClick={() => toggleSurahInPicker(s.id)}
                                  title="তালিকা থেকে সরান"
                                  className="inline-flex items-center gap-0.5 text-[11px] font-medium px-1.5 py-0.5 rounded-full cursor-pointer"
                                  style={{
                                    backgroundColor: 'var(--accent)',
                                    color: 'var(--accent-text)',
                                  }}
                                >
                                  <Check className="w-3 h-3" />
                                  {countInList > 1 ? toBanglaDigits(countInList) : ''}
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => addSurahItem(s.id)}
                                aria-label={`${s.nameBangla} যুক্ত করুন`}
                                className="p-1 cursor-pointer shrink-0"
                                style={{ color: 'var(--text-muted)' }}
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        );
                      })
                    ) : groupedDuaCategories.length === 0 &&
                      filteredCustomDuas.length === 0 ? (
                      <div
                        className="px-4 py-8 text-center text-xs"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        কোনো দুআ পাওয়া যায়নি।
                      </div>
                    ) : (
                      <>
                        {/* Clearly Separated Personal "আমার দুআ" Section */}
                        {filteredCustomDuas.length > 0 && (() => {
                          const isSearching = pickerQuery.trim().length > 0;
                          const isCustomExpanded =
                            isSearching || expandedDuaCategoryId === 'custom';
                          const customIdsSet = new Set(
                            filteredCustomDuas.map((d) => d.id)
                          );
                          const selectedInCustom = items.filter(
                            (it) => it.kind === 'dua' && customIdsSet.has(it.duaId)
                          ).length;

                          return (
                            <div
                              className="rounded-2xl overflow-hidden border"
                              style={{
                                backgroundColor: 'var(--bg-surface)',
                                borderColor:
                                  'color-mix(in srgb, var(--accent) 28%, var(--border-subtle))',
                              }}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedDuaCategoryId((prev) =>
                                    prev === 'custom' ? null : 'custom'
                                  )
                                }
                                aria-expanded={isCustomExpanded}
                                className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left cursor-pointer transition-colors"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="text-xs font-semibold leading-snug flex items-center gap-1.5">
                                    <Sparkles
                                      className="w-3.5 h-3.5 shrink-0"
                                      style={{ color: 'var(--accent)' }}
                                    />
                                    <span>আমার দুআ</span>
                                    <span
                                      className="text-xs sm:text-[10px] font-medium px-2 py-0.5 sm:px-1.5 rounded-full"
                                      style={{
                                        backgroundColor: 'var(--accent-soft)',
                                        color: 'var(--accent)',
                                      }}
                                    >
                                      ব্যক্তিগত
                                    </span>
                                  </div>
                                  <div
                                    className="text-[11px] mt-0.5 flex items-center gap-1.5 flex-wrap"
                                    style={{ color: 'var(--text-muted)' }}
                                  >
                                    <span>
                                      {toBanglaDigits(filteredCustomDuas.length)}টি ব্যক্তিগত দুআ
                                    </span>
                                    {selectedInCustom > 0 && (
                                      <span
                                        className="font-semibold"
                                        style={{ color: 'var(--accent)' }}
                                      >
                                        • {toBanglaDigits(selectedInCustom)}টি নির্বাচিত
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <ChevronDown
                                  className={`w-4 h-4 shrink-0 transition-transform duration-200 ${isCustomExpanded ? 'rotate-180' : ''
                                    }`}
                                  style={{ color: 'var(--text-muted)' }}
                                />
                              </button>

                              {isCustomExpanded && (
                                <div className="px-2.5 pb-2.5 space-y-1.5">
                                  {filteredCustomDuas.map((dua) => {
                                    const countInList = items.filter(
                                      (it) => it.kind === 'dua' && it.duaId === dua.id
                                    ).length;
                                    return (
                                      <div
                                        key={dua.id}
                                        className="w-full rounded-xl flex items-center justify-between gap-3 px-3 py-2.5 text-left text-xs transition-colors"
                                        style={{
                                          backgroundColor:
                                            countInList > 0
                                              ? 'var(--accent-soft)'
                                              : 'var(--bg-elevated)',
                                        }}
                                      >
                                        <button
                                          type="button"
                                          onClick={() => toggleDuaInPicker(dua.id)}
                                          className="flex-1 min-w-0 text-left cursor-pointer space-y-0.5"
                                        >
                                          <div className="font-medium leading-snug">
                                            {dua.titleBangla}
                                          </div>
                                          {dua.repeatCount && dua.repeatCount > 1 && (
                                            <div
                                              className="text-[11px]"
                                              style={{ color: 'var(--text-muted)' }}
                                            >
                                              {toBanglaDigits(dua.repeatCount)} বার
                                            </div>
                                          )}
                                        </button>

                                        {countInList > 0 ? (
                                          <button
                                            type="button"
                                            onClick={() => toggleDuaInPicker(dua.id)}
                                            title="তালিকা থেকে সরান"
                                            className="inline-flex items-center gap-0.5 text-[11px] font-medium px-1.5 py-0.5 rounded-full shrink-0 cursor-pointer"
                                            style={{
                                              backgroundColor: 'var(--accent)',
                                              color: 'var(--accent-text)',
                                            }}
                                          >
                                            <Check className="w-3 h-3" />
                                          </button>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => addDuaItem(dua.id)}
                                            aria-label={`${dua.titleBangla} যুক্ত করুন`}
                                            className="w-9 h-9 sm:w-auto sm:h-auto sm:p-1 flex items-center justify-center cursor-pointer shrink-0"
                                            style={{ color: 'var(--text-muted)' }}
                                          >
                                            <Plus className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                                          </button>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })()}

                        {groupedDuaCategories.map(({ chapter, duas }) => {
                          const isSearching = pickerQuery.trim().length > 0;
                          const isExpanded =
                            isSearching || expandedDuaCategoryId === chapter.id;
                          const chapterDuaIds = new Set(duas.map((d) => d.id));
                          const selectedInChapter = items.filter(
                            (it) => it.kind === 'dua' && chapterDuaIds.has(it.duaId)
                          ).length;

                          return (
                            <div
                              key={chapter.id}
                              className="rounded-2xl overflow-hidden"
                              style={{ backgroundColor: 'var(--bg-surface)' }}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedDuaCategoryId((prev) =>
                                    prev === chapter.id ? null : chapter.id
                                  )
                                }
                                aria-expanded={isExpanded}
                                className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left cursor-pointer transition-colors"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="text-xs font-medium leading-snug">
                                    {chapter.titleBangla}
                                  </div>
                                  <div
                                    className="text-[11px] mt-0.5 flex items-center gap-1.5 flex-wrap"
                                    style={{ color: 'var(--text-muted)' }}
                                  >
                                    <span>{toBanglaDigits(duas.length)}টি দুআ</span>
                                    {selectedInChapter > 0 && (
                                      <span
                                        className="font-semibold"
                                        style={{ color: 'var(--accent)' }}
                                      >
                                        • {toBanglaDigits(selectedInChapter)}টি নির্বাচিত
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <ChevronDown
                                  className={`w-4 h-4 shrink-0 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''
                                    }`}
                                  style={{ color: 'var(--text-muted)' }}
                                />
                              </button>

                              {isExpanded && (
                                <div className="px-2.5 pb-2.5 space-y-1.5">
                                  {chapter.id === 10 && !isSearching && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        addBulkDuas(
                                          RUQYAH_QURAN_ITEM_IDS,
                                          'রুকইয়া অংশ',
                                          'সব রুকইয়া আয়াত ইতিমধ্যে তালিকায় রয়েছে'
                                        )
                                      }
                                      className="w-full min-h-[42px] sm:min-h-0 py-2.5 sm:py-2 px-3 rounded-xl text-[13px] sm:text-[11px] font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                                      style={{
                                        backgroundColor: 'var(--accent-soft)',
                                        color: 'var(--accent)',
                                      }}
                                    >
                                      <Plus className="w-3.5 h-3.5" />
                                      সব রুকইয়া আয়াত একসাথে যুক্ত করুন (২০টি)
                                    </button>
                                  )}

                                  {chapter.id === 13 && !isSearching && (
                                    <div className="flex flex-wrap gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          addBulkDuas(
                                            SALAH_COMMON_DUA_IDS,
                                            'নামাজ পরবর্তী সাধারণ আমল',
                                            'সব সাধারণ আমল ইতিমধ্যে তালিকায় রয়েছে'
                                          )
                                        }
                                        className="flex-1 min-w-[140px] min-h-[42px] sm:min-h-0 py-2.5 sm:py-2 px-2.5 rounded-xl text-[13px] sm:text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer"
                                        style={{
                                          backgroundColor: 'var(--accent-soft)',
                                          color: 'var(--accent)',
                                        }}
                                      >
                                        <Plus className="w-3.5 h-3.5 shrink-0" />
                                        ৫ ওয়াক্ত সাধারণ (১০টি)
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          addBulkDuas(
                                            SALAH_FAJR_SPECIAL_IDS,
                                            'ফজরের বিশেষ আমল',
                                            'ফজরের বিশেষ আমলগুলো ইতিমধ্যে তালিকায় রয়েছে'
                                          )
                                        }
                                        className="min-h-[42px] sm:min-h-0 py-2.5 sm:py-2 px-3 sm:px-2.5 rounded-xl text-[13px] sm:text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer"
                                        style={{
                                          backgroundColor: 'var(--bg-elevated)',
                                          color: 'var(--accent)',
                                        }}
                                      >
                                        <Plus className="w-3.5 h-3.5 shrink-0" />
                                        ফজর ({toBanglaDigits(SALAH_FAJR_SPECIAL_IDS.length)}টি)
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          addBulkDuas(
                                            SALAH_MAGHRIB_SPECIAL_IDS,
                                            'মাগরিবের বিশেষ আমল',
                                            'মাগরিবের বিশেষ আমলগুলো ইতিমধ্যে তালিকায় রয়েছে'
                                          )
                                        }
                                        className="min-h-[42px] sm:min-h-0 py-2.5 sm:py-2 px-3 sm:px-2.5 rounded-xl text-[13px] sm:text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer"
                                        style={{
                                          backgroundColor: 'var(--bg-elevated)',
                                          color: 'var(--accent)',
                                        }}
                                      >
                                        <Plus className="w-3.5 h-3.5 shrink-0" />
                                        মাগরিব (২টি)
                                      </button>
                                    </div>
                                  )}

                                  {duas.map((dua) => {
                                    const countInList = items.filter(
                                      (it) => it.kind === 'dua' && it.duaId === dua.id
                                    ).length;
                                    return (
                                      <div
                                        key={dua.id}
                                        className="w-full rounded-xl flex items-center justify-between gap-3 px-3 py-2.5 text-left text-xs transition-colors"
                                        style={{
                                          backgroundColor:
                                            countInList > 0
                                              ? 'var(--accent-soft)'
                                              : 'var(--bg-elevated)',
                                        }}
                                      >
                                        <button
                                          type="button"
                                          onClick={() => toggleDuaInPicker(dua.id)}
                                          className="flex-1 min-w-0 text-left cursor-pointer space-y-0.5"
                                        >
                                          <div className="font-medium leading-snug">
                                            {dua.titleBangla}
                                          </div>
                                          {dua.repeatCount && dua.repeatCount > 1 && (
                                            <div
                                              className="text-[11px]"
                                              style={{ color: 'var(--text-muted)' }}
                                            >
                                              {toBanglaDigits(dua.repeatCount)} বার
                                            </div>
                                          )}
                                        </button>

                                        {countInList > 0 ? (
                                          <button
                                            type="button"
                                            onClick={() => toggleDuaInPicker(dua.id)}
                                            title="তালিকা থেকে সরান"
                                            className="inline-flex items-center gap-0.5 text-[11px] font-medium px-1.5 py-0.5 rounded-full shrink-0 cursor-pointer"
                                            style={{
                                              backgroundColor: 'var(--accent)',
                                              color: 'var(--accent-text)',
                                            }}
                                          >
                                            <Check className="w-3 h-3" />
                                          </button>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => addDuaItem(dua.id)}
                                            aria-label={`${dua.titleBangla} যুক্ত করুন`}
                                            className="w-9 h-9 sm:w-auto sm:h-auto sm:p-1 flex items-center justify-center cursor-pointer shrink-0"
                                            style={{ color: 'var(--text-muted)' }}
                                          >
                                            <Plus className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                                          </button>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </>
                    )}
                  </div>
                </div>
              </div>

              {formError && (
                <div className="w-full max-w-2xl mx-auto px-5 pb-2 shrink-0">
                  <div
                    className="px-3.5 py-2 rounded-xl text-xs font-medium"
                    style={{
                      color: 'var(--danger)',
                      backgroundColor: 'var(--danger-soft)',
                    }}
                  >
                    {formError}
                  </div>
                </div>
              )}

              {/* Sticky Footer */}
              <div
                className="shrink-0 safe-bottom border-t"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-page)',
                }}
              >
                <div className="max-w-2xl mx-auto px-5 py-3 flex gap-2.5">
                  <button
                    type="button"
                    onClick={closeEditorModal}
                    className="flex-1 min-h-[46px] sm:min-h-0 py-3 sm:py-2.5 rounded-2xl text-sm sm:text-xs font-medium transition-opacity active:opacity-80 cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    className="flex-1 min-h-[46px] sm:min-h-0 py-3 sm:py-2.5 rounded-2xl text-sm sm:text-xs font-medium transition-opacity active:opacity-85 cursor-pointer"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-text)',
                    }}
                  >
                    সংরক্ষণ করুন
                  </button>
                </div>
              </div>
            </form>
        </div>
      )}
    </div>
  );
}
