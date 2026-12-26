import { afterEach, describe, expect, it } from 'vitest';
import {
  buildPath,
  getRouteTitle,
  hidesBottomNav,
  isReaderRoute,
  parseRoute,
} from '../../router';
import { setCatalogRemoteData } from '../../services/catalogSnapshot';
import { setCustomDuasSnapshot } from '../../services/customDuaSnapshot';

afterEach(() => {
  setCustomDuasSnapshot([]);
});

describe('router profile & legacy URL handling', () => {
  it('parses /profile and legacy /stats to the profile tab', () => {
    expect(parseRoute('/profile', '')).toEqual({ type: 'tab', tab: 'profile' });
    expect(parseRoute('/stats', '')).toEqual({ type: 'tab', tab: 'profile' });
    expect(buildPath({ type: 'tab', tab: 'profile' })).toBe('/profile');
  });

  it('parses and builds /settings as a dedicated settings route', () => {
    expect(parseRoute('/settings', '')).toEqual({ type: 'settings' });
    expect(buildPath({ type: 'settings' })).toBe('/settings');
    expect(hidesBottomNav({ type: 'settings' })).toBe(true);
  });

  it('parses and builds /prayers as a dedicated prayer times route', () => {
    expect(parseRoute('/prayers', '')).toEqual({ type: 'prayers' });
    expect(buildPath({ type: 'prayers' })).toBe('/prayers');
    expect(hidesBottomNav({ type: 'prayers' })).toBe(true);
  });

  it('shows bottom nav on profile tab and hides it on ramadan schedule and admin panel', () => {
    expect(hidesBottomNav({ type: 'tab', tab: 'profile' })).toBe(false);
    expect(hidesBottomNav({ type: 'ramadan' })).toBe(true);
    expect(hidesBottomNav({ type: 'admin', section: 'overview' })).toBe(true);
    expect(hidesBottomNav({ type: 'admin', section: 'duas' })).toBe(true);
  });

  it('parses and builds /admin and section subroutes cleanly', () => {
    expect(parseRoute('/admin', '')).toEqual({ type: 'admin', section: 'overview' });
    expect(parseRoute('/admin/overview', '')).toEqual({ type: 'admin', section: 'overview' });
    expect(parseRoute('/admin/duas', '')).toEqual({ type: 'admin', section: 'duas' });
    expect(parseRoute('/admin/chapters', '')).toEqual({ type: 'admin', section: 'chapters' });
    expect(parseRoute('/admin/routines', '')).toEqual({ type: 'admin', section: 'routines' });
    expect(parseRoute('/admin/surahs', '')).toEqual({ type: 'admin', section: 'surahs' });
    expect(parseRoute('/admin/spotlight', '')).toEqual({ type: 'admin', section: 'featured' });
    expect(parseRoute('/admin/featured', '')).toEqual({ type: 'admin', section: 'featured' });
    expect(parseRoute('/admin/unknown', '')).toEqual({ type: 'admin', section: 'overview' });

    expect(buildPath({ type: 'admin', section: 'overview' })).toBe('/admin');
    expect(buildPath({ type: 'admin', section: 'duas' })).toBe('/admin/duas');
    expect(buildPath({ type: 'admin', section: 'chapters' })).toBe('/admin/chapters');
    expect(buildPath({ type: 'admin', section: 'routines' })).toBe('/admin/routines');
    expect(buildPath({ type: 'admin', section: 'surahs' })).toBe('/admin/surahs');
    expect(buildPath({ type: 'admin', section: 'featured' })).toBe('/admin/spotlight');
  });

  it('parses and builds /duas/custom and /dua/custom-dua-* routes while keeping BottomNav visible on /duas/custom', () => {
    const customTabRoute = parseRoute('/duas/custom', '');
    expect(customTabRoute).toEqual({
      type: 'tab',
      tab: 'duas',
      duaChapterId: null,
      duaSubTab: 'custom',
    });
    expect(buildPath(customTabRoute)).toBe('/duas/custom');
    expect(hidesBottomNav(customTabRoute)).toBe(false);

    setCustomDuasSnapshot([
      {
        id: 'custom-dua-abc',
        titleBangla: 'ব্যক্তিগত দুআ',
        arabic: '',
        translationBangla: 'হে রব',
        repeatCount: 1,
        createdAt: 100,
        updatedAt: 100,
      },
    ]);

    expect(parseRoute('/dua/custom-dua-abc', '')).toEqual({
      type: 'dua',
      duaId: 'custom-dua-abc',
    });
    // Missing custom dua after hydration redirects cleanly to /duas/custom
    expect(parseRoute('/dua/custom-dua-missing', '')).toEqual({
      type: 'tab',
      tab: 'duas',
      duaChapterId: null,
      duaSubTab: 'custom',
    });
  });

  it('parses and builds the dedicated /qaza and /routines/qaza routes', () => {
    expect(parseRoute('/qaza', '')).toEqual({ type: 'qaza' });
    expect(buildPath({ type: 'qaza' })).toBe('/qaza');
    expect(parseRoute('/routines/qaza', '')).toEqual({
      type: 'tab',
      tab: 'routines',
      routineSubTab: 'qaza',
    });
    expect(
      buildPath({ type: 'tab', tab: 'routines', routineSubTab: 'qaza' })
    ).toBe('/routines/qaza');
  });

  it('parses and builds /asma with optional tab & focusId and hides BottomNav', () => {
    expect(parseRoute('/asma', '')).toEqual({ type: 'asma' });
    expect(parseRoute('/names', '')).toEqual({ type: 'asma' });
    expect(parseRoute('/asma', '?tab=memorized&item=asma-17')).toEqual({
      type: 'asma',
      tab: 'memorized',
      focusId: 'asma-17',
    });
    expect(buildPath({ type: 'asma' })).toBe('/asma');
    expect(
      buildPath({ type: 'asma', tab: 'saved', focusId: 'asma-1' })
    ).toBe('/asma?tab=saved&item=asma-1');
    expect(hidesBottomNav({ type: 'asma' })).toBe(true);
  });

  it('parses and builds /namaz-guide and /salah-guide with optional tab, stepId, and ruling and hides BottomNav', () => {
    expect(parseRoute('/namaz-guide', '')).toEqual({ type: 'namazGuide' });
    expect(parseRoute('/salah-guide', '')).toEqual({ type: 'namazGuide' });
    expect(parseRoute('/namaz-guide', '?step=qunoot')).toEqual({
      type: 'namazGuide',
      stepId: 'qunoot',
    });
    expect(parseRoute('/namaz-guide', '?step=invalid-step')).toEqual({
      type: 'namazGuide',
    });
    expect(parseRoute('/namaz-guide', '?tab=rulings')).toEqual({
      type: 'namazGuide',
      tab: 'rulings',
    });
    expect(parseRoute('/namaz-guide', '?tab=rulings&ruling=sunnah')).toEqual({
      type: 'namazGuide',
      tab: 'rulings',
      ruling: 'sunnah',
    });
    expect(parseRoute('/namaz-guide', '?ruling=wajib')).toEqual({
      type: 'namazGuide',
      tab: 'rulings',
      ruling: 'wajib',
    });
    expect(parseRoute('/namaz-guide', '?tab=invalid&ruling=unknown')).toEqual({
      type: 'namazGuide',
    });
    expect(parseRoute('/namaz-guide', '?tab=prayers')).toEqual({
      type: 'namazGuide',
      tab: 'prayers',
    });
    expect(parseRoute('/namaz-guide', '?tab=prayers&prayer=janaza')).toEqual({
      type: 'namazGuide',
      tab: 'prayers',
      prayerId: 'janaza',
    });
    expect(parseRoute('/namaz-guide', '?prayer=eid-ul-fitr')).toEqual({
      type: 'namazGuide',
      tab: 'prayers',
      prayerId: 'eid-ul-fitr',
    });
    expect(parseRoute('/namaz-guide', '?tab=prayers&prayer=unknown')).toEqual({
      type: 'namazGuide',
      tab: 'prayers',
    });
    expect(buildPath({ type: 'namazGuide' })).toBe('/namaz-guide');
    expect(buildPath({ type: 'namazGuide', stepId: 'takbir' })).toBe('/namaz-guide');
    expect(buildPath({ type: 'namazGuide', stepId: 'before-salam' })).toBe(
      '/namaz-guide?step=before-salam'
    );
    expect(buildPath({ type: 'namazGuide', tab: 'prayers' })).toBe(
      '/namaz-guide?tab=prayers'
    );
    expect(
      buildPath({ type: 'namazGuide', tab: 'prayers', prayerId: 'janaza' })
    ).toBe('/namaz-guide?tab=prayers&prayer=janaza');
    expect(buildPath({ type: 'namazGuide', tab: 'rulings' })).toBe(
      '/namaz-guide?tab=rulings'
    );
    expect(buildPath({ type: 'namazGuide', tab: 'rulings', ruling: 'farz' })).toBe(
      '/namaz-guide?tab=rulings'
    );
    expect(buildPath({ type: 'namazGuide', tab: 'rulings', ruling: 'sunnah' })).toBe(
      '/namaz-guide?tab=rulings&ruling=sunnah'
    );
    expect(hidesBottomNav({ type: 'namazGuide' })).toBe(true);
  });

  it('parses and builds /dua/:id/quran with segment param and falls back for non-Quranic duas', () => {
    expect(parseRoute('/dua/ch3-baqarah-last-2/quran', '')).toEqual({
      type: 'duaQuran',
      duaId: 'ch3-baqarah-last-2',
      segment: 0,
    });
    expect(parseRoute('/dua/ch1-three-quls/quran', '?seg=2')).toEqual({
      type: 'duaQuran',
      duaId: 'ch1-three-quls',
      segment: 1,
    });
    expect(buildPath({ type: 'duaQuran', duaId: 'ch1-three-quls', segment: 0 })).toBe(
      '/dua/ch1-three-quls/quran'
    );
    expect(buildPath({ type: 'duaQuran', duaId: 'ch1-three-quls', segment: 2 })).toBe(
      '/dua/ch1-three-quls/quran?seg=3'
    );
    expect(hidesBottomNav({ type: 'duaQuran', duaId: 'ch3-baqarah-last-2', segment: 0 })).toBe(
      true
    );

    // Non-Quranic dua falls back to /dua/:id once catalog is hydrated
    setCatalogRemoteData({
      remoteDuas: [],
      remoteChapters: [],
      remoteSurahOverrides: [],
      remoteTemplates: [],
      remoteFeaturedCards: [],
    });
    expect(parseRoute('/dua/ch3-bismika-allahumma/quran', '')).toEqual({
      type: 'dua',
      duaId: 'ch3-bismika-allahumma',
    });

    // routineRead preserves ?seg= for multi-surah Quranic duas
    expect(parseRoute('/routines/r-1/read/2', '?seg=2')).toEqual({
      type: 'routineRead',
      routineId: 'r-1',
      itemIndex: 2,
      ayah: undefined,
      segment: 1,
    });
    expect(
      buildPath({
        type: 'routineRead',
        routineId: 'r-1',
        itemIndex: 2,
        segment: 1,
      })
    ).toBe('/routines/r-1/read/2?seg=2');
  });

  it('parses and builds /page/:pageNumber for valid Quran.com pages (1–604) and hides BottomNav', () => {
    expect(parseRoute('/page/1', '')).toEqual({ type: 'page', pageNumber: 1 });
    expect(parseRoute('/page/604', '')).toEqual({ type: 'page', pageNumber: 604 });
    expect(parseRoute('/page/0', '')).toEqual({ type: 'tab', tab: 'surahs' });
    expect(parseRoute('/page/605', '')).toEqual({ type: 'tab', tab: 'surahs' });
    expect(buildPath({ type: 'page', pageNumber: 106 })).toBe('/page/106');
    expect(isReaderRoute({ type: 'page', pageNumber: 106 })).toBe(true);
    expect(hidesBottomNav({ type: 'page', pageNumber: 106 })).toBe(true);
  });

  it('produces Bangla document titles for routes via getRouteTitle', () => {
    expect(getRouteTitle({ type: 'tab', tab: 'home' })).toContain('সুকূন');
    expect(getRouteTitle({ type: 'tab', tab: 'surahs' })).toBe('সূরা সমূহ — সুকূন');
    expect(getRouteTitle({ type: 'tab', tab: 'surahs', surahSubTab: 'juz' })).toBe(
      'পারা সমূহ — সুকূন'
    );
    expect(getRouteTitle({ type: 'tab', tab: 'surahs', surahSubTab: 'page' })).toBe(
      'পৃষ্ঠা সমূহ — সুকূন'
    );
    expect(getRouteTitle({ type: 'tab', tab: 'duas', duaSubTab: 'all' })).toBe(
      'সব দুআ — সুকূন'
    );
    expect(getRouteTitle({ type: 'tab', tab: 'duas', duaSubTab: 'saved' })).toBe(
      'সংরক্ষিত দুআ — সুকূন'
    );
    expect(getRouteTitle({ type: 'tab', tab: 'duas', duaSubTab: 'custom' })).toBe(
      'নিজস্ব দুআ — সুকূন'
    );
    expect(
      getRouteTitle({ type: 'tab', tab: 'routines', routineSubTab: 'suggested' })
    ).toBe('সাজেস্টেড রুটিন — সুকূন');
    expect(getRouteTitle({ type: 'tab', tab: 'routines', routineSubTab: 'qaza' })).toBe(
      'কাজা রুটিন — সুকূন'
    );
    expect(getRouteTitle({ type: 'surah', surahId: 1, initialAyah: 1 })).toContain(
      'সুকূন'
    );
    expect(getRouteTitle({ type: 'page', pageNumber: 106 })).toBe(
      'পৃষ্ঠা ১০৬ — সুকূন'
    );
    expect(getRouteTitle({ type: 'namazGuide' })).toBe('নামাজ গাইড — সুকূন');
    expect(getRouteTitle({ type: 'tazkiyah' })).toBe('আত্মশুদ্ধি — সুকূন');
    expect(getRouteTitle({ type: 'asma' })).toBe('আসমাউল হুসনা — সুকূন');
    expect(getRouteTitle({ type: 'qaza' })).toBe('কাজা নামাজ — সুকূন');
    expect(getRouteTitle({ type: 'settings' })).toBe('সেটিংস — সুকূন');
    expect(getRouteTitle({ type: 'admin', section: 'overview' })).toBe(
      'সুকূন স্টুডিও'
    );
  });

  it('preserves sub-tabs and filters in URL for Duas, Surahs, and Routines', () => {
    expect(parseRoute('/duas/saved', '')).toEqual({
      type: 'tab',
      tab: 'duas',
      duaChapterId: null,
      duaSubTab: 'saved',
    });
    expect(parseRoute('/duas/all', '')).toEqual({
      type: 'tab',
      tab: 'duas',
      duaChapterId: null,
      duaSubTab: 'all',
    });
    expect(
      buildPath({ type: 'tab', tab: 'duas', duaChapterId: null, duaSubTab: 'saved' })
    ).toBe('/duas/saved');
    expect(
      buildPath({ type: 'tab', tab: 'duas', duaChapterId: null, duaSubTab: 'all' })
    ).toBe('/duas/all');

    expect(parseRoute('/surahs', '?tab=juz')).toEqual({
      type: 'tab',
      tab: 'surahs',
      surahSubTab: 'juz',
    });
    expect(parseRoute('/surahs', '?tab=page')).toEqual({
      type: 'tab',
      tab: 'surahs',
      surahSubTab: 'page',
    });
    expect(parseRoute('/surahs', '?tag=ফযীলত')).toEqual({
      type: 'tab',
      tab: 'surahs',
      surahTag: 'ফযীলত',
    });
    expect(buildPath({ type: 'tab', tab: 'surahs', surahSubTab: 'page' })).toBe(
      '/surahs?tab=page'
    );
    expect(buildPath({ type: 'tab', tab: 'surahs', surahSubTab: 'juz' })).toBe(
      '/surahs?tab=juz'
    );

    expect(parseRoute('/routines/suggested', '')).toEqual({
      type: 'tab',
      tab: 'routines',
      routineSubTab: 'suggested',
    });
    expect(
      buildPath({ type: 'tab', tab: 'routines', routineSubTab: 'suggested' })
    ).toBe('/routines/suggested');
  });
});
