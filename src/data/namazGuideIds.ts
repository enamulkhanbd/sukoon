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

export type NamazGuideTab = 'steps' | 'prayers' | 'rulings';

export function isNamazGuideTab(
  value: string | null | undefined
): value is NamazGuideTab {
  return value === 'steps' || value === 'prayers' || value === 'rulings';
}

export const NAMAZ_PRAYER_CATEGORIES = [
  'obligatory',
  'sunnah-nafl',
  'special-occasion',
  'practical-fiqh',
] as const;

export type NamazPrayerCategory = (typeof NAMAZ_PRAYER_CATEGORIES)[number];

const NAMAZ_PRAYER_CATEGORY_SET = new Set<string>(NAMAZ_PRAYER_CATEGORIES);

export function isNamazPrayerCategory(
  value: string | null | undefined
): value is NamazPrayerCategory {
  return Boolean(value && NAMAZ_PRAYER_CATEGORY_SET.has(value));
}

export const NAMAZ_SPECIAL_PRAYER_IDS = [
  // জামাত, ফরজ ও ওয়াজিব বিশেষ নামাজ (৬টি)
  'janaza',
  'eid-ul-fitr',
  'eid-ul-adha',
  'jumuah',
  'witr',
  'qasr-jama',
  // জনপ্রিয় সুন্নাত ও নফল নামাজ (৭টি)
  'tahajjud',
  'ishraq',
  'duha',
  'awwabin',
  'tahiyyatul-wudu',
  'tahiyyatul-masjid',
  'taraweeh',
  // প্রয়োজন ও বিশেষ অবস্থার নামাজ (৭টি)
  'istikhara',
  'tawbah',
  'hajat',
  'salatut-tasbih',
  'kusuf',
  'khusuf',
  'istisqa',
  // জরুরি ব্যবহারিক মাসআলা (৪টি)
  'sajdah-sahw-tilawah',
  'masbuq',
  'forbidden-times',
  'qaza-rules',
] as const;

export type NamazSpecialPrayerId = (typeof NAMAZ_SPECIAL_PRAYER_IDS)[number];

const NAMAZ_SPECIAL_PRAYER_ID_SET = new Set<string>(NAMAZ_SPECIAL_PRAYER_IDS);

export function isNamazSpecialPrayerId(
  value: string | null | undefined
): value is NamazSpecialPrayerId {
  return Boolean(value && NAMAZ_SPECIAL_PRAYER_ID_SET.has(value));
}

export const NAMAZ_RULING_CATEGORIES = ['farz', 'wajib', 'sunnah'] as const;

export type NamazRulingCategory = (typeof NAMAZ_RULING_CATEGORIES)[number];

const NAMAZ_RULING_CATEGORY_SET = new Set<string>(NAMAZ_RULING_CATEGORIES);

export function isNamazRulingCategory(
  value: string | null | undefined
): value is NamazRulingCategory {
  return Boolean(value && NAMAZ_RULING_CATEGORY_SET.has(value));
}
