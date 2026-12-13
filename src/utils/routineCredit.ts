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
 * - The explicitly opened routine is always credited (if it contains the surah).
 * - Every other routine is credited only when it is active today
 *   (`assignedDays` includes today's Islamic weekday) and one of its surah
 *   items contains the ayah.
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

  const targets: RoutineCreditTarget[] = [];
  const seen = new Set<string>();

  for (const routine of routines) {
    if (seen.has(routine.id)) continue;
    const sameSurah = routine.surahItems.filter((it) => it.surahId === surahId);
    if (sameSurah.length === 0) continue;

    if (routine.id === explicitRoutineId) {
      const indexed = sameSurah.find((it) => it.index === explicitItemIndex);
      const chosen = indexed ?? sameSurah[0];
      targets.push({ routineId: routine.id, itemIndex: chosen.index });
      seen.add(routine.id);
      continue;
    }

    if (!routine.assignedDays.includes(islamicWeekday)) continue;
    const containing = sameSurah.find(
      (it) => ayahNumber >= it.startAyah && ayahNumber <= it.endAyah
    );
    if (!containing) continue;
    targets.push({ routineId: routine.id, itemIndex: containing.index });
    seen.add(routine.id);
  }

  return targets;
}
