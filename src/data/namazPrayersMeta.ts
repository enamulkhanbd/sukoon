import type {
  NamazPrayerCategory,
  NamazSpecialPrayerId,
} from './namazGuideIds';

export interface NamazPrayerCategoryMeta {
  id: NamazPrayerCategory;
  chipLabelBn: string;
  titleBn: string;
  subtitleBn: string;
}

export const NAMAZ_PRAYER_CATEGORY_LIST: readonly NamazPrayerCategoryMeta[] = [
  {
    id: 'obligatory',
    chipLabelBn: 'জামাত ও ফরজ-ওয়াজিব',
    titleBn: 'জামাত, ফরজ ও ওয়াজিব নামাজ',
    subtitleBn: 'জানাজা, দুই ঈদ, জুমআ, বিতর ও মুসাফিরের কসর-জমা',
  },
  {
    id: 'sunnah-nafl',
    chipLabelBn: 'সুন্নাত ও নফল',
    titleBn: 'জনপ্রিয় সুন্নাত ও নফল নামাজ',
    subtitleBn: 'তাহাজ্জুদ, ইশরাক, চাশত, আওয়াবীন, তাহিয়্যাতুল ওযু-মসজিদ ও তারাবীহ',
  },
  {
    id: 'special-occasion',
    chipLabelBn: 'প্রয়োজন ও বিশেষ অবস্থা',
    titleBn: 'প্রয়োজন ও বিশেষ অবস্থার নামাজ',
    subtitleBn: 'ইস্তিখারা, তওবা, হাজত, তাসবীহ, সূর্য-চন্দ্রগ্রহণ ও বৃষ্টির নামাজ',
  },
  {
    id: 'practical-fiqh',
    chipLabelBn: 'জরুরি মাসআলা',
    titleBn: 'জরুরি ব্যবহারিক মাসআলা',
    subtitleBn: 'সিজদায়ে সাহু-তিলাওয়াত, মাসবূক, নিষিদ্ধ ওয়াক্ত ও কাজা নামাজের নিয়ম',
  },
];

export interface NamazPrayerSearchMeta {
  id: NamazSpecialPrayerId;
  category: NamazPrayerCategory;
  titleBn: string;
  subtitleBn: string;
  rulingBadgeBn: string;
  rulingTone: 'accent' | 'gold' | 'surface';
  rakatShortBn: string;
  searchKeywords: string;
}

/**
 * Lightweight index (~4 KB) used by Global Search and route metadata
 * so the full Arabic/Bangla content in `namazPrayers.ts` stays lazy-loaded.
 */
