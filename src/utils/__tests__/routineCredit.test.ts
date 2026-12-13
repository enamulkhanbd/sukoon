import { describe, expect, it } from 'vitest';
import {
  selectRoutineCreditTargets,
  type CreditableRoutine,
} from '../routineCredit';

const KAHF = 18;
const MULK = 67;
const YASIN = 36;

const routines: CreditableRoutine[] = [
  {
    id: 'jummah',
    assignedDays: [5],
    surahItems: [{ index: 0, surahId: KAHF, startAyah: 1, endAyah: 110 }],
  },
  {
    id: 'daily-night',
    assignedDays: [0, 1, 2, 3, 4, 5, 6],
    surahItems: [{ index: 0, surahId: MULK, startAyah: 1, endAyah: 30 }],
  },
  {
    id: 'sunday-mulk',
    assignedDays: [0],
    surahItems: [
      { index: 0, surahId: YASIN, startAyah: 1, endAyah: 83 },
      { index: 1, surahId: MULK, startAyah: 1, endAyah: 30 },
    ],
  },
  {
    id: 'manual',
    assignedDays: [],
    surahItems: [{ index: 0, surahId: MULK, startAyah: 1, endAyah: 30 }],
  },
  {
    id: 'partial-yasin',
    assignedDays: [0],
    surahItems: [{ index: 0, surahId: YASIN, startAyah: 1, endAyah: 20 }],
  },
];

describe('selectRoutineCreditTargets', () => {
  it('does not credit the Friday-only routine when Kahf is read on Sunday', () => {
    const targets = selectRoutineCreditTargets({
      routines,
      surahId: KAHF,
      ayahNumber: 5,
      islamicWeekday: 0,
    });
    expect(targets).toEqual([]);
  });

  it('credits Kahf to the Jummah routine on Friday', () => {
    const targets = selectRoutineCreditTargets({
      routines,
      surahId: KAHF,
      ayahNumber: 5,
      islamicWeekday: 5,
    });
    expect(targets).toEqual([{ routineId: 'jummah', itemIndex: 0 }]);
  });

  it('credits Mulk to every routine active today, skipping manual routines', () => {
    const targets = selectRoutineCreditTargets({
      routines,
      surahId: MULK,
      ayahNumber: 3,
      islamicWeekday: 0,
    });
    expect(targets).toEqual([
      { routineId: 'daily-night', itemIndex: 0 },
      { routineId: 'sunday-mulk', itemIndex: 1 },
    ]);
  });

  it('always credits the explicitly opened routine even when inactive today', () => {
    const targets = selectRoutineCreditTargets({
      routines,
      surahId: KAHF,
      ayahNumber: 5,
      islamicWeekday: 0,
      explicitRoutineId: 'jummah',
      explicitItemIndex: 0,
    });
    expect(targets).toEqual([{ routineId: 'jummah', itemIndex: 0 }]);
  });

  it('credits a manual routine only when opened explicitly', () => {
    const targets = selectRoutineCreditTargets({
      routines,
      surahId: MULK,
      ayahNumber: 3,
      islamicWeekday: 0,
      explicitRoutineId: 'manual',
      explicitItemIndex: 0,
    });
    expect(targets.map((t) => t.routineId)).toEqual([
      'daily-night',
      'sunday-mulk',
      'manual',
    ]);
  });

  it('ignores auto-credit when the ayah is outside the item range', () => {
    const targets = selectRoutineCreditTargets({
      routines,
      surahId: YASIN,
      ayahNumber: 50,
      islamicWeekday: 0,
    });
    expect(targets).toEqual([{ routineId: 'sunday-mulk', itemIndex: 0 }]);
  });

  it('picks the item containing the ayah when a routine repeats a surah', () => {
    const targets = selectRoutineCreditTargets({
      routines: [
        {
          id: 'split',
          assignedDays: [1],
          surahItems: [
            { index: 0, surahId: YASIN, startAyah: 1, endAyah: 40 },
            { index: 1, surahId: YASIN, startAyah: 41, endAyah: 83 },
          ],
        },
      ],
      surahId: YASIN,
      ayahNumber: 60,
      islamicWeekday: 1,
    });
    expect(targets).toEqual([{ routineId: 'split', itemIndex: 1 }]);
  });
});
