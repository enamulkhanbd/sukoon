import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const PUBLIC_DIR = join(ROOT, 'public');
const ICONS_DIR = join(PUBLIC_DIR, 'icons');
const MANIFESTS_DIR = join(PUBLIC_DIR, 'manifests');

/**
 * Mirrors THEME_VARIANT_META in src/utils/themeRegistry.ts.
 */
const THEME_VARIANTS = {
  'paper-light': {
    metaColor: '#FAF6EE',
    icon: { bg: '#8C6223', stroke: '#F2DCA6', page: '#FAF6EE', lines: '#8C6223' },
  },
  'olive-light': {
    metaColor: '#EEF2EA',
    icon: { bg: '#2C593D', stroke: '#C4AA62', page: '#F6F9F3', lines: '#2C593D' },
  },
  'sky-light': {
    metaColor: '#F2F6FA',
    icon: { bg: '#0077D8', stroke: '#CFE8FF', page: '#F2F6FA', lines: '#0077D8' },
  },
  'paper-dark': {
    metaColor: '#110F0C',
    icon: { bg: '#1B1712', stroke: '#D4A654', page: '#F0E8DA', lines: '#8C6A2B' },
  },
  'olive-dark': {
    metaColor: '#070907',
    icon: { bg: '#111511', stroke: '#CFA85C', page: '#E6EBE5', lines: '#4C9A74' },
  },
  'sky-dark': {
    metaColor: '#090E16',
    icon: { bg: '#111926', stroke: '#7BB6EB', page: '#E7EFF8', lines: '#4CA3F5' },
  },
};

function buildThemeIconSvg(palette, rounded = true) {
  const { bg, stroke, page, lines } = palette;
  const outerRx = rounded ? 112 : 0;
  const innerRx = rounded ? 90 : 0;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="${outerRx}" fill="${bg}"/>
  <rect x="28" y="28" width="456" height="456" rx="${innerRx}" fill="none" stroke="${stroke}" stroke-opacity="0.35" stroke-width="4"/>
  <g transform="translate(256 256)" fill="none" stroke="${stroke}" stroke-width="10" stroke-linejoin="round">
    <rect x="-110" y="-110" width="220" height="220" rx="18"/>
    <rect x="-110" y="-110" width="220" height="220" rx="18" transform="rotate(45)"/>
  </g>
  <path d="M256 188 C222 174, 178 176, 152 190 L152 326 C180 312, 222 312, 256 326 C290 312, 332 312, 360 326 L360 190 C334 176, 290 174, 256 188 Z" fill="${page}" stroke="${stroke}" stroke-width="8" stroke-linejoin="round"/>
  <line x1="256" y1="188" x2="256" y2="326" stroke="${stroke}" stroke-width="6"/>
  <line x1="176" y1="220" x2="232" y2="216" stroke="${lines}" stroke-opacity="0.45" stroke-width="6" stroke-linecap="round"/>
  <line x1="176" y1="248" x2="232" y2="244" stroke="${lines}" stroke-opacity="0.45" stroke-width="6" stroke-linecap="round"/>
  <line x1="176" y1="276" x2="220" y2="273" stroke="${lines}" stroke-opacity="0.45" stroke-width="6" stroke-linecap="round"/>
  <line x1="280" y1="216" x2="336" y2="220" stroke="${lines}" stroke-opacity="0.45" stroke-width="6" stroke-linecap="round"/>
  <line x1="280" y1="244" x2="336" y2="248" stroke="${lines}" stroke-opacity="0.45" stroke-width="6" stroke-linecap="round"/>
  <line x1="292" y1="273" x2="336" y2="276" stroke="${lines}" stroke-opacity="0.45" stroke-width="6" stroke-linecap="round"/>
</svg>`;
}

function findBrowserBinary() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  throw new Error(
    'No Chrome/Edge binary found for SVG-to-PNG rasterization. Set CHROME_PATH.'
  );
}

function renderSvgToPng(browserBin, svg, size, outPath) {
  const html = `<!doctype html><html><head><style>*{margin:0;padding:0}html,body{width:${size}px;height:${size}px;background:transparent;overflow:hidden}svg{display:block;width:${size}px;height:${size}px}</style></head><body>${svg}</body></html>`;
  const dataUrl = `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;

  execFileSync(
    browserBin,
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      '--default-background-color=00000000',
      `--window-size=${size},${size}`,
      `--screenshot=${outPath}`,
      dataUrl,
    ],
    { stdio: 'pipe' }
  );
}

function buildManifest(variantKey, metaColor) {
  return {
    id: '/',
    name: 'সুকূন — হৃদয়ের প্রশান্তিতে কুরআন ও দুআর নিত্যসঙ্গী',
    short_name: 'সুকূন',
    description:
      'সুকূন — হৃদয়ের প্রশান্তিতে কুরআন ও দুআর নিত্যসঙ্গী। অফলাইন-ফার্স্ট কুরআন তিলাওয়াত ও দৈনন্দিন রুটিন অ্যাপ।',
    theme_color: metaColor,
    background_color: metaColor,
    display: 'standalone',
    orientation: 'portrait',
    start_url: '/',
    scope: '/',
    lang: 'bn',
    icons: [
      {
        src: `/icons/${variantKey}-192.png`,
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: `/icons/${variantKey}-512.png`,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: `/icons/${variantKey}-maskable-512.png`,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}

mkdirSync(ICONS_DIR, { recursive: true });
mkdirSync(MANIFESTS_DIR, { recursive: true });

const browserBin = findBrowserBinary();
console.log(`Using browser: ${browserBin}`);

for (const [variantKey, variant] of Object.entries(THEME_VARIANTS)) {
  const roundedSvg = buildThemeIconSvg(variant.icon, true);
  const squareSvg = buildThemeIconSvg(variant.icon, false);

  renderSvgToPng(
    browserBin,
    roundedSvg,
    192,
    join(ICONS_DIR, `${variantKey}-192.png`)
  );
  renderSvgToPng(
    browserBin,
    roundedSvg,
    512,
    join(ICONS_DIR, `${variantKey}-512.png`)
  );
  renderSvgToPng(
    browserBin,
    squareSvg,
    512,
    join(ICONS_DIR, `${variantKey}-maskable-512.png`)
  );

  const manifest = buildManifest(variantKey, variant.metaColor);
  const manifestJson = `${JSON.stringify(manifest, null, 2)}\n`;
  writeFileSync(
    join(MANIFESTS_DIR, `${variantKey}.webmanifest`),
    manifestJson,
    'utf8'
  );

  if (variantKey === 'paper-light') {
    writeFileSync(
      join(PUBLIC_DIR, 'manifest.webmanifest'),
      manifestJson,
      'utf8'
    );
  }

  console.log(`Generated icons & manifest for ${variantKey}`);
}

console.log('Done.');
