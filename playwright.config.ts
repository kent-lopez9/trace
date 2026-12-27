import { defineConfig } from '@playwright/test'

/** Set TRACE_URL to check a published site instead of a local build. */
const published = process.env.TRACE_URL
const testSite = process.env.TRACE_SITE === 'test'
const local = testSite ? 'http://localhost:4173/trace/test/' : 'http://localhost:4173/app/'

export default defineConfig({
  testDir: 'e2e',
  use: {
    baseURL: published ?? local,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    acceptDownloads: true,
  },
  webServer: published
    ? undefined
    : {
        command: `npm run build && npm run preview -- --port 4173 --strictPort --outDir ${testSite ? '_site' : 'dist'}`,
        url: local,
      },
})
