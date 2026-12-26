import type { AppTab } from './components/BottomNav';
import { ASMA_MAP } from './data/asmaUlHusna';
import {
  isNamazGuideTab,
  isNamazRulingCategory,
  isNamazSpecialPrayerId,
  isNamazStepId,
  type NamazGuideTab,
  type NamazRulingCategory,
  type NamazSpecialPrayerId,
  type NamazStepId,
} from './data/namazGuideIds';
import { SURAH_MAP } from './data/surahs';
import { TAZKIYAH_ITEM_MAP } from './data/tazkiyahGuide';
import { getCatalogSnapshot } from './services/catalogSnapshot';
import {
  getCustomDuasSnapshot,
  isCustomDuaId,
} from './services/customDuaSnapshot';
import { getDuaQuranSegments } from './utils/duaQuran';
import { toBanglaDigits } from './utils/formatters';

export type AdminSection =
  | 'overview'
  | 'duas'
  | 'chapters'
  | 'routines'
  | 'surahs'
  | 'featured'
  | 'tazkiyah'
  | 'hijri';

export type DuaSubTabRoute = 'all' | 'saved' | 'custom';
export type SurahSubTabRoute = 'juz' | 'page';
export type RoutineSubTabRoute = 'suggested' | 'qaza';
export type TazkiyahTabRoute = 'virtues' | 'sins' | 'saved';
export type AsmaTabRoute = 'all' | 'memorized' | 'saved';

export type AppRoute =
  | {
      type: 'tab';
      tab: AppTab;
      surahSubTab?: SurahSubTabRoute | null;
      surahTag?: string | null;
      duaChapterId?: number | null;
      duaSubTab?: DuaSubTabRoute | null;
      routineSubTab?: RoutineSubTabRoute | null;
    }
  | { type: 'surah'; surahId: number; initialAyah: number; initialPage?: number }
  | { type: 'page'; pageNumber: number }
  | { type: 'dua'; duaId: string }
  /** Quranic dua read inside the Surah reader (0-based segment index). */
  | { type: 'duaQuran'; duaId: string; segment: number }
  | { type: 'ramadan' }
  | { type: 'prayers' }
  | { type: 'qaza' }
  | {
      type: 'namazGuide';
      tab?: NamazGuideTab;
      stepId?: NamazStepId;
      prayerId?: NamazSpecialPrayerId;
      ruling?: NamazRulingCategory;
    }
  | { type: 'tazkiyah'; tab?: TazkiyahTabRoute; focusItemId?: string }
  | { type: 'asma'; tab?: AsmaTabRoute; focusId?: string }
  | { type: 'settings' }
  | { type: 'admin'; section: AdminSection }
  | { type: 'routineDetail'; routineId: string }
  | {
      type: 'routineRead';
      routineId: string;
      itemIndex: number;
      ayah?: number;
      /** 0-based segment for multi-surah Quranic dua items (e.g. Three Quls). */
      segment?: number;
    };

const ADMIN_SLUG_TO_SECTION: Record<string, AdminSection> = {
  overview: 'overview',
  duas: 'duas',
  chapters: 'chapters',
  routines: 'routines',
  surahs: 'surahs',
  spotlight: 'featured',
  featured: 'featured',
  tazkiyah: 'tazkiyah',
  hijri: 'hijri',
};

const ADMIN_SECTION_TO_SLUG: Record<AdminSection, string> = {
  overview: '',
  duas: 'duas',
  chapters: 'chapters',
  routines: 'routines',
  surahs: 'surahs',
  featured: 'spotlight',
  tazkiyah: 'tazkiyah',
  hijri: 'hijri',
};

function normalizePathname(pathname: string): string {
  if (!pathname || pathname === '/') return '/';
  return pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
}

