export const NAMAZ_STEP_IDS = [
  'takbir',
  'sana',
  'qiraat',
  'ruku',
  'qawmah',
  'sujood',
  'jalsa',
  'first-tashahhud',
  'qunoot',
  'final-tashahhud',
  'durood',
  'before-salam',
  'salam',
  'after-salam',
] as const;

export type NamazStepId = (typeof NAMAZ_STEP_IDS)[number];

const NAMAZ_STEP_ID_SET = new Set<string>(NAMAZ_STEP_IDS);

export function isNamazStepId(
  value: string | null | undefined
): value is NamazStepId {
  return Boolean(value && NAMAZ_STEP_ID_SET.has(value));
}

export type NamazGuideTab = 'steps' | 'rulings';

export function isNamazGuideTab(
  value: string | null | undefined
): value is NamazGuideTab {
  return value === 'steps' || value === 'rulings';
}

export const NAMAZ_RULING_CATEGORIES = ['farz', 'wajib', 'sunnah'] as const;

export type NamazRulingCategory = (typeof NAMAZ_RULING_CATEGORIES)[number];

const NAMAZ_RULING_CATEGORY_SET = new Set<string>(NAMAZ_RULING_CATEGORIES);

export function isNamazRulingCategory(
  value: string | null | undefined
): value is NamazRulingCategory {
  return Boolean(value && NAMAZ_RULING_CATEGORY_SET.has(value));
}
