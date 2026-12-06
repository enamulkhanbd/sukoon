import { describe, expect, it } from 'vitest';
import {
  ASMA_MAP,
  ASMA_UL_HUSNA,
  getDailyAsmaName,
  searchAsmaNames,
} from '../../data/asmaUlHusna';
import { SURAH_MAP } from '../../data/surahs';
import { searchAppActions } from '../searchEngine';
import { computeTopBreakdowns } from '../stats';

describe('ASMA_UL_HUSNA dataset & helpers', () => {
  it('contains all 99 unique, ordered names with complete Bangla & Arabic fields', () => {
    expect(ASMA_UL_HUSNA).toHaveLength(99);

    const seenIds = new Set<string>();
    for (let i = 0; i < ASMA_UL_HUSNA.length; i++) {
      const item = ASMA_UL_HUSNA[i];
      expect(item.order).toBe(i + 1);
      expect(item.id).toBe(`asma-${i + 1}`);
      expect(seenIds.has(item.id)).toBe(false);
      seenIds.add(item.id);
      expect(ASMA_MAP[item.id]).toBe(item);

      expect(item.arabic.trim().length).toBeGreaterThan(0);
      expect(item.yaArabic.trim().length).toBeGreaterThan(0);
      expect(item.transliterationBn.trim().length).toBeGreaterThan(0);
      expect(item.yaTransliterationBn.trim().length).toBeGreaterThan(0);
      expect(item.meaningBn.trim().length).toBeGreaterThan(0);
      expect(item.explanationBn.trim().length).toBeGreaterThan(0);
      expect(item.benefitBn.trim().length).toBeGreaterThan(0);

      if (item.quranRef) {
        const surah = SURAH_MAP[item.quranRef.surahId];
        expect(surah).toBeDefined();
        expect(item.quranRef.ayah).toBeGreaterThanOrEqual(1);
        expect(item.quranRef.ayah).toBeLessThanOrEqual(surah.versesCount);
        expect(item.quranRef.labelBn.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('returns deterministic daily name for a given Islamic day key', () => {
    const a = getDailyAsmaName('2026-12-06');
    const b = getDailyAsmaName('2026-12-06');
    const c = getDailyAsmaName('2026-12-07');
    expect(a.id).toBe(b.id);
    expect(a.order).toBeGreaterThanOrEqual(1);
    expect(a.order).toBeLessThanOrEqual(99);
    expect(c.id).not.toBe(a.id);
  });

  it('searches by Bangla/ASCII number, Bangla text, and Arabic text', () => {
    const byNum = searchAsmaNames('৫৫');
    expect(byNum.some((x) => x.order === 55)).toBe(true);

    const byAsciiNum = searchAsmaNames('1');
    expect(byAsciiNum[0]?.order).toBe(1);

    const byBangla = searchAsmaNames('রাহমান');
    expect(byBangla.some((x) => x.id === 'asma-1')).toBe(true);

    const byMeaning = searchAsmaNames('রিজিকদাতা');
    expect(byMeaning.some((x) => x.id === 'asma-17')).toBe(true);

    const byArabic = searchAsmaNames('الرحمن');
    expect(byArabic.some((x) => x.id === 'asma-1')).toBe(true);
  });

  it('exposes Asma-ul-Husna and Qaza as Global Search App Quick Actions', () => {
    const asmaActions = searchAppActions('আল্লাহর ৯৯ নাম');
    expect(asmaActions.some((a) => a.id === 'asma')).toBe(true);

    const asmaEn = searchAppActions('99 names');
    expect(asmaEn.some((a) => a.id === 'asma')).toBe(true);

    const qazaActions = searchAppActions('কাজা নামাজ');
    expect(qazaActions.some((a) => a.id === 'qaza')).toBe(true);
  });

  it('resolves Asma-ul-Husna dhikir IDs to readable Bangla names in Amal Statistics', () => {
    const { topDuas } = computeTopBreakdowns(
      [
        {
          date: '2026-12-06',
          ayahsCount: 0,
          dhikirCount: 33,
          dhikirByDua: { 'asma-1': 33 },
          duasCompleted: [],
          routinesCompleted: [],
          readingSeconds: 0,
        },
      ],
      new Map()
    );
    expect(topDuas).toHaveLength(1);
    expect(topDuas[0].duaId).toBe('asma-1');
    expect(topDuas[0].titleBangla).toContain('ইয়া রাহমান');
    expect(topDuas[0].titleBangla).not.toBe('দুআ ও জিকির');
  });
});
