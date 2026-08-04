import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // A cached shell talking to a newer API is the worst failure mode for a
      // classroom demo, so a new deploy takes over instead of waiting for the
      // user to close every tab.
      registerType: 'autoUpdate',
      includeAssets: ['favicon-32x32.png', 'apple-touch-icon.png', 'icon.svg'],
      manifest: {
        // Pinned so the install identity survives a future change to
        // start_url; without it the browser derives the id from start_url and
        // an already-installed app would be orphaned as a second entry.
        id: '/',
        name: 'Voto Seguro — RBAC + ABAC + MFA',
        short_name: 'Voto Seguro',
        description:
          'Demo de votaciones con RBAC, ABAC, MFA (TOTP, passkeys, rostro) y revocación de sesiones en vivo.',
        lang: 'es',
        dir: 'ltr',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        // Falls back left-to-right, so a browser without window-controls-overlay
        // still lands on plain standalone rather than a full browser tab.
        display_override: ['standalone', 'minimal-ui'],
        // The whole app is a single column that tops out around 900px; letting
        // a phone rotate into landscape only shrinks the usable height.
        orientation: 'portrait',
        categories: ['productivity', 'government'],
        // Both mirror `background.default` in src/shared/theme.js — the splash
        // screen would otherwise flash a colour the app never uses.
        background_color: '#F6F4EF',
        theme_color: '#F6F4EF',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // The lazily-imported face-api chunk is ~1.3 MB of TensorFlow.js.
        // Precaching it would put it straight back into the install cost that
        // the dynamic import just removed, so it is left out here and picked
        // up by the runtime rule below the first time the face factor runs.
        globIgnores: ['**/face-api*.js'],
        // The API is a separate origin and gets NO caching rule on purpose:
        // every response is either authenticated or a single-use MFA
        // challenge, so a replayed cache hit would be both wrong and a
        // disclosure risk. Only third-party *static* assets are cached.
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'google-fonts-stylesheets' },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-files',
              expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // Counterpart to globIgnores: the chunk is content-hashed, so once
            // it is fetched that exact URL can never change under us.
            urlPattern: /\/assets\/face-api[^/]*\.js$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'face-api-chunk',
              // Two, so a deploy mid-session can keep the old chunk alive for
              // any tab still running the previous build.
              expiration: { maxEntries: 2 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // face-api weights are ~7 MB served from jsDelivr. Re-downloading
            // them over mobile data on every session would make the face
            // factor unusable, so they are cached after the first use.
            urlPattern: /^https:\/\/cdn\.jsdelivr\.net\/npm\/@vladmandic\/face-api\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'face-api-models',
              expiration: { maxEntries: 12, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
    }),
  ],
  server: { port: 5173 },
  preview: {
    // `vite preview` rejects unknown Host headers to block DNS rebinding.
    // Trying the installed PWA on a phone means reaching it through a real
    // hostname (a tunnel, a tailnet, a LAN name), so that host is opted in
    // per-machine via env rather than hardcoded here.
    //   PREVIEW_ALLOWED_HOSTS=my-box.example.ts.net npm run preview
    allowedHosts: process.env.PREVIEW_ALLOWED_HOSTS?.split(',') ?? [],
  },
});
