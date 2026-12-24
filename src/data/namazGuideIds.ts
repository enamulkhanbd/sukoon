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
