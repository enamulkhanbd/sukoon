import { describe, expect, it } from 'vitest';
import {
  NAMAZ_GUIDE_STEP_MAP,
  NAMAZ_GUIDE_STEPS,
  isNamazStepId,
} from '../../data/namazGuide';

describe('namazGuide dataset integrity', () => {
  it('contains all 14 sequential steps with unique IDs and map parity', () => {
    expect(NAMAZ_GUIDE_STEPS).toHaveLength(14);

    const stepIds = new Set<string>();
    NAMAZ_GUIDE_STEPS.forEach((step, index) => {
      expect(step.order).toBe(index + 1);
      expect(stepIds.has(step.id)).toBe(false);
      stepIds.add(step.id);
      expect(NAMAZ_GUIDE_STEP_MAP[step.id]).toBe(step);
      expect(isNamazStepId(step.id)).toBe(true);
    });

    expect(isNamazStepId('unknown-step')).toBe(false);
    expect(isNamazStepId('')).toBe(false);
    expect(isNamazStepId(null)).toBe(false);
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
});
