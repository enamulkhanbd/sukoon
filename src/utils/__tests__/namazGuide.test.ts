import { describe, expect, it } from 'vitest';
import {
  NAMAZ_GUIDE_STEP_MAP,
  NAMAZ_GUIDE_STEPS,
  NAMAZ_RULING_MAP,
  NAMAZ_RULING_SECTIONS,
  NAMAZ_SPECIAL_PRAYER_IDS,
  isNamazGuideTab,
  isNamazPrayerCategory,
  isNamazRulingCategory,
  isNamazSpecialPrayerId,
  isNamazStepId,
} from '../../data/namazGuide';
import {
  DAILY_FIVE_WAQT_SUMMARY,
  NAMAZ_PRAYER_CATEGORY_LIST,
  NAMAZ_PRAYER_META_LIST,
  NAMAZ_PRAYER_META_MAP,
  NAMAZ_SPECIAL_PRAYER_MAP,
  NAMAZ_SPECIAL_PRAYERS,
} from '../../data/namazPrayers';

describe('namazGuide dataset integrity', () => {
  it('contains all 14 sequential steps with unique IDs, ruling badges, and map parity', () => {
    expect(NAMAZ_GUIDE_STEPS).toHaveLength(14);

    const stepIds = new Set<string>();
    NAMAZ_GUIDE_STEPS.forEach((step, index) => {
      expect(step.order).toBe(index + 1);
      expect(stepIds.has(step.id)).toBe(false);
      stepIds.add(step.id);
      expect(NAMAZ_GUIDE_STEP_MAP[step.id]).toBe(step);
      expect(isNamazStepId(step.id)).toBe(true);
      expect(step.rulingBadgeBn.trim().length).toBeGreaterThan(0);
      expect(['accent', 'gold', 'surface']).toContain(step.rulingTone);
    });

    expect(isNamazStepId('unknown-step')).toBe(false);
    expect(isNamazStepId('')).toBe(false);
    expect(isNamazStepId(null)).toBe(false);
    expect(isNamazGuideTab('steps')).toBe(true);
    expect(isNamazGuideTab('prayers')).toBe(true);
    expect(isNamazGuideTab('rulings')).toBe(true);
    expect(isNamazGuideTab('other')).toBe(false);
    expect(isNamazRulingCategory('farz')).toBe(true);
    expect(isNamazRulingCategory('wajib')).toBe(true);
    expect(isNamazRulingCategory('sunnah')).toBe(true);
    expect(isNamazRulingCategory('nafl')).toBe(false);
    expect(isNamazPrayerCategory('obligatory')).toBe(true);
    expect(isNamazPrayerCategory('sunnah-nafl')).toBe(true);
    expect(isNamazPrayerCategory('special-occasion')).toBe(true);
    expect(isNamazPrayerCategory('practical-fiqh')).toBe(true);
    expect(isNamazPrayerCategory('unknown')).toBe(false);
  });

  it('provides non-empty guidance, unique variant IDs, and authentic content on every step', () => {
    const variantIds = new Set<string>();

    for (const step of NAMAZ_GUIDE_STEPS) {
      expect(step.phaseBn.trim().length).toBeGreaterThan(0);
      expect(step.shortTitleBn.trim().length).toBeGreaterThan(0);
      expect(step.titleBn.trim().length).toBeGreaterThan(0);
      expect(step.subtitleBn.trim().length).toBeGreaterThan(0);
      expect(step.howToBn.trim().length).toBeGreaterThan(0);
      expect(step.variants.length).toBeGreaterThan(0);
      expect(step.variants[0]?.relation).toBe('primary');

      for (const variant of step.variants) {
        expect(variantIds.has(variant.id)).toBe(false);
        variantIds.add(variant.id);
        expect(variant.shortLabelBn.trim().length).toBeGreaterThan(0);
        expect(variant.titleBn.trim().length).toBeGreaterThan(0);
        expect(variant.arabic.trim().length).toBeGreaterThan(0);
        expect(variant.transliteration.trim().length).toBeGreaterThan(0);
        expect(variant.translationBn.trim().length).toBeGreaterThan(0);
        expect(variant.reference.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('includes authentic alternatives for key multi-option Salah stages', () => {
    expect(NAMAZ_GUIDE_STEP_MAP.sana.variants.length).toBeGreaterThanOrEqual(4);
    expect(NAMAZ_GUIDE_STEP_MAP.qiraat.variants.length).toBeGreaterThanOrEqual(2);
    expect(NAMAZ_GUIDE_STEP_MAP.ruku.variants.length).toBeGreaterThanOrEqual(4);
    expect(NAMAZ_GUIDE_STEP_MAP.qawmah.variants.length).toBeGreaterThanOrEqual(4);
    expect(NAMAZ_GUIDE_STEP_MAP.sujood.variants.length).toBeGreaterThanOrEqual(5);
    expect(NAMAZ_GUIDE_STEP_MAP.jalsa.variants.length).toBeGreaterThanOrEqual(2);
    expect(
      NAMAZ_GUIDE_STEP_MAP['first-tashahhud'].variants.length
    ).toBeGreaterThanOrEqual(3);
    expect(NAMAZ_GUIDE_STEP_MAP.qunoot.variants.length).toBeGreaterThanOrEqual(3);
    expect(NAMAZ_GUIDE_STEP_MAP.qunoot.isOptional).toBe(true);
    expect(
      NAMAZ_GUIDE_STEP_MAP['final-tashahhud'].variants.length
    ).toBeGreaterThanOrEqual(3);
    expect(NAMAZ_GUIDE_STEP_MAP.durood.variants.length).toBeGreaterThanOrEqual(3);
    expect(
      NAMAZ_GUIDE_STEP_MAP['before-salam'].variants.length
    ).toBeGreaterThanOrEqual(6);
    expect(NAMAZ_GUIDE_STEP_MAP.salam.variants.length).toBeGreaterThanOrEqual(2);
    expect(NAMAZ_GUIDE_STEP_MAP['after-salam'].isOptional).toBe(true);
    expect(
      NAMAZ_GUIDE_STEP_MAP['after-salam'].variants.length
    ).toBeGreaterThanOrEqual(4);
  });

  it('contains complete Farz (13), Wajib (14), and Sunnah (21) rulings with valid step links', () => {
    expect(NAMAZ_RULING_SECTIONS).toHaveLength(3);

    const farz = NAMAZ_RULING_MAP.farz;
    const wajib = NAMAZ_RULING_MAP.wajib;
    const sunnah = NAMAZ_RULING_MAP.sunnah;

    expect(farz.totalCount).toBe(13);
    expect(farz.groups).toHaveLength(2);
    expect(farz.groups[0]?.items).toHaveLength(7);
    expect(farz.groups[1]?.items).toHaveLength(6);

    expect(wajib.totalCount).toBe(14);
    expect(
      wajib.groups.reduce((sum, g) => sum + g.items.length, 0)
    ).toBe(14);

    expect(sunnah.totalCount).toBe(21);
    expect(sunnah.groups).toHaveLength(4);
    expect(
      sunnah.groups.reduce((sum, g) => sum + g.items.length, 0)
    ).toBe(21);

    const seenIds = new Set<string>();
    for (const section of NAMAZ_RULING_SECTIONS) {
      expect(section.titleBn.trim().length).toBeGreaterThan(0);
      expect(section.summaryBn.trim().length).toBeGreaterThan(0);
      expect(section.rulingNoteTitleBn.trim().length).toBeGreaterThan(0);
      expect(section.rulingNoteBn.trim().length).toBeGreaterThan(0);

      let runningOrder = 0;
      for (const group of section.groups) {
        expect(group.titleBn.trim().length).toBeGreaterThan(0);
        for (const item of group.items) {
          runningOrder += 1;
          expect(item.order).toBe(runningOrder);
          expect(seenIds.has(item.id)).toBe(false);
          seenIds.add(item.id);
          expect(item.titleBn.trim().length).toBeGreaterThan(0);
          expect(item.detailBn.trim().length).toBeGreaterThan(0);
          if (item.stepId) {
            expect(isNamazStepId(item.stepId)).toBe(true);
          }
        }
      }
      expect(runningOrder).toBe(section.totalCount);
    }
  });

  it('contains all 24 special prayers & practical fiqh guides with metadata parity and complete fields', () => {
    expect(NAMAZ_SPECIAL_PRAYER_IDS).toHaveLength(24);
    expect(NAMAZ_SPECIAL_PRAYERS).toHaveLength(24);
    expect(NAMAZ_PRAYER_META_LIST).toHaveLength(24);
    expect(NAMAZ_PRAYER_CATEGORY_LIST).toHaveLength(4);

    const seenPrayerIds = new Set<string>();
    const seenStepIds = new Set<string>();
    const seenDuaIds = new Set<string>();

    NAMAZ_SPECIAL_PRAYERS.forEach((guide, idx) => {
      expect(guide.order).toBe(idx + 1);
      expect(seenPrayerIds.has(guide.id)).toBe(false);
      seenPrayerIds.add(guide.id);
      expect(isNamazSpecialPrayerId(guide.id)).toBe(true);
      expect(NAMAZ_SPECIAL_PRAYER_MAP[guide.id]).toBe(guide);

      const meta = NAMAZ_PRAYER_META_MAP[guide.id];
      expect(meta).toBeDefined();
      expect(meta.category).toBe(guide.category);
      expect(meta.titleBn).toBe(guide.titleBn);
      expect(meta.searchKeywords.trim().length).toBeGreaterThan(0);

      expect(guide.titleBn.trim().length).toBeGreaterThan(0);
      expect(guide.subtitleBn.trim().length).toBeGreaterThan(0);
      expect(guide.rakatBn.trim().length).toBeGreaterThan(0);
      expect(guide.timeBn.trim().length).toBeGreaterThan(0);
      expect(guide.congregationBn.trim().length).toBeGreaterThan(0);
      expect(guide.virtueBn.trim().length).toBeGreaterThan(0);
      expect(guide.virtueReferenceBn.trim().length).toBeGreaterThan(0);
      expect(guide.steps.length).toBeGreaterThanOrEqual(2);
      expect(guide.importantNotesBn.length).toBeGreaterThanOrEqual(1);

      for (const step of guide.steps) {
        expect(seenStepIds.has(step.id)).toBe(false);
        seenStepIds.add(step.id);
        expect(step.titleBn.trim().length).toBeGreaterThan(0);
        expect(step.detailBn.trim().length).toBeGreaterThan(0);
      }

      if (guide.duas) {
        for (const dua of guide.duas) {
          expect(seenDuaIds.has(dua.id)).toBe(false);
          seenDuaIds.add(dua.id);
          expect(dua.titleBn.trim().length).toBeGreaterThan(0);
          expect(dua.arabic.trim().length).toBeGreaterThan(0);
          expect(dua.transliteration.trim().length).toBeGreaterThan(0);
          expect(dua.translationBn.trim().length).toBeGreaterThan(0);
          expect(dua.reference.trim().length).toBeGreaterThan(0);
        }
      }

      if (guide.relatedAction?.type === 'step') {
        expect(isNamazStepId(guide.relatedAction.stepId)).toBe(true);
      }
    });

    expect(isNamazSpecialPrayerId('unknown-prayer')).toBe(false);
    expect(isNamazSpecialPrayerId(null)).toBe(false);

    // Key requested guides exist with rich duas
    expect(NAMAZ_SPECIAL_PRAYER_MAP.janaza.duas?.length).toBeGreaterThanOrEqual(4);
    expect(NAMAZ_SPECIAL_PRAYER_MAP['eid-ul-fitr'].duas?.length).toBeGreaterThanOrEqual(2);
    expect(NAMAZ_SPECIAL_PRAYER_MAP['eid-ul-adha'].duas?.length).toBeGreaterThanOrEqual(1);
    expect(NAMAZ_SPECIAL_PRAYER_MAP.istikhara.duas?.length).toBeGreaterThanOrEqual(1);
    expect(NAMAZ_SPECIAL_PRAYER_MAP['salatut-tasbih'].duas?.length).toBeGreaterThanOrEqual(1);
    expect(NAMAZ_SPECIAL_PRAYER_MAP['qaza-rules'].relatedAction?.type).toBe('qaza');
  });

  it('provides accurate 5-waqt daily rakat summary (17 total farz rakats)', () => {
    expect(DAILY_FIVE_WAQT_SUMMARY).toHaveLength(5);
    const totalFarz = DAILY_FIVE_WAQT_SUMMARY.reduce(
      (sum, row) => sum + row.farzRakat,
      0
    );
    expect(totalFarz).toBe(17);
    for (const row of DAILY_FIVE_WAQT_SUMMARY) {
      expect(row.waqtBn.trim().length).toBeGreaterThan(0);
      expect(row.timeWindowBn.trim().length).toBeGreaterThan(0);
      expect(row.breakdownBn.trim().length).toBeGreaterThan(0);
      expect(row.totalRakat).toBeGreaterThanOrEqual(row.farzRakat);
    }
  });
});
