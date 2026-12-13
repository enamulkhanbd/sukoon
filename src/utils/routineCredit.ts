export interface CreditableRoutine {
  id: string;
  assignedDays: number[];
  surahItems: Array<{
    index: number;
    surahId: number;
    startAyah: number;
    endAyah: number;
  }>;
}

export interface RoutineCreditTarget {
  routineId: string;
  itemIndex: number;
}

/**
 * Decides which routines receive credit for reading `surahId:ayahNumber`.
 * - When the user opened an explicit routine (`explicitRoutineId`), ONLY that
 *   routine is credited — reading a shared surah inside Fajr amal must never
 *   auto-complete Dhuhr/Asr/Maghrib/Isha/Sleep routines.
 * - During free Quran reading (no `explicitRoutineId`), every routine active
 *   today (`assignedDays` includes today's Islamic weekday) that contains the
 *   ayah receives credit.
 */
export function selectRoutineCreditTargets(params: {
  routines: readonly CreditableRoutine[];
  surahId: number;
  ayahNumber: number;
  islamicWeekday: number;
  explicitRoutineId?: string;
  explicitItemIndex?: number;
}): RoutineCreditTarget[] {
  const {
    routines,
    surahId,
    ayahNumber,
    islamicWeekday,
    explicitRoutineId,
    explicitItemIndex,
  } = params;

  if (explicitRoutineId) {
    const routine = routines.find((r) => r.id === explicitRoutineId);
    if (!routine) return [];
    const sameSurah = routine.surahItems.filter((it) => it.surahId === surahId);
    if (sameSurah.length === 0) return [];
    const indexed = sameSurah.find((it) => it.index === explicitItemIndex);
    const chosen = indexed ?? sameSurah[0];
    return [{ routineId: routine.id, itemIndex: chosen.index }];
  }

  const targets: RoutineCreditTarget[] = [];
  const seen = new Set<string>();

  for (const routine of routines) {
    if (seen.has(routine.id)) continue;
    if (!routine.assignedDays.includes(islamicWeekday)) continue;
    const sameSurah = routine.surahItems.filter((it) => it.surahId === surahId);
    if (sameSurah.length === 0) continue;
    const containing = sameSurah.find(
      (it) => ayahNumber >= it.startAyah && ayahNumber <= it.endAyah
    );
    if (!containing) continue;
    targets.push({ routineId: routine.id, itemIndex: containing.index });
    seen.add(routine.id);
  }

  return targets;
}
