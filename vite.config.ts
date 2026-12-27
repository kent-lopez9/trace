import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // Relative paths let Trace run from a subfolder of any host.
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'script-defer',
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // Without these, a new version waits until every Trace window is closed.
        skipWaiting: true,
        clientsClaim: true,
      },
      manifest: {
        name: 'Trace',
        short_name: 'Trace',
        description: 'Know what you have left this month.',
        display: 'standalone',
        start_url: './',
        scope: './',
        background_color: '#f7f7f2',
        theme_color: '#f7f7f2',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: './src/test-setup.ts',
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
