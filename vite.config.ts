import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// No GitHub Pages a app vive em /<repo>/. Definido pelo workflow (VITE_BASE).
const base = process.env.VITE_BASE ?? '/';

// Identificador do build: versiona os URLs dos dados para nunca misturar app nova com dados antigos em cache
const buildId = process.env.GITHUB_SHA?.slice(0, 10) || Date.now().toString(36);

export default defineConfig({
  base,
  define: { __BUILD_ID__: JSON.stringify(buildId) },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'STCP ao Vivo',
        short_name: 'STCP ao Vivo',
        description: 'Autocarros da STCP em tempo real: chegadas, mapa ao vivo, linhas, horários e planeador.',
        lang: 'pt-PT',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0b0d12',
        theme_color: '#e73324',
        shortcuts: [
          { name: 'Planear viagem', short_name: 'Planear', url: `${base}plan`, icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
          { name: 'Linhas', short_name: 'Linhas', url: `${base}lines`, icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
          { name: 'Avisos da STCP', short_name: 'Avisos', url: `${base}alerts`, icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
        ],
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: `${base}index.html`,
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        runtimeCaching: [
          {
            // Dados GTFS gerados no build: usar cache e actualizar em segundo plano
            urlPattern: ({ url }) => url.pathname.includes('/data/') && url.pathname.endsWith('.json'),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'stcp-data-v2', expiration: { maxEntries: 12 } },
          },
          {
            urlPattern: ({ url }) => url.hostname === 'tiles.openfreemap.org',
            handler: 'CacheFirst',
            options: { cacheName: 'map-tiles', expiration: { maxEntries: 2000, maxAgeSeconds: 60 * 60 * 24 * 30 } },
          },
        ],
      },
    }),
  ],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks: { maplibre: ['maplibre-gl', 'react-map-gl/maplibre'] },
      },
    },
  },
});
