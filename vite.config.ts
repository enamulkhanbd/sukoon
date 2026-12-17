import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normalized = id.replace(/\\/g, '/');
          if (normalized.includes('/node_modules/')) {
            if (
              normalized.includes('/react/') ||
              normalized.includes('/react-dom/') ||
              normalized.includes('/scheduler/')
            ) {
              return 'vendor-react';
            }
            if (normalized.includes('/dexie')) {
              return 'vendor-db';
            }
            if (normalized.includes('/@firebase/auth') || normalized.includes('/firebase/auth')) {
              return 'vendor-firebase-auth';
            }
            if (normalized.includes('/firebase/') || normalized.includes('/@firebase/')) {
              return 'vendor-firebase';
            }
            if (
              normalized.includes('/adhan/') ||
              normalized.includes('/lucide-react/')
            ) {
              return 'vendor-libs';
            }
          }
          if (
            normalized.includes('/src/components/ui/') ||
            normalized.endsWith('/src/components/NavigationChrome.tsx')
          ) {
            return 'ui-core';
          }
          if (normalized.includes('/src/data/duas')) {
            return 'data-duas';
          }
          if (
            normalized.includes('/src/data/asmaUlHusna') ||
            normalized.includes('/src/data/tazkiyahGuide') ||
            normalized.includes('/src/data/muhasabah')
          ) {
            return 'data-content';
          }
          if (
            normalized.includes('/src/data/surahs') ||
            normalized.includes('/src/data/surahDescriptions')
          ) {
            return 'data-surahs';
          }
        },
      },
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: false,
      includeAssets: [
        'manifest.webmanifest',
        'favicon.svg',
        'apple-touch-icon.png',
        'pwa-192x192.png',
        'pwa-512x512.png',
        'fonts/indopak-nastaleeq.woff2',
        'fonts/sura_names.woff2',
      ],
      workbox: {
        cleanupOutdatedCaches: true,
        navigateFallback: '/index.html',
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        globIgnores: ['icons/**', 'manifests/**'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        runtimeCaching: [
          {
            // Keep the Hijri calendar config available on a first offline launch,
            // while still preferring the freshest copy when online.
            urlPattern: /\/hijri-calendar\.json(\?.*)?$/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'hijri-calendar',
              networkTimeoutSeconds: 3,
              expiration: { maxEntries: 2, maxAgeSeconds: 60 * 60 * 24 * 60 },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-stylesheets',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-webfonts',
              expiration: {
                maxEntries: 20,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },
    }),
  ],
});
