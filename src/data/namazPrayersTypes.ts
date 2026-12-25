import type {
  NamazPrayerCategory,
  NamazSpecialPrayerId,
  NamazStepId,
} from './namazGuideIds';

export interface NamazPrayerStepItem {
  id: string;
  titleBn: string;
  detailBn: string;
  badgeBn?: string;
}

export interface NamazPrayerDuaItem {
  id: string;
  titleBn: string;
  occasionBn?: string;
  arabic: string;
  transliteration: string;
  translationBn: string;
  reference: string;
}

export type NamazPrayerRelatedAction =
  | { type: 'qaza'; labelBn: string; subtitleBn: string }
  | { type: 'step'; stepId: NamazStepId; labelBn: string; subtitleBn: string }
  | {
      type: 'surah';
      surahId: number;
      startAyah?: number;
      labelBn: string;
      subtitleBn: string;
    };

export interface NamazSpecialPrayerGuide {
  id: NamazSpecialPrayerId;
  category: NamazPrayerCategory;
  order: number;
  titleBn: string;
  subtitleBn: string;
  rulingBadgeBn: string;
  rulingTone: 'accent' | 'gold' | 'surface';
  rakatBn: string;
  timeBn: string;
  congregationBn: string;
  virtueBn: string;
  virtueReferenceBn: string;
  steps: NamazPrayerStepItem[];
  duas?: NamazPrayerDuaItem[];
  importantNotesBn: string[];
  fiqhNoteBn?: string;
  relatedAction?: NamazPrayerRelatedAction;
}

export interface DailyWaqtRakatRow {
  id: string;
  waqtBn: string;
  timeWindowBn: string;
  breakdownBn: string;
  totalRakat: number;
  farzRakat: number;
}

export const DAILY_FIVE_WAQT_SUMMARY: readonly DailyWaqtRakatRow[] = [
  {
    id: 'fajr',
    waqtBn: 'ফজর',
    timeWindowBn: 'সুবহে সাদিক থেকে সূর্যোদয়ের আগ পর্যন্ত',
    breakdownBn: '২ সুন্নাত (মুআক্কাদা) + ২ ফরজ',
    totalRakat: 4,
    farzRakat: 2,
  },
  {
    id: 'dhuhr',
    waqtBn: 'যোহর',
    timeWindowBn: 'সূর্য পশ্চিম আকাশে ঢলে পড়া থেকে আসরের আগ পর্যন্ত',
    breakdownBn: '৪ সুন্নাত (মুআক্কাদা) + ৪ ফরজ + ২ সুন্নাত (মুআক্কাদা) + ২ নফল',
    totalRakat: 12,
    farzRakat: 4,
  },
  {
    id: 'asr',
    waqtBn: 'আসর',
    timeWindowBn: 'যোহরের পর থেকে সূর্যাস্তের আগ পর্যন্ত',
    breakdownBn: '৪ সুন্নাত (গায়রে মুআক্কাদা) + ৪ ফরজ',
    totalRakat: 8,
    farzRakat: 4,
  },
  {
    id: 'maghrib',
    waqtBn: 'মাগরিব',
    timeWindowBn: 'সূর্যাস্তের পর থেকে পশ্চিম আকাশের লালিমা/শুভ্রতা থাকা পর্যন্ত',
    breakdownBn: '৩ ফরজ + ২ সুন্নাত (মুআক্কাদা) + ২ নফল',
    totalRakat: 7,
    farzRakat: 3,
  },
  {
    id: 'isha',
    waqtBn: 'এশা',
    timeWindowBn: 'মাগরিবের পর থেকে সুবহে সাদিকের আগ পর্যন্ত',
    breakdownBn:
      '৪ সুন্নাত (গায়রে মুআক্কাদা) + ৪ ফরজ + ২ সুন্নাত (মুআক্কাদা) + ২ নফল + ৩ বিতর (ওয়াজিব) + ২ নফল',
    totalRakat: 17,
    farzRakat: 4,
  },
];
