export type MuhasabahCategoryKey =
  | 'salah_ibadah'
  | 'quran_ilm'
  | 'sunnah_daily'
  | 'tazkiyah'
  | 'family_charity';

export type MuhasabahQuickAction =
  | { type: 'surah'; surahId: number; labelBangla: string }
  | { type: 'duaChapter'; chapterId: number; labelBangla: string }
  | { type: 'fasting'; labelBangla: string };

export interface MuhasabahCategoryMeta {
  key: MuhasabahCategoryKey;
  titleBangla: string;
  subtitleBangla: string;
}

export interface MuhasabahItem {
  id: string;
  order: number;
  categoryKey: MuhasabahCategoryKey;
  titleBangla: string;
  action?: MuhasabahQuickAction;
}

export const MUHASABAH_CATEGORIES: MuhasabahCategoryMeta[] = [
  {
    key: 'salah_ibadah',
    titleBangla: 'সালাত ও ইবাদত',
    subtitleBangla: 'জামাত, সুন্নাহ, অযীফা, নফল সালাত, দোয়া ও সিয়াম',
  },
  {
    key: 'quran_ilm',
    titleBangla: 'কুরআন, ইলম ও দাওয়াত',
    subtitleBangla: 'তিলাওয়াত, তাফসির, সূরা মুলক, দ্বীনি কিতাব ও দাওয়াত',
  },
  {
    key: 'sunnah_daily',
    titleBangla: 'দৈনন্দিন সুন্নাহ ও দুআ',
    subtitleBangla: 'ঘুম, খাবার, অজু, মিসওয়াক, ঘরে প্রবেশ ও সুন্নাহ পোশাক',
  },
  {
    key: 'tazkiyah',
    titleBangla: 'আত্মশুদ্ধি ও গুনাহ বর্জন',
    subtitleBangla: 'নজরের হেফাজত, জবান, অন্তর ও মোবাইলের সংযম',
  },
  {
    key: 'family_charity',
    titleBangla: 'পরিবার ও সাদাকাহ',
    subtitleBangla: 'দান-সাদাকাহ ও পরিবারের দ্বীনি তত্ত্বাবধান',
  },
];

