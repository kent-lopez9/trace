import { expect, test, type Page } from '@playwright/test'

const SUFFIX = process.env.TRACE_SITE === 'test' ? '-test' : ''
const KEYS = { data: `trace-data${SUFFIX}`, groups: `trace-groups${SUFFIX}` }

async function open(page: Page, route: string, expenses: object[] = []) {
  const data = { version: 1, name: 'Alex', theme: 'light', onboarded: true, budgets: {}, expenses }
  const person = (id: string, name: string) => ({ id, name, unit: null, left: false })
  const trip = {
    id: 'trip',
    name: 'Baguio trip',
    members: [person('me', ''), person('ben', 'Ben')],
    expenses: [],
    payments: [],
    createdAt: 1,
  }
  await page.goto('./')
  await page.evaluate(
    ([keys, personal, groups]) => {
      localStorage.setItem(keys.data, JSON.stringify(personal))
      localStorage.setItem(keys.groups, JSON.stringify(groups))
    },
    [KEYS, data, { version: 1, groups: [trip] }] as const,
  )
  await page.reload()
  await page.goto(`./#/${route}`)
}

const saved = (page: Page) =>
  page.evaluate(
    (keys) => [
      JSON.parse(localStorage.getItem(keys.data)!).expenses.length as number,
      JSON.parse(localStorage.getItem(keys.groups)!).groups[0].expenses.length as number,
    ],
    KEYS,
  )

const middle = async (page: Page, name: string) => {
  const box = (await page.getByRole('button', { name, exact: true }).boundingBox())!
  return [box.x + box.width / 2, box.y + box.height / 2] as const
}

/** Two real touches at one spot, this far apart. */
async function doubleTap(page: Page, name: string, gap: number) {
  await page.getByRole('button', { name, exact: true }).scrollIntoViewIfNeeded()
  const [x, y] = await middle(page, name)
  // Not awaited yet: a finger doesn't wait for a slow phone to finish with the first tap.
  const first = page.touchscreen.tap(x, y)
  await page.waitForTimeout(gap)
  await page.touchscreen.tap(x, y)
  await first
}

for (const [width, height] of [[320, 568], [375, 667], [390, 844]] as const) {
  test(`a double tap on Save adds one expense and opens no new form at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const forms = [
      { from: 'home', add: 'Add expense', after: [1, 0] },
      { from: 'group/trip', add: 'Add group expense', after: [0, 1] },
    ]
    for (const { from, add, after } of forms) {
      for (const gap of [40, 120, 250]) {
        await open(page, from)
        await page.getByRole('button', { name: add }).tap()
        await page.getByRole('button', { name: '5', exact: true }).tap()
        if (from === 'home') await page.getByRole('radio', { name: 'Food' }).check()
        // As a person would, leave the tap that opened the form well behind.
        await page.waitForTimeout(500)
        await doubleTap(page, 'Save expense', gap)
        // Longer than a screen takes to change, so a form opened by mistake would be there.
        await page.waitForTimeout(400)
        expect(new URL(page.url()).hash).toBe(`#/${from}`)
        await expect(page.getByRole('navigation')).toBeVisible()
        expect(await saved(page)).toEqual(after)
        // A tap that is meant still works.
        await page.getByRole('button', { name: add }).tap()
        await expect(page.getByRole('button', { name: 'Save expense' })).toBeVisible()
      }
    }
  })
}

test('fast taps in the personal form all count', async ({ page }) => {
  await open(page, 'home')
  await page.getByRole('button', { name: 'Add expense' }).tap()
  await page.waitForTimeout(500)
  const key = async (name: string, dx = 0) => {
    const box = (await page.getByRole('button', { name, exact: true }).boundingBox())!
    const x = dx < 0 ? box.x + box.width + dx : dx > 0 ? box.x + dx : box.x + box.width / 2
    await page.touchscreen.tap(x, box.y + box.height / 2)
  }
  await key('5')
  await key('5')
  await key('5')
  // Both sides of the gap between two keys, closer together than two taps of one finger.
  await key('1', -3)
  await key('2', 3)
  await expect(page.locator('.amount')).toHaveText('₱55,512')
  await key('Delete last digit')
  await key('Delete last digit')
  await expect(page.locator('.amount')).toHaveText('₱555')
  for (const name of ['Food', 'Transport', 'Bills']) await page.getByText(name, { exact: true }).tap()
  await expect(page.getByRole('radio', { name: 'Bills' })).toBeChecked()
  await page.getByRole('button', { name: 'Save expense' }).tap()
  await expect(page.getByRole('navigation')).toBeVisible()
  // Another button right after saving.
  await page.getByRole('button', { name: 'History' }).tap()
  await expect(page.getByRole('heading', { name: 'History' })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Bills/ })).toContainText('₱555')
})

test('a double tap on Delete opens no new form, even on a slow phone with a full month', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 })
  const now = new Date()
  const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
  const expenses = Array.from({ length: 1200 }, (_, i) => ({
    id: `e${i}`,
    amount: 10000,
    category: 'food',
    date: today,
    note: `Meal ${i}`,
    createdAt: i,
  }))
  await open(page, 'history', expenses)
  await page.getByRole('button', { name: /^Meal 1199/ }).tap()
  await page.waitForTimeout(500)
  const phone = await page.context().newCDPSession(page)
  await phone.send('Emulation.setCPUThrottlingRate', { rate: 6 })
  await doubleTap(page, 'Delete expense', 200)
  await expect(page.getByText('Expense deleted')).toBeVisible({ timeout: 25_000 })
  await phone.send('Emulation.setCPUThrottlingRate', { rate: 1 })
  await page.waitForTimeout(400)
  expect(new URL(page.url()).hash).toBe('#/history')
  expect((await saved(page))[0]).toBe(1199)
})
