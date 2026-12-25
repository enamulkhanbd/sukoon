import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  Plus,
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
import type { MuhasabahCategoryKey } from '../data/muhasabah';
import { SURAH_MAP, SURAHS } from '../data/surahs';
import {
  db,
  getNextRoutineSortOrder,
  getRoutineItems,
  getRoutineSummaryCounts,
  remapRoutineProgressAfterItemUpdate,
  type Routine,
  type RoutineItem,
  type Settings,
} from '../db/database';
import { useIslamicClock } from '../hooks/useIslamicClock';
import { useDuasCatalog } from '../services/contentCatalog';
import {
  isCustomDuaId,
  searchCustomDuas,
  useCustomDuas,
} from '../services/customDuas';
import {
  DAY_SHORT_BN,
  formatRoutineSummaryBn,
  toBanglaDigits,
} from '../utils/formatters';
import { searchDuas, searchSurahs } from '../utils/searchEngine';
import { SoftSearchInput, TopBar, UnderlineTabs } from './NavigationChrome';
import { useToast } from './ToastProvider';
import { Button, Callout, SegmentedControl } from './ui';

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

export interface RoutineEditorModalProps {
  open: boolean;
  editingRoutine: Routine | null;
  allRoutines: Routine[];
  settings: Settings;
  onClose: () => void;
  onSaved?: (routine: Routine) => void;
}

