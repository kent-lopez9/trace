import { cp, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'

const TEST_SITE = process.env.TRACE_SITE === 'test'
const NAME = TEST_SITE ? 'Trace Test' : 'Trace'
const BUILD = TEST_SITE ? '_site/trace/test' : 'dist/app'

async function start(page: Page) {
  await page.goto('./')
  await page.getByRole('button', { name: 'Get started' }).click()
  await page.getByLabel('Your name').fill('Alex')
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByLabel('Monthly budget in pesos').fill('20000')
  await page.getByRole('button', { name: 'Start using Trace' }).click()
  await expect(page.locator('.card .big')).toHaveText('₱20,000')
}

async function addLunch(page: Page) {
  await page.getByRole('button', { name: 'Add expense' }).click()
  for (const key of ['1', '5', '0']) {
    await page.getByRole('button', { name: key, exact: true }).click()
  }
  await page.getByRole('radio', { name: 'Food' }).check()
  await page.getByLabel('Note (optional)').fill('Lunch')
  await page.getByRole('button', { name: 'Save expense' }).click()
  await expect(page.getByRole('button', { name: /Lunch/ })).toBeVisible()
}

test('add, edit, delete, undo, and keep it all after a reload', async ({ page }) => {
  await start(page)
  await addLunch(page)
  await expect(page.locator('.card .big')).toHaveText('₱19,850')

  await page.getByRole('button', { name: /Lunch/ }).click()
  await page.getByRole('button', { name: 'Delete last digit' }).click()
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.locator('.card .big')).toHaveText('₱19,985')

  await page.getByRole('button', { name: /Lunch/ }).click()
  await page.getByRole('button', { name: 'Delete expense' }).click()
  await expect(page.locator('.card .big')).toHaveText('₱20,000')
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.locator('.card .big')).toHaveText('₱19,985')

  await page.reload()
  await expect(page.locator('.card .big')).toHaveText('₱19,985')
})

test('a backup brings expenses back', async ({ page }) => {
  await start(page)
  await addLunch(page)
  await page.getByRole('button', { name: 'Settings' }).click()
  // Desktop browsers may offer a share sheet, which a test can't drive.
  await page.evaluate(() => Object.defineProperty(navigator, 'canShare', { value: undefined }))
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: /Back up/ }).click()
  const path = await (await download).path()

  await page.evaluate(() => localStorage.clear())
  await page.goto('./')
  await page.reload()
  await start(page)
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByLabel(/Restore/).setInputFiles(path)
  await expect(page.getByText('It has 1 expense.')).toBeVisible()
  await page.getByRole('button', { name: 'Replace my data' }).click()
  await page.getByRole('button', { name: 'Home', exact: true }).click()
  await expect(page.getByRole('button', { name: /Lunch/ })).toBeVisible()
})

test('expenses download as a spreadsheet', async ({ page }) => {
  await start(page)
  await addLunch(page)
  await page.getByRole('button', { name: 'Settings' }).click()
  // Desktop browsers may offer a share sheet, which a test can't drive.
  await page.evaluate(() => Object.defineProperty(navigator, 'canShare', { value: undefined }))
  await page.getByRole('button', { name: /^Export to spreadsheet/ }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'This month' }).click()
  const file = await download
  expect(file.suggestedFilename()).toMatch(/^trace-expenses-\d{4}-\d{2}\.csv$/)
  const text = await readFile(await file.path(), 'utf8')
  expect(text.startsWith('\uFEFFDate,Category,Amount,Note,Group,Full bill\r\n')).toBe(true)
  expect(text).toMatch(/\r\n\d{4}-\d{2}-\d{2},Food,150\.00,Lunch,,\r\n$/)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('opens with the network off', async ({ page, context }) => {
  await start(page)
  await addLunch(page)
  await page.evaluate(() =>
    Promise.race([
      navigator.serviceWorker.ready,
      new Promise((_, fail) => setTimeout(() => fail(new Error('no service worker')), 5000)),
    ]),
  )
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('button', { name: /Lunch/ })).toBeVisible()
  const fontLoaded = await page.evaluate(async () => {
    const fonts = await document.fonts.load('16px "Plus Jakarta Sans Variable"', '₱1')
    return fonts.length > 0 && fonts.every((f) => f.status === 'loaded')
  })
  expect(fontLoaded).toBe(true)
})