function parsePositiveInt(raw: string | null | undefined): number | undefined {
  if (!raw || !/^\d+$/.test(raw)) return undefined;
  const parsed = Number.parseInt(raw, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined;
}

/** URL `seg` is 1-based (omitted for the first segment); routes store it 0-based. */
function parseSegmentParam(raw: string | null | undefined): number | undefined {
  const seg = parsePositiveInt(raw);
  return seg && seg > 1 ? seg - 1 : undefined;
}

export function parseRoute(
  pathname = window.location.pathname,
  search = window.location.search
): AppRoute {
  const path = normalizePathname(pathname);
  const params = new URLSearchParams(search);

  if (path === '/') {
    return { type: 'tab', tab: 'home' };
  }
  if (path === '/surahs') {
    const rawTab = params.get('tab');
    const surahSubTab: SurahSubTabRoute | undefined =
      rawTab === 'juz' || rawTab === 'page' ? rawTab : undefined;
    const rawTag = !surahSubTab ? params.get('tag')?.trim() || undefined : undefined;
    return {
      type: 'tab',
      tab: 'surahs',
      ...(surahSubTab ? { surahSubTab } : {}),
      ...(rawTag ? { surahTag: rawTag } : {}),
    };
  }
  if (path === '/duas') {
    return { type: 'tab', tab: 'duas', duaChapterId: null };
  }
  if (path === '/duas/all' || path === '/duas/saved' || path === '/duas/custom') {
    const sub = path.slice('/duas/'.length) as DuaSubTabRoute;
    return {
      type: 'tab',
      tab: 'duas',
      duaChapterId: null,
      duaSubTab: sub,
    };
  }
  if (path === '/routines') {
    return { type: 'tab', tab: 'routines' };
  }
  if (path === '/routines/suggested') {
    return { type: 'tab', tab: 'routines', routineSubTab: 'suggested' };
  }
  if (path === '/routines/qaza') {
    return { type: 'tab', tab: 'routines', routineSubTab: 'qaza' };
  }
  if (path === '/profile' || path === '/stats') {
    return { type: 'tab', tab: 'profile' };
  }
  if (path === '/settings') {
    return { type: 'settings' };
  }
  if (path === '/ramadan') {
    return { type: 'ramadan' };
  }
  if (path === '/prayers') {
    return { type: 'prayers' };
  }
  if (path === '/qaza') {
    return { type: 'qaza' };
  }
  if (path === '/namaz-guide' || path === '/salah-guide') {
    const rawTab = params.get('tab');
    const rawStep = params.get('step');
    const rawPrayer = params.get('prayer');
    const rawRuling = params.get('ruling');
    const stepId = isNamazStepId(rawStep) ? rawStep : undefined;
    const prayerId = isNamazSpecialPrayerId(rawPrayer) ? rawPrayer : undefined;
    const ruling = isNamazRulingCategory(rawRuling) ? rawRuling : undefined;
    const tab: NamazGuideTab | undefined = isNamazGuideTab(rawTab)
      ? rawTab
      : prayerId
        ? 'prayers'
        : ruling
          ? 'rulings'
          : undefined;
    return {
      type: 'namazGuide',
      ...(tab ? { tab } : {}),
      ...(tab === 'rulings'
        ? ruling
          ? { ruling }
          : {}
        : tab === 'prayers'
          ? prayerId
            ? { prayerId }
            : {}
          : stepId
            ? { stepId }
            : {}),
    };
  }
  if (path === '/tazkiyah') {
    const catalogSnap = getCatalogSnapshot();
    const rawTab = params.get('tab');
    const rawItem = params.get('item');
    const resolvedItem = rawItem
      ? catalogSnap.tazkiyahItemMap[rawItem] ?? TAZKIYAH_ITEM_MAP[rawItem]
      : undefined;
    const focusItem =
      rawItem && (resolvedItem || !catalogSnap.hydrated) ? rawItem : undefined;
    const tab: TazkiyahTabRoute | undefined =
      rawTab === 'virtues' || rawTab === 'sins' || rawTab === 'saved'
        ? rawTab
        : resolvedItem
          ? resolvedItem.section
          : undefined;
    return {
      type: 'tazkiyah',
      ...(tab ? { tab } : {}),
      ...(focusItem ? { focusItemId: focusItem } : {}),
    };
  }
  if (path === '/asma' || path === '/names') {
    const rawTab = params.get('tab');
    const rawItem = params.get('item');
    const focusId = rawItem && ASMA_MAP[rawItem] ? rawItem : undefined;
    const tab: AsmaTabRoute | undefined =
      rawTab === 'all' || rawTab === 'memorized' || rawTab === 'saved'
        ? rawTab
        : undefined;
    return {
      type: 'asma',
      ...(tab ? { tab } : {}),
      ...(focusId ? { focusId } : {}),
    };
  }
  if (path === '/admin') {
    return { type: 'admin', section: 'overview' };
  }
  const adminMatch = /^\/admin\/([^/]+)$/.exec(path);
  if (adminMatch) {
    const slug = adminMatch[1].toLowerCase();
    const section = ADMIN_SLUG_TO_SECTION[slug] ?? 'overview';
    return { type: 'admin', section };
  }
  if (path.startsWith('/admin/')) {
    return { type: 'admin', section: 'overview' };
  }

  const catalog = getCatalogSnapshot();

  const duaChapterMatch = /^\/duas\/chapter\/(\d+)$/.exec(path);
  if (duaChapterMatch) {
    const chId = parsePositiveInt(duaChapterMatch[1]);
    if (chId && (!catalog.hydrated || catalog.chapterMap[chId])) {
      return { type: 'tab', tab: 'duas', duaChapterId: chId };
    }
    return { type: 'tab', tab: 'duas', duaChapterId: null };
  }

  const pageMatch = /^\/page\/(\d+)$/.exec(path);
  if (pageMatch) {
    const pageNumber = parsePositiveInt(pageMatch[1]);
    if (pageNumber && pageNumber >= 1 && pageNumber <= 604) {
      return { type: 'page', pageNumber };
    }
    return { type: 'tab', tab: 'surahs' };
  }

  const surahMatch = /^\/surah\/(\d+)$/.exec(path);
  if (surahMatch) {
    const surahId = parsePositiveInt(surahMatch[1]);
    const meta = surahId ? SURAH_MAP[surahId] : undefined;
    if (surahId && meta) {
      const ayah = parsePositiveInt(params.get('ayah')) ?? 1;
      const pageRaw = parsePositiveInt(params.get('page'));
      const initialPage =
        pageRaw && pageRaw >= meta.pages[0] && pageRaw <= meta.pages[1]
          ? pageRaw
          : undefined;
      return {
        type: 'surah',
        surahId,
        initialAyah: Math.min(Math.max(ayah, 1), meta.versesCount),
        initialPage,
      };
    }
    return { type: 'tab', tab: 'surahs' };
  }

  const duaQuranMatch = /^\/dua\/([^/]+)\/quran$/.exec(path);
  if (duaQuranMatch) {
    let duaId = duaQuranMatch[1];
    try {
      duaId = decodeURIComponent(duaId);
    } catch {
      return { type: 'tab', tab: 'duas', duaChapterId: null };
    }
    if (!duaId || isCustomDuaId(duaId)) {
      return { type: 'tab', tab: 'duas', duaChapterId: null };
    }
    if (!catalog.hydrated) {
      return { type: 'duaQuran', duaId, segment: parseSegmentParam(params.get('seg')) ?? 0 };
    }
    const dua = catalog.duaMap[duaId];
    if (!dua) {
      return { type: 'tab', tab: 'duas', duaChapterId: null };
    }
    const segments = getDuaQuranSegments(dua);
    if (segments.length === 0) {
      return { type: 'dua', duaId };
    }
    const segment = Math.min(parseSegmentParam(params.get('seg')) ?? 0, segments.length - 1);
    return { type: 'duaQuran', duaId, segment };
  }

  const duaMatch = /^\/dua\/([^/]+)$/.exec(path);
  if (duaMatch) {
    let duaId = duaMatch[1];
    try {
      duaId = decodeURIComponent(duaId);
    } catch {
      return { type: 'tab', tab: 'duas', duaChapterId: null };
    }
    if (isCustomDuaId(duaId)) {
      const customSnap = getCustomDuasSnapshot();
      if (!customSnap.hydrated || customSnap.duaMap[duaId]) {
        return { type: 'dua', duaId };
      }
      return {
        type: 'tab',
        tab: 'duas',
        duaChapterId: null,
        duaSubTab: 'custom',
      };
    }
    if (duaId && (!catalog.hydrated || catalog.duaMap[duaId])) {
      return { type: 'dua', duaId };
    }
    return { type: 'tab', tab: 'duas', duaChapterId: null };
  }

  const routineReadMatch = /^\/routines\/([^/]+)\/read\/(\d+)$/.exec(path);
  if (routineReadMatch) {
    let routineId = routineReadMatch[1];
    try {
      routineId = decodeURIComponent(routineId);
    } catch {
      return { type: 'tab', tab: 'routines' };
    }
    const itemIndex = Number.parseInt(routineReadMatch[2], 10);
    if (routineId && Number.isSafeInteger(itemIndex) && itemIndex >= 0) {
      return {
        type: 'routineRead',
        routineId,
        itemIndex,
        ayah: parsePositiveInt(params.get('ayah')),
        ...(parseSegmentParam(params.get('seg')) !== undefined
          ? { segment: parseSegmentParam(params.get('seg')) }
          : {}),
      };
    }
    return { type: 'tab', tab: 'routines' };
  }

  const routineDetailMatch = /^\/routines\/([^/]+)$/.exec(path);
  if (routineDetailMatch) {
    let routineId = routineDetailMatch[1];
    try {
      routineId = decodeURIComponent(routineId);
    } catch {
      return { type: 'tab', tab: 'routines' };
    }
    if (routineId) {
      return { type: 'routineDetail', routineId };
    }
    return { type: 'tab', tab: 'routines' };
  }

  return { type: 'tab', tab: 'home' };
}

export function buildPath(route: AppRoute): string {
  switch (route.type) {
    case 'tab': {
      switch (route.tab) {
        case 'home':
          return '/';
        case 'surahs': {
          const qs = new URLSearchParams();
          if (route.surahSubTab === 'juz' || route.surahSubTab === 'page') {
            qs.set('tab', route.surahSubTab);
          } else if (route.surahTag) {
            qs.set('tag', route.surahTag);
          }
          const queryStr = qs.toString();
          return queryStr ? `/surahs?${queryStr}` : '/surahs';
        }
        case 'duas':
          if (route.duaChapterId) {
            return `/duas/chapter/${route.duaChapterId}`;
          }
          if (
            route.duaSubTab === 'all' ||
            route.duaSubTab === 'saved' ||
            route.duaSubTab === 'custom'
          ) {
            return `/duas/${route.duaSubTab}`;
          }
          return '/duas';
        case 'routines':
          if (
            route.routineSubTab === 'suggested' ||
            route.routineSubTab === 'qaza'
          ) {
            return `/routines/${route.routineSubTab}`;
          }
          return '/routines';
        case 'profile':
          return '/profile';
      }
    }
    case 'surah':
      if (route.initialAyah > 1) {
        return `/surah/${route.surahId}?ayah=${route.initialAyah}`;
      }
      if (route.initialPage) {
        return `/surah/${route.surahId}?page=${route.initialPage}`;
      }
      return `/surah/${route.surahId}`;
    case 'page':
      return `/page/${route.pageNumber}`;
    case 'dua':
      return `/dua/${encodeURIComponent(route.duaId)}`;
    case 'duaQuran':
      return route.segment > 0
        ? `/dua/${encodeURIComponent(route.duaId)}/quran?seg=${route.segment + 1}`
        : `/dua/${encodeURIComponent(route.duaId)}/quran`;
    case 'ramadan':
      return '/ramadan';
    case 'prayers':
      return '/prayers';
    case 'qaza':
      return '/qaza';
    case 'namazGuide': {
      const qs = new URLSearchParams();
      if (route.tab === 'rulings') {
        qs.set('tab', 'rulings');
        if (route.ruling && route.ruling !== 'farz') {
          qs.set('ruling', route.ruling);
        }
      } else if (route.tab === 'prayers') {
        qs.set('tab', 'prayers');
        if (route.prayerId) {
          qs.set('prayer', route.prayerId);
        }
      } else if (route.stepId && route.stepId !== 'takbir') {
        qs.set('step', route.stepId);
      }
      const queryStr = qs.toString();
      return queryStr ? `/namaz-guide?${queryStr}` : '/namaz-guide';
    }
    case 'tazkiyah': {
      const qs = new URLSearchParams();
      if (route.tab && route.tab !== 'virtues') {
        qs.set('tab', route.tab);
      }
      if (route.focusItemId) {
        qs.set('item', route.focusItemId);
      }
      const queryStr = qs.toString();
      return queryStr ? `/tazkiyah?${queryStr}` : '/tazkiyah';
    }
    case 'asma': {
      const qs = new URLSearchParams();
      if (route.tab && route.tab !== 'all') {
        qs.set('tab', route.tab);
      }
      if (route.focusId) {
        qs.set('item', route.focusId);
      }
      const queryStr = qs.toString();
      return queryStr ? `/asma?${queryStr}` : '/asma';
    }
    case 'settings':
      return '/settings';
    case 'admin': {
      const slug = ADMIN_SECTION_TO_SLUG[route.section];
      return slug ? `/admin/${slug}` : '/admin';
    }
    case 'routineDetail':
      return `/routines/${encodeURIComponent(route.routineId)}`;
    case 'routineRead': {
      const qs = new URLSearchParams();
      if (route.segment && route.segment > 0) qs.set('seg', String(route.segment + 1));
      if (route.ayah && route.ayah > 1) qs.set('ayah', String(route.ayah));
      const queryStr = qs.toString();
      const base = `/routines/${encodeURIComponent(route.routineId)}/read/${route.itemIndex}`;
      return queryStr ? `${base}?${queryStr}` : base;
    }
  }
}

export function isReaderRoute(route: AppRoute): boolean {
  return (
    route.type === 'surah' ||
    route.type === 'page' ||
    route.type === 'dua' ||
    route.type === 'duaQuran' ||
    route.type === 'routineRead'
  );
}

export function hidesBottomNav(route: AppRoute): boolean {
  return (
    isReaderRoute(route) ||
    route.type === 'ramadan' ||
    route.type === 'prayers' ||
    route.type === 'qaza' ||
    route.type === 'namazGuide' ||
    route.type === 'tazkiyah' ||
    route.type === 'asma' ||
    route.type === 'settings' ||
    route.type === 'admin' ||
    route.type === 'routineDetail' ||
    (route.type === 'tab' &&
      route.tab === 'duas' &&
      Boolean(route.duaChapterId))
  );
}

const APP_BRAND_TITLE = 'সুকূন';

export function getRouteTitle(route: AppRoute): string {
  switch (route.type) {
    case 'tab':
      switch (route.tab) {
        case 'home':
          return `${APP_BRAND_TITLE} — দৈনিক কুরআন, দুআ ও আমল`;
        case 'surahs':
          if (route.surahSubTab === 'juz') {
            return `পারা সমূহ — ${APP_BRAND_TITLE}`;
          }
          if (route.surahSubTab === 'page') {
            return `পৃষ্ঠা সমূহ — ${APP_BRAND_TITLE}`;
          }
          return `সূরা সমূহ — ${APP_BRAND_TITLE}`;
        case 'duas': {
          if (route.duaChapterId) {
            const chapter = getCatalogSnapshot().chapterMap[route.duaChapterId];
            if (chapter) {
              return `${chapter.titleBangla} — দুআ ও জিকির — ${APP_BRAND_TITLE}`;
            }
          }
          if (route.duaSubTab === 'all') {
            return `সব দুআ — ${APP_BRAND_TITLE}`;
          }
          if (route.duaSubTab === 'saved') {
            return `সংরক্ষিত দুআ — ${APP_BRAND_TITLE}`;
          }
          if (route.duaSubTab === 'custom') {
            return `নিজস্ব দুআ — ${APP_BRAND_TITLE}`;
          }
          return `দুআ ও জিকির — ${APP_BRAND_TITLE}`;
        }
        case 'routines':
          if (route.routineSubTab === 'qaza') {
            return `কাজা রুটিন — ${APP_BRAND_TITLE}`;
          }
          if (route.routineSubTab === 'suggested') {
            return `সাজেস্টেড রুটিন — ${APP_BRAND_TITLE}`;
          }
          return `রুটিন — ${APP_BRAND_TITLE}`;
        case 'profile':
          return `প্রোফাইল ও পরিসংখ্যান — ${APP_BRAND_TITLE}`;
      }
      break;
    case 'surah': {
      const meta = SURAH_MAP[route.surahId];
      return meta
        ? `${meta.nameBangla} — ${APP_BRAND_TITLE}`
        : `সূরা — ${APP_BRAND_TITLE}`;
    }
    case 'page':
      return `পৃষ্ঠা ${toBanglaDigits(route.pageNumber)} — ${APP_BRAND_TITLE}`;
    case 'dua':
    case 'duaQuran': {
      const dua = isCustomDuaId(route.duaId)
        ? getCustomDuasSnapshot().duaMap[route.duaId]
        : getCatalogSnapshot().duaMap[route.duaId];
      return dua
        ? `${dua.titleBangla} — ${APP_BRAND_TITLE}`
        : `দুআ ও জিকির — ${APP_BRAND_TITLE}`;
    }
    case 'ramadan':
      return `সাহরি ও ইফতারের সময়সূচি — ${APP_BRAND_TITLE}`;
    case 'prayers':
      return `নামাজের সময়সূচি — ${APP_BRAND_TITLE}`;
    case 'qaza':
      return `কাজা নামাজ — ${APP_BRAND_TITLE}`;
    case 'namazGuide':
      return `নামাজ গাইড — ${APP_BRAND_TITLE}`;
    case 'tazkiyah':
      return `আত্মশুদ্ধি — ${APP_BRAND_TITLE}`;
    case 'asma':
      return `আসমাউল হুসনা — ${APP_BRAND_TITLE}`;
    case 'settings':
      return `সেটিংস — ${APP_BRAND_TITLE}`;
    case 'admin':
      return `${APP_BRAND_TITLE} স্টুডিও`;
    case 'routineDetail':
    case 'routineRead':
      return `রুটিন — ${APP_BRAND_TITLE}`;
  }
  return APP_BRAND_TITLE;
}
