import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(({command}) => {
  const appBuildId = command === 'build' ? new Date().toISOString() : 'dev';
  return {
    define: {
      __MEJANOTA_BUILD_ID__: JSON.stringify(appBuildId),
    },
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'mock-pwa-register-in-dev',
        apply: 'serve',
        resolveId(id) {
          if (id === 'virtual:pwa-register') {
            return '\0virtual:pwa-register';
          }
        },
        load(id) {
          if (id === '\0virtual:pwa-register') {
            return `
              export function registerSW(options) {
                if (options && typeof options.onRegisteredSW === 'function') {
                  // No-op registration stub in dev mode
                }
                return async function updateSW() {};
              }
            `;
          }
        },
      },
      ...(command === 'build'
        ? [
            VitePWA({
              registerType: 'prompt',
              includeAssets: [
                'favicon.ico',
                'logo-mejanota.png',
                'logo-mejanota-dark.png',
                'icons/icon-180x180.png',
                'icons/icon-192x192.png',
                'icons/icon-512x512.png',
                'icons/maskable-192x192.png',
                'icons/maskable-512x512.png',
              ],
              manifest: {
                id: '/',
                name: 'MejaNota',
                short_name: 'MejaNota',
                description:
                  'MejaNota adalah aplikasi kasir PWA untuk UMKM, freelance, warung, dan minimarket yang cepat, teliti, dan praktis.',
                theme_color: '#1652E5',
                background_color: '#FAFAF7',
                display: 'standalone',
                start_url: '/',
                scope: '/',
                lang: 'id',
                icons: [
                  {
                    src: '/icons/icon-192x192.png',
                    sizes: '192x192',
                    type: 'image/png',
                    purpose: 'any',
                  },
                  {
                    src: '/icons/icon-512x512.png',
                    sizes: '512x512',
                    type: 'image/png',
                    purpose: 'any',
                  },
                  {
                    src: '/icons/maskable-192x192.png',
                    sizes: '192x192',
                    type: 'image/png',
                    purpose: 'maskable',
                  },
                  {
                    src: '/icons/maskable-512x512.png',
                    sizes: '512x512',
                    type: 'image/png',
                    purpose: 'maskable',
                  },
                ],
              },
              workbox: {
                globPatterns: ['**/*.{js,css,html,svg,woff2}'],
                globIgnores: [
                  'assets/aistudio/**',
                  '**/assets/aistudio/**',
                  'assets/brand/**',
                  '**/assets/brand/**',
                ],
                navigateFallback: 'index.html',
                navigateFallbackDenylist: [
                  /^\/api\//,
                  /^\/__\/auth\//,
                  /^\/__\/firebase\//,
                  /^\/assets\//,
                  /^\/sw\.js$/,
                  /^\/registerSW\.js$/,
                  /^\/workbox-.*\.js$/,
                  /^\/manifest\.webmanifest$/,
                ],
                runtimeCaching: [
                  {
                    urlPattern: ({url}) =>
                      url.pathname.startsWith('/api/') ||
                      url.pathname.startsWith('/__/auth/') ||
                      url.pathname.startsWith('/__/firebase/'),
                    handler: 'NetworkOnly',
                  },
                  {
                    urlPattern: ({url}) => url.pathname.startsWith('/assets/brand/'),
                    handler: 'CacheFirst',
                    options: {
                      cacheName: 'brand-media-cache',
                      expiration: {
                        maxEntries: 8,
                        maxAgeSeconds: 60 * 60 * 24 * 30,
                      },
                      cacheableResponse: {
                        statuses: [0, 200],
                      },
                    },
                  },
                ],
                clientsClaim: true,
                cleanupOutdatedCaches: true,
                ignoreURLParametersMatching: [/^utm_/, /^fbclid$/, /^_r$/],
                maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
              },
              devOptions: {
                enabled: false,
              },
            }),
          ]
        : []),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('/firebase/') || id.includes('/@firebase/')) {
              return 'vendor-firebase';
            }
            if (
              id.includes('/react/') ||
              id.includes('/react-dom/') ||
              id.includes('/scheduler/')
            ) {
              return 'vendor-react';
            }
            if (id.includes('/lucide-react/')) {
              return 'vendor-icons';
            }
            return undefined;
          },
        },
      },
    },
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
