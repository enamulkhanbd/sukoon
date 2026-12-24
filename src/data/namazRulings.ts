import type { NamazRulingCategory, NamazStepId } from './namazGuideIds';

export interface NamazStepRulingMeta {
  badgeBn: string;
  tone: 'accent' | 'gold' | 'surface';
}

export const NAMAZ_STEP_RULING_MAP: Record<NamazStepId, NamazStepRulingMeta> = {
  takbir: { badgeBn: 'ফরজ', tone: 'accent' },
  sana: { badgeBn: 'সুন্নাত', tone: 'surface' },
  qiraat: { badgeBn: 'ফরজ ও ওয়াজিব', tone: 'accent' },
  ruku: { badgeBn: 'রুকু ফরজ • তাসবীহ সুন্নাত', tone: 'accent' },
  qawmah: { badgeBn: 'দাঁড়ানো ওয়াজিব • তাসমী-তাহমীদ সুন্নাত', tone: 'gold' },
  sujood: { badgeBn: 'সিজদা ফরজ • তাসবীহ সুন্নাত', tone: 'accent' },
  jalsa: { badgeBn: 'বসা ওয়াজিব • দুআ সুন্নাত', tone: 'gold' },
  'first-tashahhud': { badgeBn: 'ওয়াজিব', tone: 'gold' },
  qunoot: { badgeBn: 'ওয়াজিব (বিতরে)', tone: 'gold' },
  'final-tashahhud': { badgeBn: 'বৈঠক ফরজ • তাশাহহুদ ওয়াজিব', tone: 'accent' },
  durood: { badgeBn: 'সুন্নাত', tone: 'surface' },
  'before-salam': { badgeBn: 'সুন্নাত', tone: 'surface' },
  salam: { badgeBn: 'ওয়াজিব', tone: 'gold' },
  'after-salam': { badgeBn: 'সুন্নাত ও মুস্তাহাব', tone: 'surface' },
};

export interface NamazRulingItem {
  id: string;
  order: number;
  titleBn: string;
  detailBn: string;
  /** Optional deep link into the matching step of the 14-step wizard. */
  stepId?: NamazStepId;
}

export interface NamazRulingGroup {
  id: string;
  titleBn: string;
  subtitleBn?: string;
  items: NamazRulingItem[];
}

export interface NamazRulingSection {
  id: NamazRulingCategory;
  chipLabelBn: string;
  titleBn: string;
  totalCount: number;
  summaryBn: string;
  rulingNoteTitleBn: string;
  rulingNoteBn: string;
  groups: NamazRulingGroup[];
}