export function RoutineEditorModal({
  open,
  editingRoutine,
  allRoutines,
  settings,
  onClose,
  onSaved,
}: RoutineEditorModalProps) {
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

  const [title, setTitle] = useState('');
  const [assignedDays, setAssignedDays] = useState<number[]>([]);
  const [items, setItems] = useState<DraftRoutineItem[]>([]);
  const [editorSection, setEditorSection] = useState<'picker' | 'selected'>('picker');
  const [pickerTab, setPickerTab] = useState<'surah' | 'dua'>('surah');
  const [pickerQuery, setPickerQuery] = useState('');
  const [expandedDuaCategoryId, setExpandedDuaCategoryId] = useState<
    number | 'custom' | null
  >(null);
  const [formError, setFormError] = useState<string | null>(null);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const pushedEditorHistoryRef = useRef(false);

  const closeEditorModal = useCallback(() => {
    const curState =
      typeof window !== 'undefined' &&
      window.history.state &&
      typeof window.history.state === 'object'
        ? (window.history.state as Record<string, unknown>)
        : null;
    if (pushedEditorHistoryRef.current) {
      pushedEditorHistoryRef.current = false;
      if (curState?.sukoonRoutineEditor) {
        window.history.back();
      }
    }
    onCloseRef.current();
  }, []);

  // Initialize form whenever modal opens or editingRoutine changes
  useEffect(() => {
    if (!open) return;
    if (editingRoutine) {
      setTitle(editingRoutine.title);
      setAssignedDays([...editingRoutine.assignedDays]);
      const draftItems = getRoutineItems(editingRoutine).map((it) =>
        it.kind === 'checklist'
          ? createDraftChecklistItem(
              it.checklistId,
              it.titleBangla,
              it.categoryKey
            )
          : it.kind === 'dua'
            ? createDraftDuaItem(it.duaId, it.targetCount)
            : createDraftSurahItem(it.surahId, it.startAyah, it.endAyah)
      );
      setItems(draftItems);
      setEditorSection(draftItems.length > 0 ? 'selected' : 'picker');
    } else {
      setTitle('');
      setAssignedDays([]);
      setItems([]);
      setEditorSection('picker');
    }
    setPickerTab('surah');
    setPickerQuery('');
    setExpandedDuaCategoryId(null);
    setFormError(null);
  }, [open, editingRoutine]);

  // Body scroll lock, Escape, and mobile back button dismissal
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    try {
      const prevState =
        window.history.state && typeof window.history.state === 'object'
          ? (window.history.state as Record<string, unknown>)
          : {};
      window.history.pushState(
        { ...prevState, sukoonRoutineEditor: true },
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
        onCloseRef.current();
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
      if (pushedEditorHistoryRef.current) {
        pushedEditorHistoryRef.current = false;
        const curState =
          window.history.state && typeof window.history.state === 'object'
            ? (window.history.state as Record<string, unknown>)
            : null;
        if (curState?.sukoonRoutineEditor) {
          window.history.back();
        }
      }
    };
  }, [open, closeEditorModal]);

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
      items
        .filter((it): it is DraftDuaItem => it.kind === 'dua')
        .map((i) => i.duaId)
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

  const filteredSurahs = useMemo(() => {
    const trimmed = pickerQuery.trim();
    if (!trimmed) return SURAHS;
    return searchSurahs(trimmed).map((r) => r.surah);
  }, [pickerQuery]);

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
          setEditorSection('selected');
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
          setEditorSection('selected');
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
        : getNextRoutineSortOrder(allRoutines),
      createdAt: editingRoutine ? editingRoutine.createdAt : nowTs,
      updatedAt: nowTs,
    };

    await db.routines.put(routine);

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
    onSaved?.(routine);
    toast.success(
      editingRoutine
        ? `“${trimmed}” রুটিন আপডেট ও সংরক্ষিত হয়েছে`
        : `“${trimmed}” নতুন রুটিন সংরক্ষিত হয়েছে`
    );
  };

  if (!open) return null;

  return (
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
          items.length > 0
            ? `${toBanglaDigits(items.length)}টি অংশ • ${formatRoutineSummaryBn(draftSummary)}`
            : 'দৈনিক বা সাপ্তাহিক তিলাওয়াত ও দুআর তালিকা সাজান'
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
                <label className="block text-sm sm:text-xs font-medium">
                  রুটিনের নাম
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="যেমন: জুমুআ রুটিন, দৈনিক মাগরিব..."
                  className="w-full min-h-[46px] sm:min-h-0 px-3.5 py-3 sm:py-2.5 rounded-2xl text-base sm:text-sm outline-none bg-surface text-primary border border-subtle focus:border-accent transition-colors"
                />
              </div>

              {/* Days of week */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-sm sm:text-xs font-medium">
                    সাপ্তাহিক দিন
                  </label>
                  <div className="flex gap-3 sm:gap-2.5 text-[13px] sm:text-[11px] font-medium">
                    <button
                      type="button"
                      onClick={() => setAssignedDays([0, 1, 2, 3, 4, 5, 6])}
                      className="cursor-pointer transition-opacity active:opacity-70 text-accent"
                    >
                      প্রতিদিন
                    </button>
                    <button
                      type="button"
                      onClick={() => setAssignedDays([5])}
                      className="cursor-pointer transition-opacity active:opacity-70 text-accent"
                    >
                      শুক্রবার
                    </button>
                    <button
                      type="button"
                      onClick={() => setAssignedDays([])}
                      className="cursor-pointer transition-opacity active:opacity-70 text-muted"
                    >
                      ম্যানুয়াল
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-7 gap-1 p-1 rounded-2xl bg-surface">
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
                          color: active
                            ? 'var(--accent-text)'
                            : 'var(--text-secondary)',
                        }}
                      >
                        {dayLabel}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-muted">
                  কোনো দিন নির্বাচন না করলে এটি ম্যানুয়াল রুটিন হিসেবে থাকবে।
                </p>
              </div>

              {/* Mode Switcher: Add Items vs Manage Selected Items (eliminates endless mobile scrolling) */}
              <div className="pt-1 sukoon-divider-top">
                <SegmentedControl<'picker' | 'selected'>
                  ariaLabel="রুটিন অংশ সম্পাদনা মোড"
                  value={editorSection}
                  onChange={setEditorSection}
                  options={[
                    {
                      value: 'picker',
                      label: 'সূরা ও দুআ যোগ',
                    },
                    {
                      value: 'selected',
                      label:
                        items.length > 0
                          ? `নির্বাচিত (${toBanglaDigits(items.length)})`
                          : 'নির্বাচিত',
                    },
                  ]}
                />
              </div>
            </div>

            {editorSection === 'selected' ? (
              <div className="flex-1 px-5 pb-5 space-y-2.5">
                {items.length === 0 ? (
                  <div className="py-10 text-center space-y-3">
                    <p className="text-sm text-secondary">
                      এখনো কোনো সূরা বা দুআ যুক্ত করা হয়নি।
                    </p>
                    <Button
                      variant="soft"
                      shape="pill"
                      onClick={() => setEditorSection('picker')}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      সূরা ও দুআ যুক্ত করুন
                    </Button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-2 pb-1">
                      <span className="text-xs text-muted tabular-nums">
                        মোট {toBanglaDigits(items.length)}টি অংশ •{' '}
                        {formatRoutineSummaryBn(draftSummary)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditorSection('picker')}
                        className="inline-flex items-center gap-1 text-xs font-medium text-accent cursor-pointer transition-opacity active:opacity-70"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        আরও যোগ করুন
                      </button>
                    </div>

                    <div className="space-y-2">
                      {items.map((item, idx) => {
                        if (item.kind === 'checklist') {
                          return (
                            <div
                              key={item.uid}
                              className="rounded-2xl px-3.5 py-2.5 text-xs flex items-center justify-between gap-2 bg-surface"
                            >
                              <span className="font-semibold truncate inline-flex items-center gap-1.5 min-w-0">
                                <Check className="w-3.5 h-3.5 shrink-0 text-accent" />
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
                                  className="p-1.5 rounded-lg disabled:opacity-30 cursor-pointer text-secondary"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => moveItem(idx, 1)}
                                  disabled={idx === items.length - 1}
                                  aria-label="নিচে নিন"
                                  className="p-1.5 rounded-lg disabled:opacity-30 cursor-pointer text-secondary"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removeItem(idx)}
                                  aria-label="সরান"
                                  className="p-1.5 rounded-lg cursor-pointer text-danger"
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
                              className="rounded-2xl px-3.5 py-2.5 text-xs space-y-2 bg-surface"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold truncate inline-flex items-center gap-1.5 min-w-0">
                                  <Sparkles className="w-3.5 h-3.5 shrink-0 text-accent" />
                                  <span className="truncate">
                                    {toBanglaDigits(idx + 1)}. {dua.titleBangla}
                                  </span>
                                </span>
                                <div className="flex items-center gap-0.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => moveItem(idx, -1)}
                                    disabled={idx === 0}
                                    aria-label="উপরে নিন"
                                    className="p-1.5 rounded-lg disabled:opacity-30 cursor-pointer text-secondary"
                                  >
                                    <ArrowUp className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => moveItem(idx, 1)}
                                    disabled={idx === items.length - 1}
                                    aria-label="নিচে নিন"
                                    className="p-1.5 rounded-lg disabled:opacity-30 cursor-pointer text-secondary"
                                  >
                                    <ArrowDown className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => removeItem(idx)}
                                    aria-label="সরান"
                                    className="p-1.5 rounded-lg cursor-pointer text-muted"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              <div className="flex items-center justify-between flex-wrap gap-2">
                                <span className="text-[11px] truncate text-muted">
                                  {isCustom
                                    ? 'আমার দুআ'
                                    : ch?.titleBangla ?? 'দুআ ও জিকির'}
                                </span>
                                <div className="flex items-center gap-1.5 text-xs sm:text-[11px]">
                                  <span className="text-muted">পড়ার সংখ্যা:</span>
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    value={item.countText}
                                    onChange={(e) =>
                                      handleDuaCountChange(idx, e.target.value)
                                    }
                                    onBlur={() => normalizeDuaCountOnBlur(idx)}
                                    aria-label="পড়ার সংখ্যা"
                                    className="w-16 sm:w-14 min-h-[40px] sm:min-h-0 px-2 py-1.5 sm:py-1 rounded-lg text-base sm:text-xs text-center outline-none tabular-nums bg-elevated border border-subtle focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/30 transition-colors"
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
                          item.startAyah === 1 &&
                          item.endAyah === s.versesCount;
                        const span = Math.max(
                          1,
                          item.endAyah - item.startAyah + 1
                        );
                        return (
                          <div
                            key={item.uid}
                            className="rounded-2xl px-3.5 py-2.5 text-xs space-y-2 bg-surface"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold truncate">
                                {toBanglaDigits(idx + 1)}. {s.nameBangla}{' '}
                                <span className="font-normal text-muted">
                                  ({toBanglaDigits(span)} আয়াত)
                                </span>
                              </span>
                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => moveItem(idx, -1)}
                                  disabled={idx === 0}
                                  aria-label="উপরে নিন"
                                  className="p-2 sm:p-1.5 rounded-lg disabled:opacity-30 cursor-pointer text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => moveItem(idx, 1)}
                                  disabled={idx === items.length - 1}
                                  aria-label="নিচে নিন"
                                  className="p-2 sm:p-1.5 rounded-lg disabled:opacity-30 cursor-pointer text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removeItem(idx)}
                                  aria-label="সরান"
                                  className="p-2 sm:p-1.5 rounded-lg cursor-pointer text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            <div className="flex items-center flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => setItemFullSurah(idx)}
                                className={`min-h-[36px] sm:min-h-0 px-2.5 py-1.5 sm:py-1 rounded-xl text-xs sm:text-[11px] font-medium cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 ${
                                  isFullSurah
                                    ? 'bg-accent text-accent-text'
                                    : 'bg-elevated text-secondary'
                                }`}
                              >
                                সম্পূর্ণ সূরা
                              </button>

                              <div className="flex items-center gap-1.5 text-xs sm:text-[11px]">
                                <span className="text-muted">আয়াত:</span>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  value={item.startText}
                                  onChange={(e) =>
                                    handleRangeTextChange(
                                      idx,
                                      'start',
                                      e.target.value
                                    )
                                  }
                                  onBlur={() => normalizeItemRangeOnBlur(idx)}
                                  aria-label="শুরুর আয়াত"
                                  className="w-16 sm:w-14 min-h-[40px] sm:min-h-0 px-2 py-1.5 sm:py-1 rounded-lg text-base sm:text-xs text-center outline-none tabular-nums bg-elevated border border-subtle focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/30 transition-colors"
                                />
                                <span>–</span>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  value={item.endText}
                                  onChange={(e) =>
                                    handleRangeTextChange(
                                      idx,
                                      'end',
                                      e.target.value
                                    )
                                  }
                                  onBlur={() => normalizeItemRangeOnBlur(idx)}
                                  aria-label="শেষ আয়াত"
                                  className="w-16 sm:w-14 min-h-[40px] sm:min-h-0 px-2 py-1.5 sm:py-1 rounded-lg text-base sm:text-xs text-center outline-none tabular-nums bg-elevated border border-subtle focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/30 transition-colors"
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            ) : (
              <>
                {/* Surah / Dua Picker Header */}
                <div className="px-5 pb-3 space-y-3">
                  <UnderlineTabs
                    value={pickerTab}
                    onChange={setPickerTab}
                    ariaLabel="সূরা বা দুআ নির্বাচন"
                    tabs={[
                      {
                        id: 'surah',
                        label: 'সূরা',
                        count: toBanglaDigits(SURAHS.length),
                      },
                      {
                        id: 'dua',
                        label: 'দুআ ও জিকির',
                        count: toBanglaDigits(
                          DUAS.length + customDuaItems.length
                        ),
                      },
                    ]}
                  />

                  <SoftSearchInput
                    compact
                    value={pickerQuery}
                    onChange={setPickerQuery}
                    placeholder={
                      pickerTab === 'surah'
                        ? 'সূরা খুঁজুন (আয়াত রেঞ্জ সেট করতে “নির্বাচিত” ট্যাবে যান)...'
                        : 'দুআ বা অধ্যায় খুঁজুন (সাইয়েদুল ইস্তেগফার, ঘুম, রুকইয়া, দরুদ)...'
                    }
                  />
                </div>

                {/* Borderless Tonal Picker List */}
                <div className="flex-1 px-5 pb-5 space-y-1.5">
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
                              countInList > 0
                                ? 'var(--accent-soft)'
                                : 'var(--bg-surface)',
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => toggleSurahInPicker(s.id)}
                            className="flex-1 flex items-center justify-between gap-2 text-left cursor-pointer"
                          >
                            <span>
                              {toBanglaDigits(s.id)}. {s.nameBangla}{' '}
                              <span className="text-muted">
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
                                className="inline-flex items-center gap-0.5 text-[11px] font-medium px-2 py-0.5 rounded-full cursor-pointer bg-elevated text-accent"
                              >
                                <Plus className="w-3 h-3" />
                                অংশ
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleSurahInPicker(s.id)}
                                title="তালিকা থেকে সরান"
                                className="inline-flex items-center gap-0.5 text-[11px] font-medium px-1.5 py-0.5 rounded-full cursor-pointer bg-accent text-accent-text"
                              >
                                <Check className="w-3 h-3" />
                                {countInList > 1
                                  ? toBanglaDigits(countInList)
                                  : ''}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => addSurahItem(s.id)}
                              aria-label={`${s.nameBangla} যুক্ত করুন`}
                              className="p-1 cursor-pointer shrink-0 text-muted"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })
                  ) : groupedDuaCategories.length === 0 &&
                    filteredCustomDuas.length === 0 ? (
                    <div className="px-4 py-8 text-center text-xs text-muted">
                      কোনো দুআ পাওয়া যায়নি।
                    </div>
                  ) : (
                    <>
                      {/* Personal "আমার দুআ" Section */}
                      {filteredCustomDuas.length > 0 &&
                        (() => {
                          const isSearching = pickerQuery.trim().length > 0;
                          const isCustomExpanded =
                            isSearching || expandedDuaCategoryId === 'custom';
                          const customIdsSet = new Set(
                            filteredCustomDuas.map((d) => d.id)
                          );
                          const selectedInCustom = items.filter(
                            (it) =>
                              it.kind === 'dua' && customIdsSet.has(it.duaId)
                          ).length;

                          return (
                            <div
                              className="rounded-2xl overflow-hidden border bg-surface"
                              style={{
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
                                    <Sparkles className="w-3.5 h-3.5 shrink-0 text-accent" />
                                    <span>আমার দুআ</span>
                                    <span className="text-xs sm:text-[10px] font-medium px-2 py-0.5 sm:px-1.5 rounded-full bg-accent-soft text-accent">
                                      ব্যক্তিগত
                                    </span>
                                  </div>
                                  <div className="text-[11px] mt-0.5 flex items-center gap-1.5 flex-wrap text-muted">
                                    <span>
                                      {toBanglaDigits(filteredCustomDuas.length)}
                                      টি ব্যক্তিগত দুআ
                                    </span>
                                    {selectedInCustom > 0 && (
                                      <span className="font-semibold text-accent">
                                        • {toBanglaDigits(selectedInCustom)}টি
                                        নির্বাচিত
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <ChevronDown
                                  className={`w-4 h-4 shrink-0 transition-transform duration-200 text-muted ${
                                    isCustomExpanded ? 'rotate-180' : ''
                                  }`}
                                />
                              </button>

                              {isCustomExpanded && (
                                <div className="px-2.5 pb-2.5 space-y-1.5">
                                  {filteredCustomDuas.map((dua) => {
                                    const countInList = items.filter(
                                      (it) =>
                                        it.kind === 'dua' && it.duaId === dua.id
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
                                          onClick={() =>
                                            toggleDuaInPicker(dua.id)
                                          }
                                          className="flex-1 min-w-0 text-left cursor-pointer space-y-0.5"
                                        >
                                          <div className="font-medium leading-snug">
                                            {dua.titleBangla}
                                          </div>
                                          {dua.repeatCount &&
                                            dua.repeatCount > 1 && (
                                              <div className="text-[11px] text-muted">
                                                {toBanglaDigits(dua.repeatCount)}{' '}
                                                বার
                                              </div>
                                            )}
                                        </button>

                                        {countInList > 0 ? (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              toggleDuaInPicker(dua.id)
                                            }
                                            title="তালিকা থেকে সরান"
                                            className="inline-flex items-center gap-0.5 text-[11px] font-medium px-1.5 py-0.5 rounded-full shrink-0 cursor-pointer bg-accent text-accent-text"
                                          >
                                            <Check className="w-3 h-3" />
                                          </button>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => addDuaItem(dua.id)}
                                            aria-label={`${dua.titleBangla} যুক্ত করুন`}
                                            className="w-9 h-9 sm:w-auto sm:h-auto sm:p-1 flex items-center justify-center cursor-pointer shrink-0 text-muted"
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
                          (it) =>
                            it.kind === 'dua' && chapterDuaIds.has(it.duaId)
                        ).length;

                        return (
                          <div
                            key={chapter.id}
                            className="rounded-2xl overflow-hidden bg-surface"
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
                                <div className="text-[11px] mt-0.5 flex items-center gap-1.5 flex-wrap text-muted">
                                  <span>{toBanglaDigits(duas.length)}টি দুআ</span>
                                  {selectedInChapter > 0 && (
                                    <span className="font-semibold text-accent">
                                      • {toBanglaDigits(selectedInChapter)}টি
                                      নির্বাচিত
                                    </span>
                                  )}
                                </div>
                              </div>

                              <ChevronDown
                                className={`w-4 h-4 shrink-0 transition-transform duration-200 text-muted ${
                                  isExpanded ? 'rotate-180' : ''
                                }`}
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
                                    className="w-full min-h-[42px] sm:min-h-0 py-2.5 sm:py-2 px-3 rounded-xl text-[13px] sm:text-[11px] font-medium flex items-center justify-center gap-1.5 cursor-pointer bg-accent-soft text-accent"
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
                                      className="flex-1 min-w-[140px] min-h-[42px] sm:min-h-0 py-2.5 sm:py-2 px-2.5 rounded-xl text-[13px] sm:text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer bg-accent-soft text-accent"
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
                                      className="min-h-[42px] sm:min-h-0 py-2.5 sm:py-2 px-3 sm:px-2.5 rounded-xl text-[13px] sm:text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer bg-elevated text-accent"
                                    >
                                      <Plus className="w-3.5 h-3.5 shrink-0" />
                                      ফজর (
                                      {toBanglaDigits(
                                        SALAH_FAJR_SPECIAL_IDS.length
                                      )}
                                      টি)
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
                                      className="min-h-[42px] sm:min-h-0 py-2.5 sm:py-2 px-3 sm:px-2.5 rounded-xl text-[13px] sm:text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer bg-elevated text-accent"
                                    >
                                      <Plus className="w-3.5 h-3.5 shrink-0" />
                                      মাগরিব (২টি)
                                    </button>
                                  </div>
                                )}

                                {duas.map((dua) => {
                                  const countInList = items.filter(
                                    (it) =>
                                      it.kind === 'dua' && it.duaId === dua.id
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
                                        onClick={() =>
                                          toggleDuaInPicker(dua.id)
                                        }
                                        className="flex-1 min-w-0 text-left cursor-pointer space-y-0.5"
                                      >
                                        <div className="font-medium leading-snug">
                                          {dua.titleBangla}
                                        </div>
                                        {dua.repeatCount &&
                                          dua.repeatCount > 1 && (
                                            <div className="text-[11px] text-muted">
                                              {toBanglaDigits(dua.repeatCount)}{' '}
                                              বার
                                            </div>
                                          )}
                                      </button>

                                      {countInList > 0 ? (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            toggleDuaInPicker(dua.id)
                                          }
                                          title="তালিকা থেকে সরান"
                                          className="inline-flex items-center gap-0.5 text-[11px] font-medium px-1.5 py-0.5 rounded-full shrink-0 cursor-pointer bg-accent text-accent-text"
                                        >
                                          <Check className="w-3 h-3" />
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => addDuaItem(dua.id)}
                                          aria-label={`${dua.titleBangla} যুক্ত করুন`}
                                          className="w-9 h-9 sm:w-auto sm:h-auto sm:p-1 flex items-center justify-center cursor-pointer shrink-0 text-muted"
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
              </>
            )}
          </div>
        </div>

        {formError && (
          <div className="w-full max-w-2xl mx-auto px-5 pb-2 shrink-0">
            <Callout variant="danger" className="font-medium">
              {formError}
            </Callout>
          </div>
        )}

        {/* Sticky Footer */}
        <div className="shrink-0 safe-bottom border-t border-subtle bg-page">
          <div className="max-w-2xl mx-auto px-5 py-3 flex gap-2.5">
            <Button
              variant="subtle"
              size="lg"
              onClick={closeEditorModal}
              className="flex-1"
            >
              বাতিল
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="lg"
              className="flex-1"
            >
              সংরক্ষণ করুন
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}