test('can be installed as an app', async ({ page, request }) => {
  await page.goto('./')
  const href = await page.locator('link[rel="manifest"]').getAttribute('href', { timeout: 3000 })
  const manifest = await (await request.get(new URL(href!, page.url()).href)).json()
  expect(manifest).toMatchObject({ name: NAME, display: 'standalone' })
  const icons = manifest.icons.map((i: { sizes: string; purpose?: string }) => [i.sizes, i.purpose])
  expect(icons).toEqual([
    ['192x192', 'any'],
    ['512x512', 'any'],
    ['512x512', 'maskable'],
  ])
  const apple = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href')
  for (const src of [...manifest.icons.map((i: { src: string }) => i.src), apple]) {
    const icon = await request.get(new URL(src, page.url()).href)
    expect(icon.headers()['content-type']).toBe('image/png')
  }
})

test('nothing scrolls sideways on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  const fits = async () =>
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  await page.goto('./')
  await fits()
  await start(page)
  await addLunch(page)
  for (const route of ['home', 'history', 'insights', 'settings', 'add']) {
    await page.goto(`./#/${route}`)
    await fits()
  }
})

test('tapping the edge of a dialog keeps it open', async ({ page }) => {
  await start(page)
  await page.goto('./#/settings')
  await page.getByRole('button', { name: /Monthly budget/ }).click()
  const box = (await page.getByRole('dialog').boundingBox())!
  await page.mouse.click(box.x + 10, box.y + 60)
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.mouse.click(5, 5)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('a newly published version arrives by reloading', async ({ page }) => {
  test.skip(Boolean(process.env.TRACE_URL), 'needs a local build it can change')
  const site = await mkdtemp(join(tmpdir(), 'trace-'))
  await cp(BUILD, site, { recursive: true })
  const types: Record<string, string> = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css' }
  const server = createServer(async (request, response) => {
    const file = new URL(request.url!, 'http://localhost').pathname.replace(/\/$/, '/index.html')
    const body = await readFile(join(site, file)).catch(() => null)
    response.writeHead(body ? 200 : 404, {
      'content-type': types[extname(file)] ?? 'application/octet-stream',
      'cache-control': 'no-cache',
    })
    response.end(body)
  }).listen(0)
  try {
    await page.goto(`http://localhost:${(server.address() as AddressInfo).port}/`)
    await page.evaluate(() => navigator.serviceWorker.ready)
    await expect(page).toHaveTitle(NAME)

    const change = async (file: string, from: RegExp, to: string) => {
      const before = await readFile(join(site, file), 'utf8')
      expect(before).toMatch(from)
      await writeFile(join(site, file), before.replace(from, to))
    }
    await change('index.html', /<title>[^<]+/, '<title>Changed')
    await change('sw.js', /(url:"index\.html",revision:")\w+|(revision:")\w+(",url:"index\.html")/, '$1$2new$3')

    await expect(async () => {
      await page.reload()
      await expect(page).toHaveTitle('Changed', { timeout: 500 })
    }).toPass({ timeout: 8000 })
  } finally {
    server.close()
  }
})

test('tapping Close twice goes back only one screen', async ({ page }) => {
  await start(page)
  await page.getByRole('button', { name: 'Insights' }).click()
  await page.getByRole('button', { name: 'Add expense' }).click()
  await page.getByRole('button', { name: 'Close' }).evaluate((close: HTMLElement) => {
    close.click()
    close.click()
  })
  await expect(page.getByRole('navigation')).toBeVisible()
  await page.waitForTimeout(200)
  expect(new URL(page.url()).hash).toBe('#/insights')
})

test('keypad keys look like keys, and Save fits on a small iPhone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 })
  await start(page)
  await page.getByRole('button', { name: 'Add expense' }).click()
  for (const name of ['1', '0', 'Decimal point', 'Delete last digit']) {
    const key = page.getByRole('button', { name, exact: true })
    await expect(key).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
    expect((await key.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  }
  await expect(page.getByRole('button', { name: 'Save expense' })).toBeInViewport({ ratio: 1 })
})

test('Settings links to the feedback form', async ({ page }) => {
  await start(page)
  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(page.getByRole('link', { name: /Send feedback/ })).toHaveAttribute(
    'href',
    /^https:\/\/docs\.google\.com\/forms\/d\/e\/[\w-]+\/viewform$/,
  )
})

test('the test site keeps its data apart from the real one', async ({ page }) => {
  await start(page)
  const keys = await page.evaluate(() => Object.keys(localStorage))
  expect(keys).toEqual([TEST_SITE ? 'trace-data-test' : 'trace-data'])
  await expect(page.locator('meta[name="robots"]')).toHaveCount(TEST_SITE ? 1 : 0)
})
