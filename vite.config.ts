import { cp, rm } from 'node:fs/promises'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

/** TRACE_SITE=test builds the version published to the test address. */
const testSite = process.env.TRACE_SITE === 'test'
const name = testSite ? 'Trace Test' : 'Trace'

/** Gives the test site its own name and storage, and keeps it out of search engines. */
const testPage = {
  name: 'trace-test-page',
  transformIndexHtml: (html: string) =>
    html
      .replaceAll("'trace-data'", "'trace-data-test'")
      .replace('<title>Trace<', `<title>${name}<`)
      .replace('content="Trace"', `content="${name}"`)
      .replace('</head>', '  <meta name="robots" content="noindex" />\n  </head>'),
}

/** Puts the promotion page at the main address, with the app in /app/ beside it. */
const promotionPage = {
  name: 'trace-promotion-page',
  apply: 'build' as const,
  buildStart: () => rm('dist', { recursive: true, force: true }),
  closeBundle: () => cp('site', 'dist', { recursive: true }),
}

export default defineConfig({
  // Relative paths let Trace run from a subfolder of any host.
  base: './',
  define: { __TEST_SITE__: JSON.stringify(testSite) },
  build: { outDir: testSite ? '_site/trace/test' : 'dist/app', emptyOutDir: true },
  plugins: [
    react(),
    testSite ? testPage : promotionPage,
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
        name,
        short_name: name,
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
