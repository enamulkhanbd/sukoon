import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AccountSwitchModal } from './components/AccountSwitchModal';
import { AppMenuDrawer } from './components/AppMenuDrawer';
import { AsmaDetailSheet } from './components/AsmaDetailSheet';
import { BottomNav, type AppTab } from './components/BottomNav';
import { DuasView } from './components/DuasView';
import { GlobalSearchOverlay } from './components/GlobalSearchOverlay';
import { HomeView } from './components/HomeView';
import { PwaInstallPrompt } from './components/PwaInstallPrompt';
import { RouteErrorBoundary } from './components/RouteErrorBoundary';
import { SplashScreen } from './components/SplashScreen';
import { SurahListView } from './components/SurahListView';
import { useToast } from './components/ToastProvider';
import { ASMA_MAP } from './data/asmaUlHusna';
import type { DuaItem } from './data/duas';
import type {
  NamazGuideTab,
  NamazRulingCategory,
  NamazSpecialPrayerId,
  NamazStepId,
} from './data/namazGuideIds';
import {
  DEFAULT_SETTINGS,
  GLASS_PRESET_OPACITY,
  clampGlassOpacity,
  db,
  ensureDatabaseInitialized,
  getCompletedItemIndexes,
  getRoutineItems,
  normalizeThemeSettings,
  resetStaleRoutineProgressIfNeeded,
  syncIslamicClockSettings,
  type Routine,
  type RoutineProgress,
  type Settings,
} from './db/database';
import { useIslamicClock } from './hooks/useIslamicClock';
import { initAutoCloudSync } from './services/cloudSyncService';
import {
  hydrateSyncMetaState,
  syncCmsFromFirestore,
} from './services/cmsSync';
import {
  hydrateCustomDuasFromDb,
  isCustomDuaId,
  useCustomDuas,
} from './services/customDuas';
import { recordDailyUserHeartbeat } from './services/userTelemetry';
import {
  hydrateCatalogFromDb,
  useDuasCatalog,
  useTazkiyahCatalog,
} from './services/contentCatalog';
import {
  buildPath,
  getRouteTitle,
  hidesBottomNav,
  isReaderRoute,
  parseRoute,
  type AppRoute,
  type AsmaTabRoute,
  type DuaSubTabRoute,
  type RoutineSubTabRoute,
  type SurahSubTabRoute,
  type TazkiyahTabRoute,
} from './router';
import { getDuaQuranSegments } from './utils/duaQuran';
import { applyThemeIcons } from './utils/themeIcons';
import { getThemeVariantMeta } from './utils/themeRegistry';