export const BUILTIN_MUHASABAH_ITEMS: MuhasabahItem[] = [
  // ১. সালাত ও ইবাদত
  {
    id: 'mh-01-wazifah',
    order: 1,
    categoryKey: 'salah_ibadah',
    titleBangla: 'নিয়মিত অযীফা আদায়',
    action: { type: 'duaChapter', chapterId: 15, labelBangla: 'অধ্যায় ১৫' },
  },
  {
    id: 'mh-07-jamaat',
    order: 2,
    categoryKey: 'salah_ibadah',
    titleBangla: 'পাঁচ ওয়াক্ত সালাত জামাতে আদায়ের চেষ্টা',
    action: { type: 'duaChapter', chapterId: 14, labelBangla: 'সালাত গাইড' },
  },
  {
    id: 'mh-08-salah-sunnah',
    order: 3,
    categoryKey: 'salah_ibadah',
    titleBangla: 'সালাতের সুন্নাহসমূহের প্রতি যত্নবান হওয়া',
    action: { type: 'duaChapter', chapterId: 14, labelBangla: 'অধ্যায় ১৪' },
  },
  {
    id: 'mh-09-after-salah',
    order: 4,
    categoryKey: 'salah_ibadah',
    titleBangla: 'সালাতের পর আয়াতুল কুরসি ও তাসবীহে ফাতিমী পাঠ',
    action: { type: 'duaChapter', chapterId: 13, labelBangla: 'অধ্যায় ১৩' },
  },
  {
    id: 'mh-06-tahajjud',
    order: 5,
    categoryKey: 'salah_ibadah',
    titleBangla: 'তাহাজ্জুদ আদায়',
  },
  {
    id: 'mh-10-ishraq-chasht',
    order: 6,
    categoryKey: 'salah_ibadah',
    titleBangla: 'ইশরাক / চাশতের সালাত আদায়',
  },
  {
    id: 'mh-11-qaza-salah',
    order: 7,
    categoryKey: 'salah_ibadah',
    titleBangla: 'কাজা সালাত থাকলে তা আদায়',
  },
  {
    id: 'mh-15-daily-dua-15m',
    order: 8,
    categoryKey: 'salah_ibadah',
    titleBangla: 'প্রতিদিন অন্তত ১৫ মিনিট দোয়া',
    action: { type: 'duaChapter', chapterId: 12, labelBangla: 'অধ্যায় ১২' },
  },
  {
    id: 'mh-16-nafl-fasting',
    order: 9,
    categoryKey: 'salah_ibadah',
    titleBangla: 'আইয়ামে বীয ও অন্যান্য নফল সিয়াম পালন',
    action: { type: 'fasting', labelBangla: 'সিয়াম' },
  },

  // ২. কুরআন, ইলম ও দাওয়াত
  {
    id: 'mh-02-quran-tafsir',
    order: 10,
    categoryKey: 'quran_ilm',
    titleBangla: 'কুরআন তিলাওয়াত ও তাফসির অধ্যয়ন',
  },
  {
    id: 'mh-04-surah-mulk',
    order: 11,
    categoryKey: 'quran_ilm',
    titleBangla: 'রাতে সূরা মুলক তিলাওয়াত',
    action: { type: 'surah', surahId: 67, labelBangla: 'সূরা মুলক' },
  },
  {
    id: 'mh-03-islamic-book',
    order: 12,
    categoryKey: 'quran_ilm',
    titleBangla: 'দ্বীনি কিতাব অধ্যয়ন',
  },
  {
    id: 'mh-17-dawah-10m',
    order: 13,
    categoryKey: 'quran_ilm',
    titleBangla: 'দৈনিক অন্তত ১০ মিনিট দাওয়াতি কাজ করা',
  },

  // ৩. দৈনন্দিন সুন্নাহ ও দুআ
  {
    id: 'mh-05-sleep-sunnah',
    order: 14,
    categoryKey: 'sunnah_daily',
    titleBangla: 'ঘুমের সুন্নাহ, যিকির ও দোয়া পাঠ',
    action: { type: 'duaChapter', chapterId: 3, labelBangla: 'অধ্যায় ৩' },
  },
  {
    id: 'mh-12-eating-sunnah',
    order: 15,
    categoryKey: 'sunnah_daily',
    titleBangla: 'খাবারের সুন্নাহ ও দোয়া পাঠ',
    action: { type: 'duaChapter', chapterId: 4, labelBangla: 'অধ্যায় ৪' },
  },
  {
    id: 'mh-13-wudu-sunnah',
    order: 16,
    categoryKey: 'sunnah_daily',
    titleBangla: 'অজুর সুন্নাহ ও দোয়া পাঠ',
    action: { type: 'duaChapter', chapterId: 2, labelBangla: 'অধ্যায় ২' },
  },
  {
    id: 'mh-14-miswak',
    order: 17,
    categoryKey: 'sunnah_daily',
    titleBangla: 'নিয়মিত মিসওয়াক করা',
  },
  {
    id: 'mh-24-home-entry-exit',
    order: 18,
    categoryKey: 'sunnah_daily',
    titleBangla: 'ঘর থেকে বের হওয়া ও প্রবেশের সুন্নাহ, সালাম ও দোয়া পালন',
    action: { type: 'duaChapter', chapterId: 7, labelBangla: 'অধ্যায় ৭' },
  },
  {
    id: 'mh-27-sunnah-dress',
    order: 19,
    categoryKey: 'sunnah_daily',
    titleBangla: 'সুন্নাহসম্মত পোশাক ও দাড়ির প্রতি যত্নবান হওয়া',
  },

  // ৪. আত্মশুদ্ধি ও গুনাহ বর্জন
  {
    id: 'mh-18-mobile-restraint',
    order: 20,
    categoryKey: 'tazkiyah',
    titleBangla: 'মোবাইলের অপব্যবহার থেকে বিরত থাকা',
  },
  {
    id: 'mh-20-avoid-haram',
    order: 21,
    categoryKey: 'tazkiyah',
    titleBangla: 'গুনাহমুক্ত থাকা ও হারাম বর্জন করে জীবনযাপনের চেষ্টা করা',
  },
  {
    id: 'mh-21-non-mahram',
    order: 22,
    categoryKey: 'tazkiyah',
    titleBangla: 'গায়রে মাহরামের সঙ্গে অপ্রয়োজনীয় যোগাযোগ পরিহার',
  },
  {
    id: 'mh-22-heart-diseases',
    order: 23,
    categoryKey: 'tazkiyah',
    titleBangla: 'কুচিন্তা, রিয়া, হিংসা, কুধারণা ও কৃপণতা থেকে আত্মরক্ষা',
  },
  {
    id: 'mh-25-gaze-restraint',
    order: 24,
    categoryKey: 'tazkiyah',
    titleBangla: 'নজরের হেফাজত ও গোপন গুনাহ/আত্মসংযম বজায় রাখা',
  },
  {
    id: 'mh-26-tongue-guard',
    order: 25,
    categoryKey: 'tazkiyah',
    titleBangla: 'গালি, মিথ্যা, গীবত ও ঝগড়া পরিহার',
  },

  // ৫. পরিবার ও সাদাকাহ
  {
    id: 'mh-19-charity',
    order: 26,
    categoryKey: 'family_charity',
    titleBangla: 'দান করা',
  },
  {
    id: 'mh-23-family-bond',
    order: 27,
    categoryKey: 'family_charity',
    titleBangla: 'স্ত্রী-সন্তান ও পরিবারের সঙ্গে উত্তম সম্পর্ক রাখা',
  },
  {
    id: 'mh-28-family-deen',
    order: 28,
    categoryKey: 'family_charity',
    titleBangla: 'পরিবারকে দ্বীনদার হিসেবে গড়ে তোলার সর্বাত্মক প্রচেষ্টা',
  },
];
