import { afterEach, describe, expect, it } from 'vitest';
import { buildPath, hidesBottomNav, parseRoute } from '../../router';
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
});
