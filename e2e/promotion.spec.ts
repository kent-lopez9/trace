import { cp, mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { expect, test } from '@playwright/test'

// The app is at /app/ and the promotion page is one level up. The test site has only the app.
test.skip(process.env.TRACE_SITE === 'test', 'the test site has no promotion page')

test('the main link opens the promotion page, and the side button opens the app', async ({ page }) => {
  await page.goto('../')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Yours and ours, traced.')
  await expect(page).toHaveTitle('Trace: yours and ours, traced')
  const side = page.getByRole('link', { name: 'Use the website version' })
  await expect(side).toHaveCount(2)
  await side.first().click()
  await expect(page).toHaveURL(/\/app\/$/)
  await expect(page.getByRole('button', { name: 'Get started' })).toBeVisible()
})

test('Add to home screen explains how, and installs the app rather than this page', async ({ page }) => {
  await page.goto('../')
  await page.getByRole('button', { name: 'Add to home screen' }).first().click()
  await expect(page.getByRole('dialog')).toContainText(new URL(page.url()).host)
  await page.getByRole('button', { name: 'Got it' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  const manifest = await page.evaluate(async () => {
    const url = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')!.href
    return new URL((await (await fetch(url)).json()).start_url, url).pathname
  })
  expect(manifest).toMatch(/\/app\/$/)
  const devtools = await page.context().newCDPSession(page)
  expect((await devtools.send('Page.getInstallabilityErrors')).installabilityErrors).toEqual([])
})

test('the promotion page shows groups among its features', async ({ page }) => {
  await page.goto('../')
  await expect(page.getByRole('heading', { name: 'Split it the way you ate it' })).toBeVisible()
  await page.getByRole('heading', { name: 'Know who pays whom' }).scrollIntoViewIfNeeded()
  await expect(page.getByRole('img', { name: /settled up after Dana and Eli pay/ })).toBeVisible()
  await page.getByRole('heading', { name: 'Only your share counts' }).scrollIntoViewIfNeeded()
  await expect(page.getByRole('img', { name: /₱600 share of dinner/ })).toBeVisible()

  // The phone at the top counts only your part too.
  await page.getByRole('button', { name: /^Your share of dinner/ }).click()
  await expect(page.locator('.hero .sum')).toHaveText('₱12,150 spent of ₱20,000')
})

test('the promotion page shows the spreadsheet export as a feature', async ({ page }) => {
  await page.goto('../')
  await page.getByRole('heading', { name: 'No spreadsheet, unless you want one' }).scrollIntoViewIfNeeded()
  await expect(page.getByRole('img', { name: /Export to spreadsheet in Trace/ })).toBeVisible()
  const last = page.getByRole('table').getByRole('row').last()
  await expect(last).toContainText('600.00')
  await expect(last).toContainText('Seafood dinner')
  await expect(last).toHaveCSS('opacity', '1')
})

test('the promotion page fits a small phone and loads nothing from other sites', async ({ page, baseURL }) => {
  const outside: string[] = []
  page.on('request', (r) => {
    if (!r.url().startsWith('data:') && new URL(r.url()).host !== new URL(baseURL!).host) outside.push(r.url())
  })
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('../')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  expect(outside).toEqual([])
})

test('a phone that used Trace at the main link keeps its expenses', async ({ page, context }) => {
  test.skip(Boolean(process.env.TRACE_URL), 'needs a local build it can change')
  // First publish the app at the top of the site, as it was before the promotion page.
  let site = await mkdtemp(join(tmpdir(), 'trace-'))
  await cp('dist/app', site, { recursive: true })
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
  const main = `http://localhost:${(server.address() as AddressInfo).port}/`
  try {
    await page.goto(main)
    await page.getByRole('button', { name: 'Get started' }).click()
    await page.getByLabel('Your name').fill('Alex')
    await page.getByRole('button', { name: 'Continue' }).click()
    await page.getByLabel('Monthly budget in pesos').fill('20000')
    await page.getByRole('button', { name: 'Start using Trace' }).click()
    await expect(page.locator('.card .big')).toHaveText('₱20,000')
    await page.evaluate(() => navigator.serviceWorker.ready)

    const before = site
    site = await mkdtemp(join(tmpdir(), 'trace-'))
    await cp('dist', site, { recursive: true })
    await rm(before, { recursive: true })

    await expect(async () => {
      await page.goto(main)
      await expect(page).toHaveTitle('Trace: yours and ours, traced', { timeout: 500 })
    }).toPass({ timeout: 15000, intervals: [2000] })

    await page.goto(`${main}app/`)
    await expect(page.locator('.card .big')).toHaveText('₱20,000')
    await page.evaluate(() => navigator.serviceWorker.ready)

    await context.setOffline(true)
    await page.goto(main)
    await expect(page).toHaveURL(`${main}app/`)
    await expect(page.locator('.card .big')).toHaveText('₱20,000')
  } finally {
    server.close()
  }
})
