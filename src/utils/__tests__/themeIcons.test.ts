import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ColorMode, ThemeMode } from '../../db/database';
import { buildThemeIconSvg, getThemeManifestHref } from '../themeIcons';
import { THEME_VARIANT_META, getThemeVariantKey } from '../themeRegistry';

const PUBLIC_DIR = resolve(__dirname, '../../../public');
const THEMES: ThemeMode[] = ['paper', 'olive', 'sky'];
const MODES: ColorMode[] = ['light', 'dark'];

describe('themeIcons & per-theme PWA manifests', () => {
  it('maps paper-light to /manifest.webmanifest and other variants to /manifests/<key>.webmanifest', () => {
    expect(getThemeManifestHref('paper', 'light')).toBe('/manifest.webmanifest');
    expect(getThemeManifestHref('olive', 'light')).toBe('/manifests/olive-light.webmanifest');
    expect(getThemeManifestHref('sky', 'light')).toBe('/manifests/sky-light.webmanifest');
    expect(getThemeManifestHref('paper', 'dark')).toBe('/manifests/paper-dark.webmanifest');
    expect(getThemeManifestHref('olive', 'dark')).toBe('/manifests/olive-dark.webmanifest');
    expect(getThemeManifestHref('sky', 'dark')).toBe('/manifests/sky-dark.webmanifest');
  });

  it('ships valid static manifests and icon PNGs for all 6 theme/mode variants', () => {
    for (const theme of THEMES) {
      for (const mode of MODES) {
        const key = getThemeVariantKey(theme, mode);
        const meta = THEME_VARIANT_META[key];
        const href = getThemeManifestHref(theme, mode);
        const manifestPath = join(PUBLIC_DIR, href.replace(/^\//, ''));

        expect(existsSync(manifestPath), `missing manifest ${manifestPath}`).toBe(true);
        const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
          id: string;
          start_url: string;
          scope: string;
          theme_color: string;
          background_color: string;
          icons: Array<{ src: string; sizes: string; type: string; purpose?: string }>;
        };

        expect(manifest.id).toBe('/');
        expect(manifest.start_url).toBe('/');
        expect(manifest.scope).toBe('/');
        expect(manifest.theme_color).toBe(meta.metaColor);
        expect(manifest.background_color).toBe(meta.metaColor);
        expect(manifest.icons.length).toBeGreaterThanOrEqual(3);

        for (const icon of manifest.icons) {
          expect(icon.src.startsWith('/')).toBe(true);
          const iconPath = join(PUBLIC_DIR, icon.src.replace(/^\//, ''));
          expect(existsSync(iconPath), `missing icon ${iconPath}`).toBe(true);
        }
      }
    }
  });

  it('builds rounded and full-bleed square SVGs with variant palette colors', () => {
    const rounded = buildThemeIconSvg('olive', 'dark', true);
    expect(rounded).toContain('rx="112"');
    expect(rounded).toContain(THEME_VARIANT_META['olive-dark'].icon.bg);

    const square = buildThemeIconSvg('sky', 'light', false);
    expect(square).toContain('rx="0"');
    expect(square).toContain(THEME_VARIANT_META['sky-light'].icon.bg);
  });
});
