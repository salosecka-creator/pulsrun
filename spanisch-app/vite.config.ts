/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// Die fertige App landet im Ordner ../spanisch und wird von GitHub Pages ausgeliefert.
export default defineConfig({
  base: './',
  build: { outDir: '../spanisch', emptyOutDir: true },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['apple-touch-icon.png', 'icon-192.png', 'icon-512.png'],
      manifest: {
        name: 'Charla: Sprachen sprechen',
        short_name: 'Charla',
        description: 'Spanisch, Portugiesisch und Italienisch für Alltag und Urlaub: sprechen und verstehen',
        lang: 'de',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#131315',
        theme_color: '#131315',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,webmanifest}'],
        // Tägliche Erinnerung (Push-Nachrichten), siehe public/push-sw.js und Ordner push/
        importScripts: ['push-sw.js'],
        globIgnores: ['push-sw.js'],
        // Sprachaufnahmen nicht vorab laden (zu groß), sondern beim ersten Abspielen speichern
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.includes('/audio/') && url.pathname.endsWith('.mp3'),
            handler: 'CacheFirst',
            options: { cacheName: 'charla-audio', expiration: { maxEntries: 8000 } },
          },
          {
            // Verzeichnis der Aufnahmen: möglichst aktuell, offline aus dem Speicher
            urlPattern: ({ url }) => url.pathname.includes('/audio/') && url.pathname.endsWith('index.json'),
            handler: 'NetworkFirst',
            options: { cacheName: 'charla-audio-index' },
          },
        ],
      },
    }),
  ],
  test: { include: ['tests/**/*.test.ts'] },
});