const LazyAdminPanelView = lazy(() => import('./components/admin/AdminPanelView'));
const AsmaUlHusnaView = lazy(() =>
  import('./components/AsmaUlHusnaView').then((m) => ({ default: m.AsmaUlHusnaView }))
);
const DuaReaderView = lazy(() =>
  import('./components/DuaReaderView').then((m) => ({ default: m.DuaReaderView }))
);
const FastingScheduleView = lazy(() =>
  import('./components/FastingScheduleView').then((m) => ({ default: m.FastingScheduleView }))
);
const NamazGuideView = lazy(() =>
  import('./components/NamazGuideView').then((m) => ({ default: m.NamazGuideView }))
);
const PageReaderView = lazy(() =>
  import('./components/PageReaderView').then((m) => ({ default: m.PageReaderView }))
);
const PrayerTimesView = lazy(() =>
  import('./components/PrayerTimesView').then((m) => ({ default: m.PrayerTimesView }))
);
const ProfileView = lazy(() =>
  import('./components/ProfileView').then((m) => ({ default: m.ProfileView }))
);
const QazaView = lazy(() =>
  import('./components/QazaView').then((m) => ({ default: m.QazaView }))
);
const ReaderView = lazy(() =>
  import('./components/ReaderView').then((m) => ({ default: m.ReaderView }))
);
const RoutineDetailView = lazy(() =>
  import('./components/RoutineDetailView').then((m) => ({ default: m.RoutineDetailView }))
);
const RoutinesView = lazy(() =>
  import('./components/RoutinesView').then((m) => ({ default: m.RoutinesView }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const TazkiyahView = lazy(() =>
  import('./components/TazkiyahView').then((m) => ({ default: m.TazkiyahView }))
);
import {
  DEFAULT_FASTING_LOCATION,
  resolveHijriOffsetSettings,
} from './utils/fasting';
import { syncHijriCalendarConfig } from './services/hijriCalendarService';

export function App() {
  const toast = useToast();
  const { duaMap: DUA_MAP, chapterMap: DUA_CHAPTER_MAP } = useDuasCatalog();
  const { itemMap: TAZKIYAH_ITEM_MAP } = useTazkiyahCatalog();
  const { customDuaMap: CUSTOM_DUA_MAP } = useCustomDuas();
  const [dbReady, setDbReady] = useState(false);
  const [route, setRoute] = useState<AppRoute>(() => parseRoute());
  const routeRef = useRef<AppRoute>(route);
  routeRef.current = route;
  const [openCreateRoutine, setOpenCreateRoutine] = useState(false);
  const [highlightTemplateId, setHighlightTemplateId] = useState<string | null>(
    null
  );
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [asmaSheetId, setAsmaSheetId] = useState<string | null>(null);
  const lastBaseRouteRef = useRef<AppRoute | null>(null);
  const readerReturnRouteRef = useRef<AppRoute | null>(null);
  const inAppNavDepthRef = useRef<number>(
    typeof window !== 'undefined' &&
      typeof (window.history.state as { sukoonDepth?: unknown } | null)?.sukoonDepth === 'number'
      ? ((window.history.state as { sukoonDepth: number }).sukoonDepth)
      : 0
  );
  const scrollPositionsRef = useRef<Record<string, number>>({});
  const restoreScrollRef = useRef(false);

  useEffect(() => {
    const handleShortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setMenuOpen(false);
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, []);

  useEffect(() => {
    ensureDatabaseInitialized()
      .then(() =>
        Promise.all([
          hydrateCatalogFromDb(),
          hydrateCustomDuasFromDb(),
          hydrateSyncMetaState(),
        ])
      )
      .then(() => setDbReady(true));
  }, []);

  useEffect(() => {
    if (!dbReady) return;
    return initAutoCloudSync();
  }, [dbReady]);

  const latestHeartbeatMetaRef = useRef({
    isAdmin: route.type === 'admin',
    theme: DEFAULT_SETTINGS.theme,
  });

  // Silent incremental delta sync from Firestore into IndexedDB (startup + reconnect)
  // Zero-toast on background runs so users are never disturbed during ibadah/reading.
  useEffect(() => {
    if (!dbReady) return;
    void syncCmsFromFirestore();
    if (!latestHeartbeatMetaRef.current.isAdmin) {
      void recordDailyUserHeartbeat(latestHeartbeatMetaRef.current.theme);
    }
    const handleOnline = () => {
      void syncCmsFromFirestore();
      if (!latestHeartbeatMetaRef.current.isAdmin) {
        void recordDailyUserHeartbeat(latestHeartbeatMetaRef.current.theme);
      }
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [dbReady]);

  // Normalize unknown/malformed initial URL to canonical clean path
  useEffect(() => {
    const canonical = buildPath(route);
    const current = window.location.pathname + window.location.search;
    const prevState =
      window.history.state && typeof window.history.state === 'object'
        ? (window.history.state as Record<string, unknown>)
        : {};
    const depth =
      typeof prevState.sukoonDepth === 'number' ? prevState.sukoonDepth : 0;
    inAppNavDepthRef.current = depth;
    window.history.replaceState(
      { ...prevState, sukoonDepth: depth },
      '',
      canonical !== current ? canonical : current
    );
    // Run once on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep base tab return destination & reader return destination up to date
  useEffect(() => {
    if (route.type === 'tab') {
      lastBaseRouteRef.current = route;
    }
    if (!isReaderRoute(route)) {
      readerReturnRouteRef.current = route;
    }
  }, [route]);

  // Sync browser Back / Forward navigation (ignore no-op history pops like closing search overlay)
  useEffect(() => {
    const handlePopState = (e: PopStateEvent) => {
      const stateObj =
        e.state && typeof e.state === 'object'
          ? (e.state as Record<string, unknown>)
          : null;
      inAppNavDepthRef.current =
        typeof stateObj?.sukoonDepth === 'number' ? stateObj.sukoonDepth : 0;
      const next = parseRoute();
      setRoute((prev) => {
        if (buildPath(prev) === buildPath(next)) return prev;
        restoreScrollRef.current = true;
        return next;
      });
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const currentRoutePath = buildPath(route);

  // Keep browser tab & history title synced with the active route
  useEffect(() => {
    document.title = getRouteTitle(routeRef.current);
  }, [currentRoutePath, dbReady]);

  // Scroll to top on new route/reader, or restore prior list scroll on Back
  useEffect(() => {
    const activeRoute = routeRef.current;
    const shouldRestore = restoreScrollRef.current;
    restoreScrollRef.current = false;

    if (shouldRestore && !isReaderRoute(activeRoute)) {
      const saved = scrollPositionsRef.current[currentRoutePath];
      if (saved !== undefined) {
        requestAnimationFrame(() => {
          window.scrollTo({ top: saved, behavior: 'auto' });
        });
        return;
      }
    }

    if (
      activeRoute.type === 'surah' &&
      (activeRoute.initialAyah > 1 || activeRoute.initialPage)
    ) {
      return;
    }
    if (activeRoute.type === 'routineRead' && activeRoute.ayah && activeRoute.ayah > 1) {
      return;
    }

    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [currentRoutePath]);

  const navigate = useCallback(
    (
      nextRoute: AppRoute,
      options?: { replace?: boolean; restoreScroll?: boolean }
    ) => {
      const nextPath = buildPath(nextRoute);
      const currentPath = window.location.pathname + window.location.search;
      const curState =
        window.history.state && typeof window.history.state === 'object'
          ? (window.history.state as Record<string, unknown>)
          : {};
      const hasTransientOverlaySlot = Boolean(
        curState.sukoonSearchOverlay ||
          curState.sukoonMenuDrawer ||
          curState.sukoonBottomSheet ||
          curState.sukoonRoutineEditor
      );

      if (currentPath !== nextPath) {
        scrollPositionsRef.current[currentPath] = window.scrollY;
        restoreScrollRef.current = Boolean(options?.restoreScroll);
        if (options?.replace) {
          const preservedOverlay = curState.sukoonBottomSheet
            ? { sukoonBottomSheet: true }
            : {};
          window.history.replaceState(
            { sukoonDepth: inAppNavDepthRef.current, ...preservedOverlay },
            '',
            nextPath
          );
        } else if (hasTransientOverlaySlot) {
          // Reuse the transient overlay history entry instead of leaving a ghost entry behind
          inAppNavDepthRef.current += 1;
          window.history.replaceState(
            { sukoonDepth: inAppNavDepthRef.current },
            '',
            nextPath
          );
        } else {
          inAppNavDepthRef.current += 1;
          window.history.pushState(
            { sukoonDepth: inAppNavDepthRef.current },
            '',
            nextPath
          );
        }
        setRoute(nextRoute);
        return;
      }

      if (!options?.replace && hasTransientOverlaySlot) {
        // Navigating from an overlay to the current route: pop the transient overlay entry cleanly
        window.history.back();
        return;
      }
      setRoute((prev) => (buildPath(prev) === nextPath ? prev : nextRoute));
    },
    []
  );

  const rawSettings = useLiveQuery(() => db.settings.get('app'), []);
  const { theme: resolvedTheme, colorMode: resolvedColorMode } =
    normalizeThemeSettings(rawSettings?.theme, rawSettings?.colorMode);
  const resolvedGlassMode =
    rawSettings?.glassMode ?? DEFAULT_SETTINGS.glassMode ?? 'frosted';
  const resolvedFastingLocation =
    rawSettings?.fastingLocation ??
    DEFAULT_SETTINGS.fastingLocation ??
    DEFAULT_FASTING_LOCATION;
  const resolvedHijri = resolveHijriOffsetSettings(
    resolvedFastingLocation,
    rawSettings?.hijriOffsetDays,
    rawSettings?.hijriOffsetMode
  );
  const settings: Settings = {
    ...DEFAULT_SETTINGS,
    ...rawSettings,
    theme: resolvedTheme,
    colorMode: resolvedColorMode,
    glassMode: resolvedGlassMode,
    glassOpacity:
      typeof rawSettings?.glassOpacity === 'number'
        ? clampGlassOpacity(rawSettings.glassOpacity)
        : GLASS_PRESET_OPACITY[resolvedGlassMode],
    fastingLocation: resolvedFastingLocation,
    fastingMethod:
      rawSettings?.fastingMethod ?? DEFAULT_SETTINGS.fastingMethod,
    asrMadhab: rawSettings?.asrMadhab ?? DEFAULT_SETTINGS.asrMadhab,
    fastingTimeFormat:
      rawSettings?.fastingTimeFormat ?? DEFAULT_SETTINGS.fastingTimeFormat,
    hijriOffsetDays: resolvedHijri.hijriOffsetDays,
    hijriOffsetMode: resolvedHijri.hijriOffsetMode,
    dailyGoalMinutes:
      rawSettings?.dailyGoalMinutes ?? DEFAULT_SETTINGS.dailyGoalMinutes,
  };

  latestHeartbeatMetaRef.current = {
    isAdmin: route.type === 'admin',
    theme: settings.theme,
  };

  const clock = useIslamicClock(settings);

  // Sync prayer location/method to DB helper & reset stale routines at Maghrib rollover
  useEffect(() => {
    syncIslamicClockSettings(settings);
    if (!dbReady) return;
    void resetStaleRoutineProgressIfNeeded(
      clock.islamicDayKey,
      settings.fastingLocation,
      settings.fastingMethod
    );
  }, [
    dbReady,
    clock.islamicDayKey,
    settings.fastingLocation,
    settings.fastingMethod,
  ]);

  // Background offline-first sync for regional Hijri moon-sighting calendar overrides
  useEffect(() => {
    void syncHijriCalendarConfig();
    const handleOnline = () => {
      void syncHijriCalendarConfig();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void syncHijriCalendarConfig();
      }
    };
    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const routineReadId = route.type === 'routineRead' ? route.routineId : '';
  const activeRouteRoutineQuery = useLiveQuery(
    async () => {
      if (!routineReadId || !dbReady) return null;
      const routine = (await db.routines.get(routineReadId)) ?? null;
      return { id: routineReadId, routine };
    },
    [routineReadId, dbReady]
  );
  const isRoutineReadReady =
    route.type !== 'routineRead' ||
    activeRouteRoutineQuery?.id === route.routineId;
  const activeRouteRoutine =
    route.type === 'routineRead' && isRoutineReadReady
      ? (activeRouteRoutineQuery?.routine ?? null)
      : undefined;

  // Redirect cleanly if direct /routines/:id/read/:idx points to missing routine, index, or deleted dua
  useEffect(() => {
    if (!dbReady || route.type !== 'routineRead') return;
    if (!isRoutineReadReady || activeRouteRoutine === undefined) return;
    if (activeRouteRoutine === null) {
      navigate({ type: 'tab', tab: 'routines' }, { replace: true });
      return;
    }
    const items = getRoutineItems(activeRouteRoutine);
    const activeItem = items[route.itemIndex];
    if (!activeItem) {
      navigate(
        { type: 'routineDetail', routineId: activeRouteRoutine.id },
        { replace: true }
      );
      return;
    }
    if (activeItem.kind === 'dua') {
      const duaExists = isCustomDuaId(activeItem.duaId)
        ? Boolean(CUSTOM_DUA_MAP[activeItem.duaId])
        : Boolean(DUA_MAP[activeItem.duaId]);
      if (!duaExists) {
        navigate(
          { type: 'routineDetail', routineId: activeRouteRoutine.id },
          { replace: true }
        );
      }
    }
  }, [
    dbReady,
    route,
    isRoutineReadReady,
    activeRouteRoutine,
    CUSTOM_DUA_MAP,
    DUA_MAP,
    navigate,
  ]);

  // Redirect cleanly if a direct /dua/:id points to a deleted or missing dua
  useEffect(() => {
    if (!dbReady || route.type !== 'dua') return;
    const isCustom = isCustomDuaId(route.duaId);
    const exists = isCustom
      ? Boolean(CUSTOM_DUA_MAP[route.duaId])
      : Boolean(DUA_MAP[route.duaId]);
    if (!exists) {
      navigate(
        {
          type: 'tab',
          tab: 'duas',
          duaChapterId: null,
          duaSubTab: isCustom ? 'custom' : null,
        },
        { replace: true }
      );
    }
  }, [dbReady, route, CUSTOM_DUA_MAP, DUA_MAP, navigate]);

  // Redirect cleanly if direct /dua/:id/quran points to missing/non-Quranic dua or out-of-bounds segment
  useEffect(() => {
    if (!dbReady || route.type !== 'duaQuran') return;
    const dua = DUA_MAP[route.duaId];
    if (!dua) {
      navigate({ type: 'tab', tab: 'duas', duaChapterId: null }, { replace: true });
      return;
    }
    const segments = getDuaQuranSegments(dua);
    if (segments.length === 0) {
      navigate({ type: 'dua', duaId: route.duaId }, { replace: true });
      return;
    }
    if (route.segment < 0 || route.segment >= segments.length) {
      const clamped = Math.min(Math.max(route.segment, 0), segments.length - 1);
      navigate(
        { type: 'duaQuran', duaId: route.duaId, segment: clamped },
        { replace: true }
      );
    }
  }, [dbReady, route, DUA_MAP, navigate]);

  // Redirect cleanly if direct /duas/chapter/:id points to a missing chapter after hydration
  useEffect(() => {
    if (!dbReady || route.type !== 'tab' || route.tab !== 'duas') return;
    if (route.duaChapterId && !DUA_CHAPTER_MAP[route.duaChapterId]) {
      navigate({ type: 'tab', tab: 'duas', duaChapterId: null }, { replace: true });
    }
  }, [dbReady, route, DUA_CHAPTER_MAP, navigate]);

  // Canonicalize /tazkiyah?item=... if the item does not exist after hydration
  useEffect(() => {
    if (!dbReady || route.type !== 'tazkiyah' || !route.focusItemId) return;
    if (!TAZKIYAH_ITEM_MAP[route.focusItemId]) {
      navigate(
        {
          type: 'tazkiyah',
          ...(route.tab ? { tab: route.tab } : {}),
        },
        { replace: true }
      );
    }
  }, [dbReady, route, TAZKIYAH_ITEM_MAP, navigate]);

  // Apply theme, light/dark mode & glass attributes, PWA status bar color, dynamic favicon/app icon & cache for zero-flash splash
  useEffect(() => {
    if (rawSettings === undefined && !dbReady) return;
    const colorMode = settings.colorMode ?? 'light';
    const glassMode = settings.glassMode ?? 'frosted';
    const glassOpacity = clampGlassOpacity(
      settings.glassOpacity ?? GLASS_PRESET_OPACITY[glassMode]
    );
    const root = document.documentElement;
    root.setAttribute('data-theme', settings.theme);
    root.setAttribute('data-mode', colorMode);
    root.setAttribute('data-glass', glassMode);
    root.style.setProperty('--glass-pill-opacity', `${glassOpacity}%`);
    root.style.setProperty(
      '--glass-bar-opacity',
      `${Math.min(98, glassOpacity + 6)}%`
    );
    root.style.setProperty(
      '--glass-sheet-opacity',
      `${Math.min(98, glassOpacity + 14)}%`
    );
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute(
        'content',
        getThemeVariantMeta(settings.theme, colorMode).metaColor
      );
    }
    const statusBarMeta = document.querySelector(
      'meta[name="apple-mobile-web-app-status-bar-style"]'
    );
    if (statusBarMeta) {
      statusBarMeta.setAttribute(
        'content',
        colorMode === 'dark' ? 'black-translucent' : 'default'
      );
    }
    applyThemeIcons(settings.theme, colorMode);
    try {
      window.localStorage.setItem('sukoon-theme', settings.theme);
      window.localStorage.setItem('sukoon-mode', colorMode);
      window.localStorage.setItem('sukoon-glass', glassMode);
      window.localStorage.setItem('sukoon-glass-opacity', String(glassOpacity));
    } catch {
      // Ignore storage quota / private mode errors
    }
  }, [
    rawSettings,
    dbReady,
    settings.theme,
    settings.colorMode,
    settings.glassMode,
    settings.glassOpacity,
  ]);

  const handleTabChange = useCallback(
    (tab: AppTab) => {
      navigate({ type: 'tab', tab, duaChapterId: null });
    },
    [navigate]
  );

  const openStats = useCallback(() => {
    navigate({ type: 'tab', tab: 'profile' });
  }, [navigate]);

  const handleChangeSurahSubTab = useCallback(
    (subTab: SurahSubTabRoute | null) => {
      navigate(
        {
          type: 'tab',
          tab: 'surahs',
          ...(subTab ? { surahSubTab: subTab } : {}),
        },
        { replace: true }
      );
    },
    [navigate]
  );

  const handleChangeSurahTag = useCallback(
    (tag: string | null) => {
      navigate(
        {
          type: 'tab',
          tab: 'surahs',
          ...(tag ? { surahTag: tag } : {}),
        },
        { replace: true }
      );
    },
    [navigate]
  );

  const handleChangeDuaSubTab = useCallback(
    (subTab: DuaSubTabRoute | null) => {
      navigate(
        {
          type: 'tab',
          tab: 'duas',
          duaChapterId: null,
          duaSubTab: subTab,
        },
        { replace: true }
      );
    },
    [navigate]
  );

  const handleChangeRoutineSubTab = useCallback(
    (subTab: RoutineSubTabRoute | null) => {
      navigate(
        {
          type: 'tab',
          tab: 'routines',
          ...(subTab ? { routineSubTab: subTab } : {}),
        },
        { replace: true }
      );
    },
    [navigate]
  );

  const closeDuaChapter = useCallback(() => {
    if (inAppNavDepthRef.current > 0) {
      window.history.back();
      return;
    }
    navigate(
      { type: 'tab', tab: 'duas', duaChapterId: null },
      { replace: true, restoreScroll: true }
    );
  }, [navigate]);

  const openSettings = useCallback(() => {
    navigate({ type: 'settings' });
  }, [navigate]);

  const openRamadanSchedule = useCallback(() => {
    navigate({ type: 'ramadan' });
  }, [navigate]);

  const openPrayerTimes = useCallback(() => {
    navigate({ type: 'prayers' });
  }, [navigate]);

  const openNamazGuide = useCallback(
    (options?: {
      tab?: NamazGuideTab;
      stepId?: NamazStepId;
      prayerId?: NamazSpecialPrayerId;
      ruling?: NamazRulingCategory;
      replace?: boolean;
    }) => {
      navigate(
        {
          type: 'namazGuide',
          ...(options?.tab ? { tab: options.tab } : {}),
          ...(options?.stepId ? { stepId: options.stepId } : {}),
          ...(options?.prayerId ? { prayerId: options.prayerId } : {}),
          ...(options?.ruling ? { ruling: options.ruling } : {}),
        },
        options?.replace ? { replace: true } : undefined
      );
    },
    [navigate]
  );

  const openTazkiyah = useCallback(
    (options?: {
      tab?: TazkiyahTabRoute;
      focusItemId?: string;
      replace?: boolean;
    }) => {
      navigate(
        {
          type: 'tazkiyah',
          ...(options?.tab ? { tab: options.tab } : {}),
          ...(options?.focusItemId ? { focusItemId: options.focusItemId } : {}),
        },
        options?.replace ? { replace: true } : undefined
      );
    },
    [navigate]
  );

  const openAsmaSheet = useCallback((asmaId: string) => {
    if (!ASMA_MAP[asmaId]) return;
    const curState =
      typeof window !== 'undefined' &&
      window.history.state &&
      typeof window.history.state === 'object'
        ? (window.history.state as Record<string, unknown>)
        : null;
    if (curState?.sukoonSearchOverlay) {
      window.history.back();
      window.setTimeout(() => setAsmaSheetId(asmaId), 0);
      return;
    }
    setAsmaSheetId(asmaId);
  }, []);

  const openAsma = useCallback(
    (options?: {
      tab?: AsmaTabRoute;
      focusId?: string;
      replace?: boolean;
    }) => {
      if (options?.focusId && !options.tab && !options.replace) {
        openAsmaSheet(options.focusId);
        return;
      }
      navigate(
        {
          type: 'asma',
          ...(options?.tab ? { tab: options.tab } : {}),
          ...(options?.focusId ? { focusId: options.focusId } : {}),
        },
        options?.replace ? { replace: true } : undefined
      );
    },
    [navigate, openAsmaSheet]
  );

  const closeSubView = useCallback(() => {
    if (inAppNavDepthRef.current > 0) {
      window.history.back();
      return;
    }
    const base = lastBaseRouteRef.current;
    if (base && base.type === 'tab') {
      navigate(base, { replace: true, restoreScroll: true });
    } else {
      navigate({ type: 'tab', tab: 'home' }, { replace: true, restoreScroll: true });
    }
  }, [navigate]);

  const openRoutineDetails = useCallback(
    (routine: Routine) => {
      navigate({ type: 'routineDetail', routineId: routine.id });
    },
    [navigate]
  );

  const closeRoutineDetails = useCallback(() => {
    if (inAppNavDepthRef.current > 0) {
      window.history.back();
      return;
    }
    const base = lastBaseRouteRef.current;
    if (base && base.type === 'tab' && (base.tab === 'home' || base.tab === 'routines')) {
      navigate(base, { replace: true, restoreScroll: true });
    } else {
      navigate({ type: 'tab', tab: 'routines' }, { replace: true, restoreScroll: true });
    }
  }, [navigate]);

  const closeReader = useCallback(() => {
    if (inAppNavDepthRef.current > 0) {
      window.history.back();
      return;
    }
    if (route.type === 'routineRead') {
      navigate(
        { type: 'routineDetail', routineId: route.routineId },
        { replace: true, restoreScroll: true }
      );
      return;
    }
    if (route.type === 'duaQuran') {
      navigate(
        { type: 'dua', duaId: route.duaId },
        { replace: true, restoreScroll: true }
      );
      return;
    }
    if (route.type === 'dua' && isCustomDuaId(route.duaId)) {
      navigate(
        {
          type: 'tab',
          tab: 'duas',
          duaChapterId: null,
          duaSubTab: 'custom',
        },
        { replace: true, restoreScroll: true }
      );
      return;
    }
    const returnTarget = readerReturnRouteRef.current;
    if (
      returnTarget &&
      (returnTarget.type === 'asma' ||
        returnTarget.type === 'tazkiyah' ||
        returnTarget.type === 'namazGuide' ||
        returnTarget.type === 'dua')
    ) {
      navigate(returnTarget, { replace: true, restoreScroll: true });
      return;
    }
    const prev = lastBaseRouteRef.current;
    if (prev && !isReaderRoute(prev)) {
      if (route.type === 'dua' && prev.type === 'tab' && prev.tab === 'home') {
        navigate(prev, { replace: true, restoreScroll: true });
        return;
      }
      if (
        prev.type === 'tab' &&
        (prev.tab === 'home' || prev.tab === 'surahs' || prev.tab === 'duas')
      ) {
        navigate(prev, { replace: true, restoreScroll: true });
        return;
      }
    }
    if (route.type === 'dua') {
      const dua = DUA_MAP[route.duaId];
      navigate(
        {
          type: 'tab',
          tab: 'duas',
          duaChapterId: dua?.chapterId ?? null,
        },
        { replace: true, restoreScroll: true }
      );
    } else {
      navigate({ type: 'tab', tab: 'surahs' }, { replace: true, restoreScroll: true });
    }
  }, [route, DUA_MAP, navigate]);

  const handleOpenSurah = useCallback(
    (surahId: number, initialAyah = 1, initialPage?: number) => {
      navigate({ type: 'surah', surahId, initialAyah, initialPage });
    },
    [navigate]
  );

  const handleOpenPage = useCallback(
    (pageNumber: number) => {
      navigate({ type: 'page', pageNumber });
    },
    [navigate]
  );

  const handleOpenDua = useCallback(
    (dua: DuaItem) => {
      navigate({ type: 'dua', duaId: dua.id });
    },
    [navigate]
  );

  const handleStartRoutineItem = useCallback(
    (routine: Routine, itemIndex: number, progress?: RoutineProgress) => {
      const items = getRoutineItems(routine);
      const item = items[itemIndex];
      if (!item) return;

      const completedSet = new Set(getCompletedItemIndexes(routine, progress));
      let ayah: number | undefined;
      if (
        item.kind === 'surah' &&
        progress &&
        progress.lastReadItemIndex === itemIndex &&
        !completedSet.has(itemIndex) &&
        progress.lastReadAyah > 0
      ) {
        ayah = Math.min(Math.max(progress.lastReadAyah, item.startAyah), item.endAyah);
      }

      navigate({
        type: 'routineRead',
        routineId: routine.id,
        itemIndex,
        ayah,
      });
    },
    [navigate]
  );

  const handleAdvanceRoutineItem = useCallback(
    (routine: Routine, nextIndex: number) => {
      const items = getRoutineItems(routine);
      if (!items[nextIndex]) {
        navigate(
          { type: 'routineDetail', routineId: routine.id },
          { replace: true }
        );
        return;
      }
      navigate(
        { type: 'routineRead', routineId: routine.id, itemIndex: nextIndex },
        { replace: true }
      );
    },
    [navigate]
  );

  const handleUpdateSettings = useCallback(
    async (patch: Partial<Settings>) => {
      const current = (await db.settings.get('app')) ?? DEFAULT_SETTINGS;
      await db.settings.put({
        ...DEFAULT_SETTINGS,
        ...current,
        ...patch,
        key: 'app',
        userModifiedAt: Date.now(),
      });
    },
    []
  );

  const handleToggleDuaBookmark = useCallback(
    async (duaId: string) => {
      const current = settings.bookmarkedDuaIds ?? [];
      const exists = current.includes(duaId);
      const next = exists
        ? current.filter((id) => id !== duaId)
        : [...current, duaId];
      await handleUpdateSettings({ bookmarkedDuaIds: next });
      toast.success(
        exists ? 'সংরক্ষিত দুআ থেকে সরানো হয়েছে' : 'দুআ সংরক্ষণ করা হয়েছে'
      );
    },
    [settings.bookmarkedDuaIds, handleUpdateSettings, toast]
  );

  const handleToggleTazkiyahBookmark = useCallback(
    async (itemId: string) => {
      const current = settings.bookmarkedTazkiyahIds ?? [];
      const exists = current.includes(itemId);
      const next = exists
        ? current.filter((id) => id !== itemId)
        : [...current, itemId];
      await handleUpdateSettings({ bookmarkedTazkiyahIds: next });
      toast.success(
        exists
          ? 'সংরক্ষিত আত্মশুদ্ধি তালিকা থেকে সরানো হয়েছে'
          : 'আত্মশুদ্ধি তালিকায় সংরক্ষণ করা হয়েছে'
      );
    },
    [settings.bookmarkedTazkiyahIds, handleUpdateSettings, toast]
  );

  const handleToggleAsmaBookmark = useCallback(
    async (asmaId: string) => {
      const prev = settings.bookmarkedAsmaIds ?? [];
      const exists = prev.includes(asmaId);
      const next = exists
        ? prev.filter((id) => id !== asmaId)
        : [...prev, asmaId];
      await handleUpdateSettings({ bookmarkedAsmaIds: next });
      toast.showToast(
        exists
          ? 'সংরক্ষিত নাম থেকে সরানো হয়েছে'
          : 'নামটি সংরক্ষণ করা হয়েছে',
        {
          variant: 'success',
          durationMs: 5000,
          action: {
            label: 'ফিরিয়ে আনুন',
            onClick: () => {
              void handleUpdateSettings({ bookmarkedAsmaIds: prev });
            },
          },
        }
      );
    },
    [settings.bookmarkedAsmaIds, handleUpdateSettings, toast]
  );

  const handleToggleAsmaMemorized = useCallback(
    async (asmaId: string) => {
      const prev = settings.memorizedAsmaIds ?? [];
      const exists = prev.includes(asmaId);
      const next = exists
        ? prev.filter((id) => id !== asmaId)
        : [...prev, asmaId];
      await handleUpdateSettings({ memorizedAsmaIds: next });
      toast.showToast(
        exists
          ? 'মুখস্থ তালিকা থেকে সরানো হয়েছে'
          : 'মুখস্থ হিসেবে চিহ্নিত হয়েছে',
        {
          variant: 'success',
          durationMs: 5000,
          action: {
            label: 'ফিরিয়ে আনুন',
            onClick: () => {
              void handleUpdateSettings({ memorizedAsmaIds: prev });
            },
          },
        }
      );
    },
    [settings.memorizedAsmaIds, handleUpdateSettings, toast]
  );

  const handleDismissFeaturedCard = useCallback(
    async (cardId: string) => {
      const current = settings.dismissedFeaturedCardIds ?? [];
      if (current.includes(cardId)) return;
      await handleUpdateSettings({
        dismissedFeaturedCardIds: [...current, cardId],
      });
    },
    [settings.dismissedFeaturedCardIds, handleUpdateSettings]
  );

  if (!dbReady || (route.type === 'routineRead' && activeRouteRoutine === undefined)) {
    return <SplashScreen />;
  }

  if (route.type === 'admin') {
    return (
      <RouteErrorBoundary
        resetKey={currentRoutePath}
        onGoHome={() => navigate({ type: 'tab', tab: 'home' }, { replace: true })}
      >
        <Suspense fallback={<SplashScreen />}>
          <LazyAdminPanelView
            section={route.section}
            onNavigateSection={(section) =>
              navigate({ type: 'admin', section })
            }
            onExitAdmin={() => navigate({ type: 'tab', tab: 'home' })}
          />
        </Suspense>
      </RouteErrorBoundary>
    );
  }

  const activeTab: AppTab = route.type === 'tab' ? route.tab : 'home';

  const globalOverlays = (
    <>
      <AppMenuDrawer
        open={menuOpen}
        activeTab={activeTab}
        onClose={() => setMenuOpen(false)}
        onSelectProfile={() => {
          navigate({ type: 'tab', tab: 'profile' });
        }}
        onSelectNamazGuide={() => {
          navigate({ type: 'namazGuide' });
        }}
        onSelectTazkiyah={() => {
          navigate({ type: 'tazkiyah' });
        }}
        onSelectAsma={() => {
          navigate({ type: 'asma' });
        }}
        onSelectQaza={() => {
          navigate({ type: 'qaza' });
        }}
        onSelectSettings={() => {
          navigate({ type: 'settings' });
        }}
      />
      <GlobalSearchOverlay
        open={searchOpen}
        bookmarkedDuaIds={settings.bookmarkedDuaIds ?? []}
        isJummah={clock.isJummah}
        waqtSurahId={clock.waqtSuggestion.surahId}
        waqtLabel={`${clock.waqtSuggestion.contextLabelBn} • ${clock.waqtSuggestion.hintBn}`}
        onClose={() => setSearchOpen(false)}
        onOpenSurah={handleOpenSurah}
        onOpenPage={handleOpenPage}
        onOpenDua={handleOpenDua}
        onOpenDuaChapter={(chapterId) =>
          navigate({ type: 'tab', tab: 'duas', duaChapterId: chapterId })
        }
        onOpenSavedDuas={() => {
          navigate({
            type: 'tab',
            tab: 'duas',
            duaChapterId: null,
            duaSubTab: 'saved',
          });
        }}
        onOpenRoutineDetails={openRoutineDetails}
        onOpenStats={openStats}
        onOpenFastingSchedule={openRamadanSchedule}
        onOpenNamazGuide={() => openNamazGuide()}
        onOpenNamazAllPrayers={() => openNamazGuide({ tab: 'prayers' })}
        onOpenNamazPrayer={(prayerId) =>
          openNamazGuide({ tab: 'prayers', prayerId })
        }
        onOpenNamazRulings={() => openNamazGuide({ tab: 'rulings' })}
        onOpenTazkiyah={openTazkiyah}
        onOpenAsma={openAsma}
        onOpenQaza={() => navigate({ type: 'qaza' })}
        onOpenSettings={openSettings}
        onOpenRoutinesTab={() => navigate({ type: 'tab', tab: 'routines' })}
      />
      <AsmaDetailSheet
        name={asmaSheetId ? ASMA_MAP[asmaSheetId] ?? null : null}
        onClose={() => setAsmaSheetId(null)}
        onSelectName={(next) => setAsmaSheetId(next.id)}
        bookmarkedIds={settings.bookmarkedAsmaIds ?? []}
        memorizedIds={settings.memorizedAsmaIds ?? []}
        onToggleBookmark={handleToggleAsmaBookmark}
        onToggleMemorized={handleToggleAsmaMemorized}
        onOpenSurah={handleOpenSurah}
        onOpenAllNames={
          route.type !== 'asma'
            ? () => navigate({ type: 'asma' })
            : undefined
        }
      />
      <AccountSwitchModal />
    </>
  );

  const renderPrimaryView = (): ReactNode => {
    if (route.type === 'dua') {
    const dua = isCustomDuaId(route.duaId)
      ? CUSTOM_DUA_MAP[route.duaId]
      : DUA_MAP[route.duaId];
    if (dua) {
      return (
        <>
          <DuaReaderView
            key={`dua-${dua.id}-free`}
            dua={dua}
            settings={settings}
            onClose={closeReader}
            onDeletedCustomDua={() =>
              navigate(
                {
                  type: 'tab',
                  tab: 'duas',
                  duaChapterId: null,
                  duaSubTab: 'custom',
                },
                { replace: true, restoreScroll: true }
              )
            }
            onUpdateSettings={handleUpdateSettings}
            onSelectDuaInChapter={(nextDua) =>
              navigate({ type: 'dua', duaId: nextDua.id }, { replace: true })
            }
            onOpenQuranRef={(surahId, startAyah) =>
              navigate({ type: 'surah', surahId, initialAyah: startAyah })
            }
            onOpenDuaQuran={(duaId) =>
              navigate({ type: 'duaQuran', duaId, segment: 0 })
            }
          />
          
        </>
      );
    }
  }

  if (route.type === 'duaQuran') {
    const dua = DUA_MAP[route.duaId];
    const segments = getDuaQuranSegments(dua);
    if (dua && segments.length > 0) {
      const segIdx = Math.min(Math.max(route.segment, 0), segments.length - 1);
      const activeSeg = segments[segIdx];
      return (
        <>
          <ReaderView
            key={`dua-quran-${dua.id}`}
            surahId={activeSeg.surahId}
            initialAyah={activeSeg.startAyah}
            settings={settings}
            onClose={closeReader}
            onSelectSurah={(surahId, initialAyah = 1) =>
              navigate({ type: 'surah', surahId, initialAyah })
            }
            onUpdateSettings={handleUpdateSettings}
            duaPassage={{
              dua,
              segments,
              segmentIndex: segIdx,
              targetCount: Math.max(1, dua.repeatCount ?? 1),
              onSelectSegment: (nextSeg) =>
                navigate(
                  { type: 'duaQuran', duaId: dua.id, segment: nextSeg },
                  { replace: true }
                ),
              onOpenFullSurah: () =>
                navigate({
                  type: 'surah',
                  surahId: activeSeg.surahId,
                  initialAyah: activeSeg.startAyah,
                }),
              onFinished: closeReader,
            }}
          />
          
        </>
      );
    }
  }

  if (route.type === 'page') {
    return (
      <>
        <PageReaderView
          key={`page-${route.pageNumber}`}
          pageNumber={route.pageNumber}
          settings={settings}
          onClose={closeReader}
          onSelectPage={(pageNumber) =>
            navigate({ type: 'page', pageNumber }, { replace: true })
          }
          onOpenSurah={(surahId, initialAyah = 1) =>
            navigate({ type: 'surah', surahId, initialAyah })
          }
          onUpdateSettings={handleUpdateSettings}
        />
        
      </>
    );
  }

  if (route.type === 'surah') {
    return (
      <>
        <ReaderView
          key={`${route.surahId}-free`}
          surahId={route.surahId}
          initialAyah={route.initialAyah}
          initialPage={route.initialPage}
          settings={settings}
          onClose={closeReader}
          onSelectSurah={(surahId, initialAyah = 1) =>
            navigate({ type: 'surah', surahId, initialAyah }, { replace: true })
          }
          onUpdateSettings={handleUpdateSettings}
        />
        
      </>
    );
  }

  if (route.type === 'routineRead' && activeRouteRoutine) {
    const items = getRoutineItems(activeRouteRoutine);
    const activeItem = items[route.itemIndex];
    if (activeItem) {
      if (activeItem.kind === 'dua') {
        const dua = isCustomDuaId(activeItem.duaId)
          ? CUSTOM_DUA_MAP[activeItem.duaId]
          : DUA_MAP[activeItem.duaId];
        if (dua) {
          const segments = getDuaQuranSegments(dua);
          if (segments.length > 0) {
            const segIdx = Math.min(
              Math.max(route.segment ?? 0, 0),
              segments.length - 1
            );
            const activeSeg = segments[segIdx];
            return (
              <>
                <ReaderView
                  key={`dua-quran-${dua.id}-${activeRouteRoutine.id}-${route.itemIndex}`}
                  surahId={activeSeg.surahId}
                  initialAyah={activeSeg.startAyah}
                  routine={activeRouteRoutine}
                  routineItemIndex={route.itemIndex}
                  settings={settings}
                  onClose={closeReader}
                  onSelectSurah={(surahId, initialAyah = 1) =>
                    navigate({ type: 'surah', surahId, initialAyah })
                  }
                  onAdvanceRoutineItem={(nextIdx) =>
                    handleAdvanceRoutineItem(activeRouteRoutine, nextIdx)
                  }
                  onUpdateSettings={handleUpdateSettings}
                  duaPassage={{
                    dua,
                    segments,
                    segmentIndex: segIdx,
                    targetCount: Math.max(
                      1,
                      activeItem.targetCount ?? dua.repeatCount ?? 1
                    ),
                    onSelectSegment: (nextSeg) =>
                      navigate(
                        {
                          type: 'routineRead',
                          routineId: activeRouteRoutine.id,
                          itemIndex: route.itemIndex,
                          segment: nextSeg > 0 ? nextSeg : undefined,
                        },
                        { replace: true }
                      ),
                    onFinished: closeReader,
                  }}
                />
                
              </>
            );
          }
          return (
            <>
              <DuaReaderView
                key={`dua-${dua.id}-${activeRouteRoutine.id}-${route.itemIndex}`}
                dua={dua}
                settings={settings}
                routine={activeRouteRoutine}
                routineItemIndex={route.itemIndex}
                routineTargetCount={activeItem.targetCount}
                onClose={closeReader}
                onUpdateSettings={handleUpdateSettings}
                onSelectDuaInChapter={(nextDua) =>
                  navigate({ type: 'dua', duaId: nextDua.id })
                }
                onAdvanceRoutineItem={(nextIdx) =>
                  handleAdvanceRoutineItem(activeRouteRoutine, nextIdx)
                }
                onOpenQuranRef={(surahId, startAyah) =>
                  navigate({ type: 'surah', surahId, initialAyah: startAyah })
                }
              />
              
            </>
          );
        }
      } else if (activeItem.kind === 'surah') {
        const initialAyah =
          route.ayah !== undefined
            ? Math.min(
                Math.max(route.ayah, activeItem.startAyah),
                activeItem.endAyah
              )
            : activeItem.startAyah;
        return (
          <>
            <ReaderView
              key={`${activeItem.surahId}-${activeRouteRoutine.id}-${route.itemIndex}`}
              surahId={activeItem.surahId}
              initialAyah={initialAyah}
              routine={activeRouteRoutine}
              routineItemIndex={route.itemIndex}
              settings={settings}
              onClose={closeReader}
              onSelectSurah={(surahId, nextStartAyah = 1, nextItemIndex) => {
                if (nextItemIndex !== undefined) {
                  navigate(
                    {
                      type: 'routineRead',
                      routineId: activeRouteRoutine.id,
                      itemIndex: nextItemIndex,
                      ayah: nextStartAyah > 1 ? nextStartAyah : undefined,
                    },
                    { replace: true }
                  );
                } else {
                  navigate({
                    type: 'surah',
                    surahId,
                    initialAyah: nextStartAyah,
                  });
                }
              }}
              onAdvanceRoutineItem={(nextIdx) =>
                handleAdvanceRoutineItem(activeRouteRoutine, nextIdx)
              }
              onUpdateSettings={handleUpdateSettings}
            />
            
          </>
        );
      }
    }
  }

  if (route.type === 'ramadan') {
    return (
      <>
        <FastingScheduleView settings={settings} onBack={closeSubView} />
        
      </>
    );
  }

  if (route.type === 'prayers') {
    return (
      <>
        <PrayerTimesView
          settings={settings}
          onBack={closeSubView}
          onOpenSettings={openSettings}
        />
        
      </>
    );
  }

  if (route.type === 'qaza') {
    return (
      <>
        <QazaView
          settings={settings}
          onBack={closeSubView}
          onOpenQazaRoutine={() => {
            const base = lastBaseRouteRef.current;
            if (
              inAppNavDepthRef.current > 0 &&
              base?.type === 'tab' &&
              base.tab === 'routines' &&
              base.routineSubTab === 'qaza'
            ) {
              window.history.back();
              return;
            }
            navigate({ type: 'tab', tab: 'routines', routineSubTab: 'qaza' });
          }}
        />
        
      </>
    );
  }

  if (route.type === 'namazGuide') {
    return (
      <>
        <NamazGuideView
          initialTab={route.tab}
          initialStepId={route.stepId}
          initialPrayerId={route.prayerId}
          initialRuling={route.ruling}
          settings={settings}
          onChangeRoute={(next) =>
            navigate(
              {
                type: 'namazGuide',
                tab: next.tab,
                ...(next.stepId ? { stepId: next.stepId } : {}),
                ...(next.prayerId ? { prayerId: next.prayerId } : {}),
                ...(next.ruling ? { ruling: next.ruling } : {}),
              },
              { replace: !next.push }
            )
          }
          onBackFromPrayer={() => {
            if (inAppNavDepthRef.current > 0) {
              window.history.back();
              return;
            }
            navigate({ type: 'namazGuide', tab: 'prayers' }, { replace: true });
          }}
          onOpenSurah={handleOpenSurah}
          onOpenAfterSalahChapter={() =>
            navigate({ type: 'tab', tab: 'duas', duaChapterId: 13 })
          }
          onOpenQaza={() => navigate({ type: 'qaza' })}
          onBack={closeSubView}
        />
        
      </>
    );
  }

  if (route.type === 'tazkiyah') {
    return (
      <>
        <TazkiyahView
          initialTab={route.tab}
          focusItemId={route.focusItemId}
          bookmarkedIds={settings.bookmarkedTazkiyahIds ?? []}
          onToggleBookmark={handleToggleTazkiyahBookmark}
          onChangeTab={(tab) =>
            navigate({ type: 'tazkiyah', tab }, { replace: true })
          }
          onBack={closeSubView}
        />
        
      </>
    );
  }

  if (route.type === 'asma') {
    return (
      <>
        <AsmaUlHusnaView
          initialTab={route.tab}
          focusId={route.focusId}
          bookmarkedIds={settings.bookmarkedAsmaIds ?? []}
          memorizedIds={settings.memorizedAsmaIds ?? []}
          onToggleBookmark={handleToggleAsmaBookmark}
          onToggleMemorized={handleToggleAsmaMemorized}
          onChangeTab={(tab) =>
            navigate({ type: 'asma', tab }, { replace: true })
          }
          onSelectItem={(asmaId) =>
            navigate(
              {
                type: 'asma',
                ...(route.tab ? { tab: route.tab } : {}),
                ...(asmaId ? { focusId: asmaId } : {}),
              },
              { replace: true }
            )
          }
          onOpenSurah={handleOpenSurah}
          onBack={closeSubView}
        />
        
      </>
    );
  }

  if (route.type === 'settings') {
    return (
      <>
        <SettingsView
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          onOpenFastingSchedule={() => navigate({ type: 'ramadan' })}
          onBack={closeSubView}
        />
        
      </>
    );
  }

  if (route.type === 'routineDetail') {
    return (
      <>
        <RoutineDetailView
          key={route.routineId}
          routineId={route.routineId}
          settings={settings}
          onBack={closeRoutineDetails}
          onStartItem={handleStartRoutineItem}
          onOpenQaza={() => navigate({ type: 'qaza' })}
        />
        
      </>
    );
  }

  const activeSurahSubTab =
    route.type === 'tab' && route.tab === 'surahs'
      ? route.surahSubTab ?? null
      : null;
  const activeSurahTag =
    route.type === 'tab' && route.tab === 'surahs'
      ? route.surahTag ?? null
      : null;
  const activeDuaChapterId =
    route.type === 'tab' && route.tab === 'duas'
      ? route.duaChapterId ?? null
      : null;
  const activeDuaSubTab =
    route.type === 'tab' && route.tab === 'duas'
      ? route.duaSubTab ?? null
      : null;
  const activeRoutineSubTab =
    route.type === 'tab' && route.tab === 'routines'
      ? route.routineSubTab ?? null
      : null;

  return (
    <div className="min-h-dvh paper-frame">
      {activeTab === 'home' && (
        <HomeView
          settings={settings}
          menuOpen={menuOpen}
          onOpenMenu={() => setMenuOpen(true)}
          onOpenSearch={() => setSearchOpen(true)}
          onOpenSettings={openSettings}
          onOpenSurah={handleOpenSurah}
          onOpenDua={handleOpenDua}
          onOpenRoutineTemplate={(templateId) => {
            setHighlightTemplateId(templateId);
            navigate({
              type: 'tab',
              tab: 'routines',
              routineSubTab: 'suggested',
            });
          }}
          onDismissFeaturedCard={handleDismissFeaturedCard}
          onOpenRoutineDetails={openRoutineDetails}
          onOpenStats={openStats}
          onOpenFastingSchedule={openRamadanSchedule}
          onOpenPrayerTimes={openPrayerTimes}
          onOpenNamazGuide={() => openNamazGuide()}
          onOpenTazkiyah={openTazkiyah}
          onOpenAsma={openAsma}
          onOpenQazaSetup={() => navigate({ type: 'qaza' })}
          onOpenQazaRoutine={() =>
            navigate({ type: 'tab', tab: 'routines', routineSubTab: 'qaza' })
          }
          onGoToRoutines={() => {
            setOpenCreateRoutine(true);
            navigate({ type: 'tab', tab: 'routines' });
          }}
          onGoToSurahs={() => navigate({ type: 'tab', tab: 'surahs' })}
        />
      )}
      {activeTab === 'surahs' && (
        <SurahListView
          settings={settings}
          menuOpen={menuOpen}
          onOpenMenu={() => setMenuOpen(true)}
          activeSubTab={activeSurahSubTab}
          selectedTag={activeSurahTag}
          onChangeSubTab={handleChangeSurahSubTab}
          onChangeTag={handleChangeSurahTag}
          onOpenSurah={handleOpenSurah}
          onOpenPage={handleOpenPage}
        />
      )}
      {activeTab === 'duas' && (
        <DuasView
          settings={settings}
          selectedChapterId={activeDuaChapterId}
          activeSubTab={activeDuaSubTab}
          onChangeSubTab={handleChangeDuaSubTab}
          menuOpen={menuOpen}
          onOpenMenu={() => setMenuOpen(true)}
          onSelectChapter={(chapterId) =>
            navigate(
              { type: 'tab', tab: 'duas', duaChapterId: chapterId },
              { restoreScroll: chapterId === null }
            )
          }
          onBackFromChapter={closeDuaChapter}
          onOpenDua={handleOpenDua}
          onOpenSurah={handleOpenSurah}
          onOpenNamazGuide={() => openNamazGuide()}
          onToggleBookmark={handleToggleDuaBookmark}
        />
      )}
      <Suspense fallback={<div className="min-h-dvh paper-frame" />}>
        {activeTab === 'routines' && (
          <RoutinesView
            settings={settings}
            menuOpen={menuOpen}
            onOpenMenu={() => setMenuOpen(true)}
            onOpenRoutineDetails={openRoutineDetails}
            onOpenQaza={() => navigate({ type: 'qaza' })}
            activeSubTab={activeRoutineSubTab}
            onChangeSubTab={handleChangeRoutineSubTab}
            shouldOpenCreate={openCreateRoutine}
            onHandledCreate={() => setOpenCreateRoutine(false)}
            highlightTemplateId={highlightTemplateId}
            onClearHighlightTemplate={() => setHighlightTemplateId(null)}
          />
        )}
        {activeTab === 'profile' && (
          <ProfileView
            settings={settings}
            menuOpen={menuOpen}
            onOpenMenu={() => setMenuOpen(true)}
            onUpdateSettings={handleUpdateSettings}
            onOpenFastingSchedule={openRamadanSchedule}
            onOpenQaza={() => navigate({ type: 'qaza' })}
            onStartReading={() => handleTabChange('surahs')}
          />
        )}
      </Suspense>

      {!hidesBottomNav(route) && (
        <BottomNav activeTab={activeTab} onChange={handleTabChange} />
      )}

      {dbReady && <PwaInstallPrompt hasBottomNav={!hidesBottomNav(route)} />}
    </div>
  );
  };

  return (
    <>
      <RouteErrorBoundary
        resetKey={currentRoutePath}
        onGoHome={() => navigate({ type: 'tab', tab: 'home' }, { replace: true })}
      >
        <Suspense fallback={<div className="min-h-dvh paper-frame" />}>
          {renderPrimaryView()}
        </Suspense>
      </RouteErrorBoundary>
      {globalOverlays}
    </>
  );
}

export default App;
