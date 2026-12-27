import { expect, test, type Page } from '@playwright/test'

async function start(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Get started' }).click()
  await page.getByLabel('Your name').fill('Alex')
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByLabel('Monthly budget in pesos').fill('20000')
  await page.getByRole('button', { name: 'Start using Trace' }).click()
  await expect(page.getByText('₱20,000', { exact: true })).toBeVisible()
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
  await expect(page.getByText('₱19,850', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: /Lunch/ }).click()
  await page.getByRole('button', { name: 'Delete last digit' }).click()
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('₱19,985', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: /Lunch/ }).click()
  await page.getByRole('button', { name: 'Delete expense' }).click()
  await expect(page.getByText('₱20,000', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByText('₱19,985', { exact: true })).toBeVisible()

  await page.reload()
  await expect(page.getByText('₱19,985', { exact: true })).toBeVisible()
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
  await page.goto('/')
  await page.reload()
  await start(page)
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByLabel(/Restore/).setInputFiles(path)
  await expect(page.getByText('It has 1 expense.')).toBeVisible()
  await page.getByRole('button', { name: 'Replace my data' }).click()
  await page.getByRole('button', { name: 'Home', exact: true }).click()
  await expect(page.getByRole('button', { name: /Lunch/ })).toBeVisible()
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
  await page.goto('/')
  const href = await page.locator('link[rel="manifest"]').getAttribute('href', { timeout: 3000 })
  const manifest = await (await request.get(new URL(href!, page.url()).href)).json()
  expect(manifest).toMatchObject({ name: 'Trace', display: 'standalone' })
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
  await page.goto('/')
  await fits()
  await start(page)
  await addLunch(page)
  for (const route of ['home', 'history', 'insights', 'settings', 'add']) {
    await page.goto(`/#/${route}`)
    await fits()
  }
})
