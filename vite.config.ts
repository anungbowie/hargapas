import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { execSync } from 'node:child_process';
import pkg from './package.json' with { type: 'json' };

const REPO = 'hargapas';
let sha = 'dev';
try {
  sha = execSync('git rev-parse --short HEAD').toString().trim();
} catch {
  /* belum ada commit */
}

export default defineConfig({
  base: `/${REPO}/`,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __APP_BUILD__: JSON.stringify(`${sha} · ${new Date().toISOString().slice(0, 10)}`),
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeManifestIcons: false,
      injectRegister: false,
      manifest: {
        id: `/${REPO}/`,
        name: 'HargaPas – Kalkulator Harga Jual',
        short_name: 'HargaPas',
        description: 'Hitung HPP dan harga jual produk UMKM. Offline, data tersimpan di HP kamu.',
        lang: 'id',
        start_url: `/${REPO}/`,
        scope: `/${REPO}/`,
        display: 'standalone',
        orientation: 'portrait',
        theme_color: '#6d28d9',
        background_color: '#f6f3ff',
        categories: ['business', 'finance', 'productivity'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // Modul opsional jsPDF (html2canvas, DOMPurify) hanya untuk doc.html(), yang tidak dipakai app ini.
        globIgnores: ['**/html2canvas*.js', '**/purify*.js'],
        navigateFallback: `/${REPO}/index.html`,
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      },
    }),
  ],
  build: { target: 'es2020', sourcemap: false },
});