export const NAMAZ_PRAYER_META_LIST: readonly NamazPrayerSearchMeta[] = [
  // ==================== ১. জামাত, ফরজ ও ওয়াজিব ====================
  {
    id: 'janaza',
    category: 'obligatory',
    titleBn: 'জানাজার নামাজ',
    subtitleBn: 'প্রাপ্তবয়স্ক, নাবালক ও গায়েবানা জানাজার নিয়ম ও দুআ',
    rulingBadgeBn: 'ফরজে কিফায়া',
    rulingTone: 'accent',
    rakatShortBn: '৪ তাকবীর (রুকু-সিজদা নেই)',
    searchKeywords:
      'জানাজা জানাযা জানাজার নামাজ জানাযার নামাজ মৃত ব্যক্তির নামাজ গায়েবানা জানাজা নাবালক শিশুর জানাজা janaza janazah janajar namaz funeral prayer gayebana dead',
  },
  {
    id: 'eid-ul-fitr',
    category: 'obligatory',
    titleBn: 'ঈদুল ফিতরের নামাজ',
    subtitleBn: 'অতিরিক্ত ৬ তাকবীরের নিয়ম, ফিতরা ও ঈদের সুন্নাতসমূহ',
    rulingBadgeBn: 'ওয়াজিব',
    rulingTone: 'gold',
    rakatShortBn: '২ রাকাত (অতিরিক্ত ৬ তাকবীর)',
    searchKeywords:
      'ঈদ ঈদের নামাজ ঈদুল ফিতর ঈদুল ফিতরের নামাজ রোজার ঈদ সাদাকাতুল ফিতর ফিতরা তাকবীর eid eid ul fitr eidul fitr eider namaz fitra takbir',
  },
  {
    id: 'eid-ul-adha',
    category: 'obligatory',
    titleBn: 'ঈদুল আযহার নামাজ',
    subtitleBn: 'অতিরিক্ত ৬ তাকবীর, তাকবীরে তাশরীক ও কুরবানীর আদব',
    rulingBadgeBn: 'ওয়াজিব',
    rulingTone: 'gold',
    rakatShortBn: '২ রাকাত (অতিরিক্ত ৬ তাকবীর)',
    searchKeywords:
      'ঈদ ঈদের নামাজ ঈদুল আযহা ঈদুল আজহা কুরবানীর ঈদ কোরবানির ঈদ তাকবীরে তাশরীক eid ul adha eidul azha qurbani qurbanir eid takbeer tashreeq tashrik',
  },
  {
    id: 'jumuah',
    category: 'obligatory',
    titleBn: 'জুমআর নামাজ',
    subtitleBn: 'জুমআর রাকাত, খুতবার আদব ও শুক্রবারের সুন্নাত আমল',
    rulingBadgeBn: 'ফরজে আইন',
    rulingTone: 'accent',
    rakatShortBn: '৪ সুন্নাত + ২ ফরজ + ৪+২ সুন্নাত',
    searchKeywords:
      'জুমআ জুম্মা জুমা জুমআর নামাজ শুক্রবার খুতবা সূরা কাহফ jumuah jummah juma friday prayer khutbah',
  },
  {
    id: 'witr',
    category: 'obligatory',
    titleBn: 'বিতর নামাজ',
    subtitleBn: 'এশার পর ৩ রাকাত বিতর, দুআয়ে কুনূত ও কুনূত ভুলে গেলে করণীয়',
    rulingBadgeBn: 'ওয়াজিব',
    rulingTone: 'gold',
    rakatShortBn: '৩ রাকাত (১ সালামে)',
    searchKeywords:
      'বিতর বিতির বিতর নামাজ দুআয়ে কুনূত কুনুত কুনূত witr bitr bitir qunoot qunut dua e qunoot',
  },
  {
    id: 'qasr-jama',
    category: 'obligatory',
    titleBn: 'মুসাফিরের কসর ও জমা নামাজ',
    subtitleBn: 'সফরের দূরত্ব, ৪ রাকাতকে ২ রাকাত পড়া ও মুকীম ইমামের পেছনে নিয়ম',
    rulingBadgeBn: 'ওয়াজিব (সফরে)',
    rulingTone: 'gold',
    rakatShortBn: '৪ রাকাত ফরজ → ২ রাকাত',
    searchKeywords:
      'কসর কছর মুসাফির সফর সফরের নামাজ জমা জমায়ে সূরী যাত্রা qasr kosor musafir traveler safar jama travel prayer',
  },

  // ==================== ২. সুন্নাত ও নফল ====================
  {
    id: 'tahajjud',
    category: 'sunnah-nafl',
    titleBn: 'তাহাজ্জুদ নামাজ',
    subtitleBn: 'রাতের শেষ প্রহরে কিয়ামুল লাইল আদায়ের নিয়ম ও ফযীলত',
    rulingBadgeBn: 'নফল (সর্বোত্তম)',
    rulingTone: 'surface',
    rakatShortBn: '২ থেকে ৮/১২ রাকাত',
    searchKeywords:
      'তাহাজ্জুদ তাহাজ্জুত কিয়ামুল লাইল রাতের নামাজ শেষ রাত tahajjud tahajjut qiyamul lail night prayer',
  },
  {
    id: 'ishraq',
    category: 'sunnah-nafl',
    titleBn: 'ইশরাকের নামাজ',
    subtitleBn: 'সূর্যোদয়ের পর ফজরের জিকির শেষে ২–৪ রাকাত নফল',
    rulingBadgeBn: 'নফল',
    rulingTone: 'surface',
    rakatShortBn: '২ বা ৪ রাকাত',
    searchKeywords:
      'ইশরাক ইশরাকের নামাজ সূর্যোদয় হজ ওমরাহ সওয়াব ishraq eshrak sunrise prayer',
  },
  {
    id: 'duha',
    category: 'sunnah-nafl',
    titleBn: 'চাশত (সালাতুদ দুহা)',
    subtitleBn: 'বেলা বাড়ার পর থেকে দ্বিপ্রহরের আগ পর্যন্ত ৩৬০ সদকার নামাজ',
    rulingBadgeBn: 'সুন্নাত / নফল',
    rulingTone: 'surface',
    rakatShortBn: '২ থেকে ৮/১২ রাকাত',
    searchKeywords:
      'চাশত চাশতের নামাজ দুহা সালাতুদ দুহা সালাতুল আওয়াবীন chasht chashto duha salat ad duha forenoon prayer',
  },
  {
    id: 'awwabin',
    category: 'sunnah-nafl',
    titleBn: 'আওয়াবীন নামাজ',
    subtitleBn: 'মাগরিবের ফরজ ও সুন্নাতের পর ৬ রাকাত নফল নামাজ',
    rulingBadgeBn: 'নফল',
    rulingTone: 'surface',
    rakatShortBn: '৬ রাকাত (২+২+২)',
    searchKeywords:
      'আওয়াবীন আওয়াবিন মাগরিবের পর নফল awwabin awabin awwabeen maghrib nafl',
  },
  {
    id: 'tahiyyatul-wudu',
    category: 'sunnah-nafl',
    titleBn: 'তাহিয়্যাতুল ওযু',
    subtitleBn: 'ওযু করার পরপরই শুকরিয়া হিসেবে ২ রাকাত নফল নামাজ',
    rulingBadgeBn: 'সুন্নাত / নফল',
    rulingTone: 'surface',
    rakatShortBn: '২ রাকাত',
    searchKeywords:
      'তাহিয়্যাতুল ওযু অজু ওজুর নামাজ tahiyyatul wudu oju wudu prayer',
  },
  {
    id: 'tahiyyatul-masjid',
    category: 'sunnah-nafl',
    titleBn: 'তাহিয়্যাতুল মসজিদ',
    subtitleBn: 'মসজিদে প্রবেশ করে বসার আগে ২ রাকাত অভিবাদন নামাজ',
    rulingBadgeBn: 'সুন্নাত',
    rulingTone: 'surface',
    rakatShortBn: '২ রাকাত',
    searchKeywords:
      'তাহিয়্যাতুল মসজিদ দুখুলুল মসজিদ মসজিদে প্রবেশের নামাজ tahiyyatul masjid mosque prayer',
  },
  {
    id: 'taraweeh',
    category: 'sunnah-nafl',
    titleBn: 'তারাবীহ নামাজ',
    subtitleBn: 'রমজানে এশার পর তারাবীহ আদায়ের নিয়ম, রাকাত ও বিরতির তাসবীহ',
    rulingBadgeBn: 'সুন্নাত-এ-মুআক্কাদা',
    rulingTone: 'gold',
    rakatShortBn: '২০ রাকাত (২ রাকাত করে)',
    searchKeywords:
      'তারাবীহ তারাবি তারাবীর নামাজ রমজান কিয়ামে রমজান taraweeh tarabi tarawih ramadan prayer',
  },

  // ==================== ৩. প্রয়োজন ও বিশেষ অবস্থা ====================
  {
    id: 'istikhara',
    category: 'special-occasion',
    titleBn: 'সালাতুল ইস্তিখারা',
    subtitleBn: 'যেকোনো বৈধ সিদ্ধান্তে আল্লাহর কল্যাণ প্রার্থনার ২ রাকাত নামাজ ও দুআ',
    rulingBadgeBn: 'সুন্নাত',
    rulingTone: 'surface',
    rakatShortBn: '২ রাকাত + ইস্তিখারার দুআ',
    searchKeywords:
      'ইস্তিখারা ইস্তেখারা সালাতুল ইস্তিখারা সিদ্ধান্ত নেওয়ার নামাজ istikhara istekhara salat al istikhara decision prayer',
  },
  {
    id: 'tawbah',
    category: 'special-occasion',
    titleBn: 'সালাতুত তওবা',
    subtitleBn: 'গুনাহ হয়ে গেলে ওযু করে ২ রাকাত নামাজ ও আন্তরিক ক্ষমা প্রার্থনা',
    rulingBadgeBn: 'মুস্তাহাব',
    rulingTone: 'surface',
    rakatShortBn: '২ রাকাত + ইস্তিগফার',
    searchKeywords:
      'তওবা তাওবা সালাতুত তওবা গুনাহ মাফের নামাজ tawbah taubah toba repentance prayer',
  },
  {
    id: 'hajat',
    category: 'special-occasion',
    titleBn: 'সালাতুল হাজত',
    subtitleBn: 'বিশেষ প্রয়োজন বা বিপদ থেকে মুক্তির জন্য ২ রাকাত নামাজ ও দুআ',
    rulingBadgeBn: 'নফল / মুস্তাহাব',
    rulingTone: 'surface',
    rakatShortBn: '২ রাকাত + হাজতের দুআ',
    searchKeywords:
      'হাজত হাজতের নামাজ সালাতুল হাজত প্রয়োজনের নামাজ বিপদ hajat hajah salat al hajat need prayer',
  },
  {
    id: 'salatut-tasbih',
    category: 'special-occasion',
    titleBn: 'সালাতুত তাসবীহ',
    subtitleBn: 'প্রতি রাকাতে ৭৫ বার (মোট ৩০০ বার) তাসবীহসহ ৪ রাকাত নফল নামাজ',
    rulingBadgeBn: 'নফল (ফযীলতপূর্ণ)',
    rulingTone: 'surface',
    rakatShortBn: '৪ রাকাত (মোট ৩০০ তাসবীহ)',
    searchKeywords:
      'তাসবীহ তাসবিহ সালাতুত তাসবীহ ৩০০ তাসবীহ tasbih tasbeeh salatut tasbih salatul tasbih',
  },
  {
    id: 'kusuf',
    category: 'special-occasion',
    titleBn: 'সূর্যগ্রহণের নামাজ (সালাতুল কুসূফ)',
    subtitleBn: 'সূর্যগ্রহণের সময় জামাতে ২ রাকাত নামাজ, জিকির ও ইস্তিগফার',
    rulingBadgeBn: 'সুন্নাত-এ-মুআক্কাদা',
    rulingTone: 'gold',
    rakatShortBn: '২ রাকাত (দীর্ঘ কিরাআত)',
    searchKeywords:
      'সূর্যগ্রহণ সূর্য গ্রহণ কুসূফ কুসুফ সালাতুল কুসূফ kusuf kusoof solar eclipse prayer',
  },
  {
    id: 'khusuf',
    category: 'special-occasion',
    titleBn: 'চন্দ্রগ্রহণের নামাজ (সালাতুল খুসূফ)',
    subtitleBn: 'চন্দ্রগ্রহণের সময় ২ রাকাত নফল নামাজ, দুআ ও ইস্তিগফার',
    rulingBadgeBn: 'সুন্নাত / নফল',
    rulingTone: 'surface',
    rakatShortBn: '২ রাকাত (একাকী বা জামাত)',
    searchKeywords:
      'চন্দ্রগ্রহণ চন্দ্র গ্রহণ খুসূফ খুসুফ সালাতুল খুসূফ khusuf khusoof lunar eclipse prayer',
  },
  {
    id: 'istisqa',
    category: 'special-occasion',
    titleBn: 'বৃষ্টির নামাজ (সালাতুল ইস্তিসকা)',
    subtitleBn: 'অনাবৃষ্টি ও খরায় খোলা ময়দানে বৃষ্টির জন্য নামাজ ও দুআ',
    rulingBadgeBn: 'সুন্নাত',
    rulingTone: 'surface',
    rakatShortBn: '২ রাকাত + বিশেষ দুআ',
    searchKeywords:
      'বৃষ্টি বৃষ্টির নামাজ ইস্তিসকা ইস্তেসকা খরা অনাবৃষ্টি istisqa istesqa rain prayer drought',
  },

  // ==================== ৪. জরুরি ব্যবহারিক মাসআলা ====================
  {
    id: 'sajdah-sahw-tilawah',
    category: 'practical-fiqh',
    titleBn: 'সিজদায়ে সাহু ও সিজদায়ে তিলাওয়াত',
    subtitleBn: 'নামাজে ভুল হলে সিজদায়ে সাহুর নিয়ম এবং কুরআনের ১৪টি সিজদায়ে তিলাওয়াত',
    rulingBadgeBn: 'ওয়াজিব (কারণ ঘটলে)',
    rulingTone: 'gold',
    rakatShortBn: '২ সিজদা (সাহু) • ১ সিজদা (তিলাওয়াত)',
    searchKeywords:
      'সিজদায়ে সাহু সেজদায়ে সাহু সাহু সিজদা সিজদায়ে তিলাওয়াত তিলাওয়াতের সিজদা নামাজে ভুল sajdah sahw sahu tilawah tilawat forgetfulness prostration',
  },
  {
    id: 'masbuq',
    category: 'practical-fiqh',
    titleBn: 'মাসবূক (জামাতে দেরিতে যোগ দেওয়া)',
    subtitleBn: 'ইমামের সাথে ১, ২ বা ৩ রাকাত ছুটে গেলে বাকি রাকাত আদায়ের স্পষ্ট নিয়ম',
    rulingBadgeBn: 'জরুরি মাসআলা',
    rulingTone: 'accent',
    rakatShortBn: '১, ২ ও ৩ রাকাত ছুটে গেলে',
    searchKeywords:
      'মাসবূক মাসবুক জামাতে দেরি রাকাত ছুটে গেলে ইমামের পেছনে masbuq masbuk late jamaat missed rakat',
  },
  {
    id: 'forbidden-times',
    category: 'practical-fiqh',
    titleBn: 'নামাজের নিষিদ্ধ ও মাকরূহ ওয়াক্ত',
    subtitleBn: 'যে ৩ সময়ে কোনো নামাজ পড়া যায় না এবং নফল নামাজের মাকরূহ ওয়াক্ত',
    rulingBadgeBn: 'জরুরি মাসআলা',
    rulingTone: 'gold',
    rakatShortBn: '৩ নিষিদ্ধ সময় + মাকরূহ ওয়াক্ত',
    searchKeywords:
      'নিষিদ্ধ ওয়াক্ত মাকরূহ ওয়াক্ত মাকরুহ সময় সূর্যোদয় দ্বিপ্রহর সূর্যাস্ত হারাম সময় forbidden prayer times makruh makrooh time',
  },
  {
    id: 'qaza-rules',
    category: 'practical-fiqh',
    titleBn: 'কাজা নামাজের নিয়ম ও তারতীব',
    subtitleBn: 'কোন কোন নামাজের কাজা ফরজ, সাহেবে তারতীবের বিধান ও কাজায়ে উমরী',
    rulingBadgeBn: 'ফরজ (ছুটলে)',
    rulingTone: 'accent',
    rakatShortBn: '৫ ওয়াক্ত ফরজ + বিতর',
    searchKeywords:
      'কাজা কাযা কাজা নামাজ কাজা নামাজের নিয়ম সাহেবে তারতীব কাজায়ে উমরী qaza qada missed prayer rules tartib umri',
  },
];

export const NAMAZ_PRAYER_META_MAP: Record<
  NamazSpecialPrayerId,
  NamazPrayerSearchMeta
> = NAMAZ_PRAYER_META_LIST.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<NamazSpecialPrayerId, NamazPrayerSearchMeta>
);