export const NAMAZ_RULING_SECTIONS: NamazRulingSection[] = [
  // ==================== ১. নামাজের ফরজ (১৩টি) ====================
  {
    id: 'farz',
    chipLabelBn: 'ফরজ',
    titleBn: 'নামাজের ফরজসমূহ (মোট ১৩টি)',
    totalCount: 13,
    summaryBn: 'নামাজের বাহিরে ৭টি (আহকাম/শর্ত) এবং নামাজের ভেতরে ৬টি (আরকান)',
    rulingNoteTitleBn: 'ফরজ ছুটলে কী হয়?',
    rulingNoteBn:
      'নামাজের ১৩টি ফরজের কোনো একটিও (ইচ্ছাকৃত বা ভুলবশত) বাদ পড়লে নামাজ বাতিল হয়ে যাবে এবং পুনরায় আদায় করতে হবে—সিজদায়ে সাহু দিয়ে এর ক্ষতিপূরণ হয় না। (উল্লেখ্য, অন্যান্য ফিকহী মতানুযায়ী রুকু-সিজদায় স্থিরতা, সালাম ও ধারাবাহিকতাও রুকন হিসেবে গণ্য, যা হানাফী ফিকহে ওয়াজিব।)',
    groups: [
      {
        id: 'farz-ahkam',
        titleBn: 'ক. নামাজের বাহিরে ৭টি ফরজ (আহকাম / শর্ত)',
        subtitleBn: 'নামাজ শুরু করার আগেই এই ৭টি শর্ত পূর্ণ থাকা আবশ্যক',
        items: [
          {
            id: 'farz-1',
            order: 1,
            titleBn: 'শরীর পাক হওয়া',
            detailBn:
              'ওযু বা গোসল ফরজ হলে তা আদায় করা এবং শরীরের কোথাও কোনো নাপাকি থাকলে পবিত্র করে নেওয়া।',
          },
          {
            id: 'farz-2',
            order: 2,
            titleBn: 'কাপড় পাক হওয়া',
            detailBn: 'নামাজের সময় পরিহিত পোশাক যেকোনো দৃশ্যমান বা অদৃশ্য নাপাকি থেকে পবিত্র থাকা।',
          },
          {
            id: 'farz-3',
            order: 3,
            titleBn: 'নামাজের জায়গা পাক হওয়া',
            detailBn:
              'যেখানে দাঁড়িয়ে, হাঁটু, হাত ও কপাল রেখে নামাজ পড়া হবে সেই জায়গাটি পবিত্র থাকা।',
          },
          {
            id: 'farz-4',
            order: 4,
            titleBn: 'সতর ঢাকা',
            detailBn:
              'পুরুষের জন্য নাভি থেকে হাঁটুর নিচ পর্যন্ত এবং নারীর জন্য মুখমণ্ডল, দুই হাতের কব্জি ও পায়ের পাতা ছাড়া সম্পূর্ণ শরীর ঢেকে রাখা।',
          },
          {
            id: 'farz-5',
            order: 5,
            titleBn: 'কিবলামুখী হওয়া',
            detailBn:
              'কাবা শরীফের দিকে (বাংলাদেশ থেকে পশ্চিম দিকে) মুখ করে নামাজে দাঁড়ানো।',
          },
          {
            id: 'farz-6',
            order: 6,
            titleBn: 'ওয়াক্ত হওয়া',
            detailBn:
              'প্রত্যেক ওয়াক্তের নামাজ তার নির্ধারিত সময় শুরু হওয়ার পরই আদায় করা (সময়ের আগে পড়লে সহীহ হবে না)।',
          },
          {
            id: 'farz-7',
            order: 7,
            titleBn: 'নিয়ত করা',
            detailBn:
              'কোন ওয়াক্তের ফরজ, ওয়াজিব বা সুন্নাত নামাজ পড়া হচ্ছে তা অন্তরে দৃঢ়ভাবে স্থির করা।',
            stepId: 'takbir',
          },
        ],
      },
      {
        id: 'farz-arkan',
        titleBn: 'খ. নামাজের ভেতরে ৬টি ফরজ (আরকান)',
        subtitleBn: 'নামাজ শুরু হওয়ার পর ভেতরে এই ৬টি রুকন আদায় করা ফরজ',
        items: [
          {
            id: 'farz-8',
            order: 8,
            titleBn: 'তাকবীরে তাহরীমা বলা',
            detailBn: '“আল্লাহু আকবার” বলে আনুষ্ঠানিকভাবে নামাজ শুরু করা।',
            stepId: 'takbir',
          },
          {
            id: 'farz-9',
            order: 9,
            titleBn: 'কিয়াম (দাঁড়িয়ে নামাজ পড়া)',
            detailBn:
              'ফরজ ও ওয়াজিব নামাজে সামর্থ্য থাকলে সোজা দাঁড়িয়ে আদায় করা (অক্ষম হলে বসে বা ইশারায় পড়া যায়)।',
            stepId: 'qiraat',
          },
          {
            id: 'farz-10',
            order: 10,
            titleBn: 'কিরাআত পড়া',
            detailBn:
              'ফরজের প্রথম দুই রাকাতে এবং সুন্নাত-বিতর-নফলের প্রতি রাকাতে কুরআন থেকে কমপক্ষে নির্ধারিত পরিমাণ পাঠ করা।',
            stepId: 'qiraat',
          },
          {
            id: 'farz-11',
            order: 11,
            titleBn: 'রুকু করা',
            detailBn: 'প্রতি রাকাতে কিরাআত শেষে পিঠ সোজা করে ঝুঁকে রুকু করা।',
            stepId: 'ruku',
          },
          {
            id: 'farz-12',
            order: 12,
            titleBn: 'দুই সিজদা করা',
            detailBn: 'প্রতি রাকাতে রুকু ও কওমার পর পরপর দুটি পূর্ণ সিজদা আদায় করা।',
            stepId: 'sujood',
          },
          {
            id: 'farz-13',
            order: 13,
            titleBn: 'আখেরী বৈঠক (শেষ বৈঠকে বসা)',
            detailBn:
              'নামাজের শেষ রাকাতের দুই সিজদার পর অন্তত তাশাহহুদ পড়ার পরিমাণ সময় স্থির হয়ে বসা।',
            stepId: 'final-tashahhud',
          },
        ],
      },
    ],
  },

  // ==================== ২. নামাজের ওয়াজিব (১৪টি) ====================
  {
    id: 'wajib',
    chipLabelBn: 'ওয়াজিব',
    titleBn: 'নামাজের ওয়াজিবসমূহ (মোট ১৪টি)',
    totalCount: 14,
    summaryBn: 'নামাজকে ত্রুটিমুক্ত ও পূর্ণাঙ্গ করার ১৪টি আবশ্যকীয় বিধান',
    rulingNoteTitleBn: 'ওয়াজিব ছুটলে কী করবেন?',
    rulingNoteBn:
      'কোনো ওয়াজিব ভুলবশত বাদ পড়লে বা বিলম্ব হলে শেষ বৈঠকে তাশাহহুদ পড়ে ডান দিকে এক সালাম ফিরিয়ে দুটি অতিরিক্ত সিজদা (সিজদায়ে সাহু) করে পুনরায় তাশাহহুদ, দরূদ ও দুআ পড়ে সালাম ফেরালে নামাজ শুদ্ধ হয়ে যাবে। তবে ইচ্ছাকৃত ওয়াজিব ছাড়লে নামাজ দোহরানো ওয়াজিব।',
    groups: [
      {
        id: 'wajib-all',
        titleBn: 'নামাজের ১৪টি ওয়াজিব',
        subtitleBn: 'ধারাবাহিকভাবে কিরাআত থেকে সালাম পর্যন্ত',
        items: [
          {
            id: 'wajib-1',
            order: 1,
            titleBn: 'ফরজ নামাজের প্রথম দুই রাকাতকে কিরাআতের জন্য নির্দিষ্ট করা',
            detailBn:
              '৩ বা ৪ রাকাত ফরজ নামাজের ১ম ও ২য় রাকাতে সূরা ফাতিহার সাথে অন্য সূরা মিলানো।',
            stepId: 'qiraat',
          },
          {
            id: 'wajib-2',
            order: 2,
            titleBn: 'সূরা আল-ফাতিহা পুরা পড়া',
            detailBn:
              'ফরজের প্রথম দুই রাকাতে এবং সুন্নাত, বিতর ও নফলের প্রতি রাকাতে সূরা আল-ফাতিহা সম্পূর্ণ পড়া।',
            stepId: 'qiraat',
          },
          {
            id: 'wajib-3',
            order: 3,
            titleBn: 'সূরা ফাতিহার সাথে অন্য সূরা বা আয়াত মিলানো',
            detailBn:
              'সূরা ফাতিহার পর কমপক্ষে ছোট একটি সূরা, অথবা ছোট ৩টি আয়াত, অথবা ৩ আয়াতের সমপরিমাণ ১টি বড় আয়াত পড়া।',
            stepId: 'qiraat',
          },
          {
            id: 'wajib-4',
            order: 4,
            titleBn: 'সূরা ফাতিহাকে অন্য সূরার আগে পড়া',
            detailBn: 'আগে সূরা আল-ফাতিহা শেষ করে তারপর অন্য সূরা বা আয়াত শুরু করা।',
            stepId: 'qiraat',
          },
          {
            id: 'wajib-5',
            order: 5,
            titleBn: 'ধারাবাহিকতা (তারতীব) বজায় রাখা',
            detailBn:
              'কিয়াম, কিরাআত, রুকু, কওমা, দুই সিজদা ও বৈঠক নির্ধারিত ক্রমানুসারে আদায় করা।',
          },
          {
            id: 'wajib-6',
            order: 6,
            titleBn: 'কওমা করা (রুকু থেকে সোজা হয়ে দাঁড়ানো)',
            detailBn: 'রুকু থেকে উঠে সম্পূর্ণ সোজা হয়ে দাঁড়ানো এবং মুহূর্তকাল স্থির থাকা।',
            stepId: 'qawmah',
          },
          {
            id: 'wajib-7',
            order: 7,
            titleBn: 'জলসা করা (দুই সিজদার মাঝে সোজা হয়ে বসা)',
            detailBn: 'প্রথম সিজদা থেকে উঠে পুরোপুরি সোজা হয়ে বসা এবং ক্ষণিক স্থির থাকা।',
            stepId: 'jalsa',
          },
          {
            id: 'wajib-8',
            order: 8,
            titleBn: 'তা‘দীলে আরকান (ধীরস্থিরভাবে রুকন আদায়)',
            detailBn:
              'রুকু, কওমা, সিজদা ও জলসায় তাড়াহুড়ো না করে অন্তত একবার “সুবহানাল্লাহ” বলার পরিমাণ স্থির থাকা।',
            stepId: 'ruku',
          },
          {
            id: 'wajib-9',
            order: 9,
            titleBn: 'প্রথম বৈঠক (কা‘দায়ে উলা)',
            detailBn: '৩ বা ৪ রাকাত নামাজের ২য় রাকাতের দুই সিজদা শেষে তাশাহহুদ পড়ার জন্য বসা।',
            stepId: 'first-tashahhud',
          },
          {
            id: 'wajib-10',
            order: 10,
            titleBn: 'উভয় বৈঠকে তাশাহহুদ (আত্তাহিয়্যাতু) পড়া',
            detailBn: 'প্রথম বৈঠক এবং শেষ বৈঠক উভয় স্থানে তাশাহহুদ পাঠ করা।',
            stepId: 'first-tashahhud',
          },
          {
            id: 'wajib-11',
            order: 11,
            titleBn: 'জেহরী ও সিররী কিরাআতের নিয়ম মানা',
            detailBn:
              'ফজর, মাগরিব, ইশা, জুমুআ ও ঈদের নামাজে ইমামের সরবে (উচ্চস্বরে) এবং যোহর ও আসরে নীরবে কিরাআত পড়া।',
          },
          {
            id: 'wajib-12',
            order: 12,
            titleBn: 'বিতর নামাজে দুআয়ে কুনূত ও তার তাকবীর পড়া',
            detailBn: 'বিতর নামাজের ৩য় রাকাতে কিরাআতের পর তাকবীর বলে দুআয়ে কুনূত পড়া।',
            stepId: 'qunoot',
          },
          {
            id: 'wajib-13',
            order: 13,
            titleBn: 'দুই ঈদের নামাজে অতিরিক্ত ছয় তাকবীর বলা',
            detailBn: 'ঈদুল ফিতর ও ঈদুল আযহার নামাজে নির্ধারিত স্থানে অতিরিক্ত ৬টি তাকবীর বলা।',
          },
          {
            id: 'wajib-14',
            order: 14,
            titleBn: '“আস-সালামু আলাইকুম” বলে নামাজ শেষ করা',
            detailBn: 'ডান ও বাম দিকে সালাম ফিরিয়ে নামাজ সমাপ্ত করা।',
            stepId: 'salam',
          },
        ],
      },
    ],
  },

  // ==================== ৩. নামাজের সুন্নাত (২১টি) ====================
  {
    id: 'sunnah',
    chipLabelBn: 'সুন্নাত',
    titleBn: 'নামাজের সুন্নাতসমূহ (মোট ২১টি)',
    totalCount: 21,
    summaryBn: 'কিয়াম, রুকু, সিজদা ও বৈঠক অনুযায়ী নবীজি (সা.)-এর নিয়মিত ২১টি সুন্নাহ',
    rulingNoteTitleBn: 'সুন্নাত ছুটলে কী হয়?',
    rulingNoteBn:
      'নামাজের কোনো সুন্নাত অনিচ্ছাকৃত ছুটে গেলে নামাজ বাতিল হয় না এবং সিজদায়ে সাহুও ওয়াজিব হয় না। তবে সুন্নাতসমূহ যত্নসহকারে আদায় করলে নামাজ নবীজি (সা.)-এর তরীকা অনুযায়ী সুন্দর ও অধিক সওয়াবপূর্ণ হয়।',
    groups: [
      {
        id: 'sunnah-qiyam',
        titleBn: '১. কিয়াম (দাঁড়ানো অবস্থায় — ৮টি)',
        items: [
          {
            id: 'sunnah-1',
            order: 1,
            titleBn: 'তাকবীরে তাহরীমার সময় দুই হাত তোলা',
            detailBn: 'পুরুষের দুই হাত কানের লতি বরাবর এবং নারীর কাঁধ বরাবর তোলা।',
            stepId: 'takbir',
          },
          {
            id: 'sunnah-2',
            order: 2,
            titleBn: 'হাতের আঙুল স্বাভাবিকভাবে ফাঁকা ও কিবলামুখী রাখা',
            detailBn:
              'হাত তোলার সময় আঙুলগুলো একেবারে মিলিয়ে বা বেশি ছড়িয়ে না রেখে স্বাভাবিক ও কিবলামুখী রাখা।',
            stepId: 'takbir',
          },
          {
            id: 'sunnah-3',
            order: 3,
            titleBn: 'তাকবীরে তাহরীমার পর হাত বাঁধা',
            detailBn: 'বাম হাতের ওপর ডান হাত রেখে সুন্নাহ পদ্ধতিতে হাত বেঁধে দাঁড়ানো।',
            stepId: 'takbir',
          },
          {
            id: 'sunnah-4',
            order: 4,
            titleBn: '১ম রাকাতে নীরবে সানা পড়া',
            detailBn:
              'প্রথম রাকাতে হাত বাঁধার পর কিরাআতের আগে নীরবে সানা (দুআউল ইসতিফতাহ) পড়া।',
            stepId: 'sana',
          },
          {
            id: 'sunnah-5',
            order: 5,
            titleBn: '১ম রাকাতে নীরবে তাআউয পড়া',
            detailBn: 'সানা পাঠের পর “আ‘ঊযু বিল্লাহি মিনাশ শাইতানির রাজীম” পড়া।',
            stepId: 'qiraat',
          },
          {
            id: 'sunnah-6',
            order: 6,
            titleBn: 'প্রতি রাকাতে সূরা ফাতিহার আগে তাসমিয়াহ পড়া',
            detailBn: 'প্রতি রাকাতে সূরা আল-ফাতিহা শুরুর আগে নীরবে “বিসমিল্লাহ...” পড়া।',
            stepId: 'qiraat',
          },
          {
            id: 'sunnah-7',
            order: 7,
            titleBn: 'সূরা আল-ফাতিহা শেষে “আমীন” বলা',
            detailBn: '“ওয়ালায্-যাল্লীন” বলার পর আমীন বলা।',
            stepId: 'qiraat',
          },
          {
            id: 'sunnah-8',
            order: 8,
            titleBn: 'প্রতি রুকনে যাওয়ার সময় তাকবীরে ইন্তিকাল বলা',
            detailBn:
              'রুকুতে যাওয়া, সিজদায় যাওয়া, সিজদা থেকে ওঠা ও দাঁড়ানোর সময় “আল্লাহু আকবার” বলা।',
          },
        ],
      },
      {
        id: 'sunnah-ruku',
        titleBn: '২. রুকু ও কওমায় (৫টি)',
        items: [
          {
            id: 'sunnah-9',
            order: 9,
            titleBn: 'রুকুতে দুই হাতের আঙুল ছড়িয়ে হাঁটু ধরা',
            detailBn: 'রুকু অবস্থায় দুই হাত দিয়ে দুই হাঁটু মজবুতভাবে আঁকড়ে ধরা।',
            stepId: 'ruku',
          },
          {
            id: 'sunnah-10',
            order: 10,
            titleBn: 'রুকুতে পিঠ ও মাথা এক সমান্তরালে সোজা রাখা',
            detailBn: 'মাথা বেশি উঁচু বা নিচু না করে পিঠের সাথে সোজা সমান্তরালে রাখা।',
            stepId: 'ruku',
          },
          {
            id: 'sunnah-11',
            order: 11,
            titleBn: 'রুকুর তাসবীহ কমপক্ষে ৩ বার পড়া',
            detailBn: 'রুকুতে “সুবহানা রাব্বিয়াল আযীম” কমপক্ষে ৩ বার (বা বেজোড় সংখ্যায়) পড়া।',
            stepId: 'ruku',
          },
          {
            id: 'sunnah-12',
            order: 12,
            titleBn: 'রুকু থেকে ওঠার সময় তাসমী বলা',
            detailBn:
              'ইমাম ও একাকী মুসল্লীর জন্য ওঠার সময় “সামি‘আল্লাহু লিমান হামিদাহ” বলা।',
            stepId: 'qawmah',
          },
          {
            id: 'sunnah-13',
            order: 13,
            titleBn: 'সোজা হয়ে দাঁড়িয়ে তাহমীদ পড়া',
            detailBn:
              'কওমা অবস্থায় “রাব্বানা ওয়া লাকাল হামদ...” (বা এর সহীহ বিকল্প) পড়া।',
            stepId: 'qawmah',
          },
        ],
      },
      {
        id: 'sunnah-sujood',
        titleBn: '৩. সিজদা ও জলসায় (৪টি)',
        items: [
          {
            id: 'sunnah-14',
            order: 14,
            titleBn: 'ধারাবাহিকভাবে সিজদায় যাওয়া ও ওঠা',
            detailBn:
              'সিজদায় যাওয়ার সময় আগে হাঁটু, তারপর হাত, তারপর নাক ও কপাল রাখা; ওঠার সময় বিপরীত ক্রমে ওঠা।',
            stepId: 'sujood',
          },
          {
            id: 'sunnah-15',
            order: 15,
            titleBn: 'সিজদার তাসবীহ কমপক্ষে ৩ বার পড়া',
            detailBn: 'প্রতি সিজদায় “সুবহানা রাব্বিয়াল আ‘লা” কমপক্ষে ৩ বার পড়া।',
            stepId: 'sujood',
          },
          {
            id: 'sunnah-16',
            order: 16,
            titleBn: 'সিজদায় অঙ্গপ্রত্যঙ্গের সুন্নাহ অবস্থান রক্ষা',
            detailBn:
              'পুরুষের ক্ষেত্রে পেট উরু থেকে ও বাহু পাঁজর থেকে ফাঁকা রাখা, কনুই জমিনে না বিছানো এবং দুই পায়ের আঙুল কিবলামুখী রাখা।',
            stepId: 'sujood',
          },
          {
            id: 'sunnah-17',
            order: 17,
            titleBn: 'দুই সিজদার মাঝে জলসার দুআ পড়া',
            detailBn: 'প্রথম সিজদা থেকে উঠে বসে “রাব্বিগফির লী...” বা পূর্ণাঙ্গ দুআ পড়া।',
            stepId: 'jalsa',
          },
        ],
      },
      {
        id: 'sunnah-sitting',
        titleBn: '৪. বৈঠক ও সালামে (৪টি)',
        items: [
          {
            id: 'sunnah-18',
            order: 18,
            titleBn: 'বৈঠকে সুন্নাহ পদ্ধতিতে বসা',
            detailBn:
              'বাম পা বিছিয়ে তার ওপর বসা, ডান পায়ের আঙুল কিবলামুখী খাড়া রাখা এবং দুই হাত দুই উরুর ওপর রাখা।',
            stepId: 'first-tashahhud',
          },
          {
            id: 'sunnah-19',
            order: 19,
            titleBn: 'তাশাহহুদে শাহাদাত আঙুল দিয়ে ইশারা করা',
            detailBn:
              '“আশহাদু আল লা- ইলাহা” বলার সময় ডান হাতের তর্জনী আঙুল তুলে ইশারা করা।',
            stepId: 'first-tashahhud',
          },
          {
            id: 'sunnah-20',
            order: 20,
            titleBn: 'শেষ বৈঠকে দরূদ শরীফ ও সালামের আগের দুআ পড়া',
            detailBn:
              'শেষ বৈঠকে তাশাহহুদ শেষ করে দরূদে ইবরাহীম ও দুআয়ে মাসূরাহসহ সহীহ দুআ পড়া।',
            stepId: 'durood',
          },
          {
            id: 'sunnah-21',
            order: 21,
            titleBn: 'প্রথমে ডানে ও পরে বামে মুখ ফিরিয়ে সালাম দেওয়া',
            detailBn:
              'ডান কাঁধের দিকে মুখ ঘুরিয়ে প্রথম সালাম এবং বাম কাঁধের দিকে মুখ ঘুরিয়ে দ্বিতীয় সালাম দেওয়া।',
            stepId: 'salam',
          },
        ],
      },
    ],
  },
];

export const NAMAZ_RULING_MAP: Record<NamazRulingCategory, NamazRulingSection> =
  Object.fromEntries(NAMAZ_RULING_SECTIONS.map((s) => [s.id, s])) as Record<
    NamazRulingCategory,
    NamazRulingSection
  >;
