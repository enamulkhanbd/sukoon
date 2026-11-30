import type { ActiveRoutineTemplate } from './cmsTypes';
import { WAZIFAH_NIGHT_DUA_IDS, WAZIFAH_RIZQ_DUA_IDS } from './duas';
import { BUILTIN_MUHASABAH_ITEMS } from './muhasabah';

export const BUILTIN_ROUTINE_TEMPLATES: ActiveRoutineTemplate[] = [
  {
    id: 'builtin-daily-muhasabah',
    title: 'দৈনিক মুহাসাবা (২৮ আমল)',
    description:
      'আত্মশুদ্ধি, সালাত, সুন্নাহ ও দৈনন্দিন গুনাহ বর্জনের ২৮ দফা চেকলিস্ট — ১ ট্যাপে টিক দিয়ে প্রতিদিন নিজের আমলনামা পর্যালোচনা করুন।',
    assignedDays: [0, 1, 2, 3, 4, 5, 6],
    items: BUILTIN_MUHASABAH_ITEMS.map((item) => ({
      kind: 'checklist',
      checklistId: item.id,
      titleBangla: item.titleBangla,
      categoryKey: item.categoryKey,
    })),
    featured: true,
    seasonTag: 'দৈনিক আত্মশুদ্ধি',
    order: 1,
    version: 1,
    updatedAt: 1796036400000,
  },
  {
    id: 'builtin-wazifah-rizq',
    title: 'রাতের অযীফা ও রিজিকের আমল',
    description:
      'সালাতুত তাওবাহ, মুরাকাবা-মুহাসাবা, রাতের ৫টি যিকির, ঘুমানোর ৬টি যিকির (১০০ বার করে) এবং রিজিকের বরকতের পরীক্ষিত ৩টি আমল।',
    assignedDays: [0, 1, 2, 3, 4, 5, 6],
    items: [...WAZIFAH_NIGHT_DUA_IDS, ...WAZIFAH_RIZQ_DUA_IDS].map((duaId) => ({
      kind: 'dua',
      duaId,
    })),
    featured: true,
    seasonTag: 'দৈনিক অযীফা',
    order: 2,
    version: 1,
    updatedAt: 1796036400000,
  },
];
