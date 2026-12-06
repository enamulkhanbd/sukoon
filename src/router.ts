import type { AppTab } from './components/BottomNav';
import { ASMA_MAP } from './data/asmaUlHusna';
import { SURAH_MAP } from './data/surahs';
import { TAZKIYAH_ITEM_MAP } from './data/tazkiyahGuide';
import { getCatalogSnapshot } from './services/catalogSnapshot';
import {
  getCustomDuasSnapshot,
  isCustomDuaId,
} from './services/customDuaSnapshot';

export type AdminSection =
  | 'overview'
  | 'duas'
  | 'chapters'
  | 'routines'
  | 'surahs'
  | 'featured'
  | 'tazkiyah'
  | 'hijri';

export type DuaSubTabRoute = 'custom';
export type RoutineSubTabRoute = 'qaza';
export type TazkiyahTabRoute = 'virtues' | 'sins' | 'saved';
export type AsmaTabRoute = 'all' | 'memorized' | 'saved';

export type AppRoute =
  | {
      type: 'tab';
      tab: AppTab;
      duaChapterId?: number | null;
      duaSubTab?: DuaSubTabRoute | null;
      routineSubTab?: RoutineSubTabRoute | null;
    }
  | { type: 'surah'; surahId: number; initialAyah: number; initialPage?: number }
  | { type: 'dua'; duaId: string }
  | { type: 'ramadan' }
  | { type: 'qaza' }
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
    return { type: 'tab', tab: 'surahs' };
  }
  if (path === '/duas') {
    return { type: 'tab', tab: 'duas', duaChapterId: null };
  }
  if (path === '/duas/custom') {
    return {
      type: 'tab',
      tab: 'duas',
      duaChapterId: null,
      duaSubTab: 'custom',
    };
  }
  if (path === '/routines') {
    return { type: 'tab', tab: 'routines' };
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
  if (path === '/qaza') {
    return { type: 'qaza' };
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
        case 'surahs':
          return '/surahs';
        case 'duas':
          if (route.duaChapterId) {
            return `/duas/chapter/${route.duaChapterId}`;
          }
          if (route.duaSubTab === 'custom') {
            return '/duas/custom';
          }
          return '/duas';
        case 'routines':
          if (route.routineSubTab === 'qaza') {
            return '/routines/qaza';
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
    case 'dua':
      return `/dua/${encodeURIComponent(route.duaId)}`;
    case 'ramadan':
      return '/ramadan';
    case 'qaza':
      return '/qaza';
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
    case 'routineRead':
      return route.ayah && route.ayah > 1
        ? `/routines/${encodeURIComponent(route.routineId)}/read/${route.itemIndex}?ayah=${route.ayah}`
        : `/routines/${encodeURIComponent(route.routineId)}/read/${route.itemIndex}`;
  }
}

export function isReaderRoute(route: AppRoute): boolean {
  return (
    route.type === 'surah' ||
    route.type === 'dua' ||
    route.type === 'routineRead'
  );
}

export function hidesBottomNav(route: AppRoute): boolean {
  return (
    isReaderRoute(route) ||
    route.type === 'ramadan' ||
    route.type === 'qaza' ||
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
