import { expect, test, type Page } from '@playwright/test'

const SUFFIX = process.env.TRACE_SITE === 'test' ? '-test' : ''

/** Opens a trip where the owner paid ₱400 for four, and Eli is in nothing. */
async function openTrip(page: Page, names = ['Ben', 'Carla', 'Dana', 'Eli']) {
  const now = new Date()
  // Local, so the share counts in the month Home shows.
  const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
  const data = { version: 1, name: 'Alex', theme: 'light', onboarded: true, budgets: {}, expenses: [] }
  const person = (id: string, name: string) => ({ id, name, unit: null, left: false })
  const members = [person('me', ''), ...names.map((name, i) => person(`p${i + 1}`, name))]
  const dinner = {
    id: 'dinner',
    description: 'Dinner',
    amount: 40000,
    date: today,
    category: 'food',
    payers: [{ memberId: 'me', amount: 40000 }],
    split: { kind: 'equal', memberIds: ['me', 'p1', 'p2', 'p3'] },
    createdAt: 1,
  }
  const trip = { id: 'trip', name: 'Baguio trip', members, expenses: [dinner], payments: [], createdAt: 1 }
  await page.goto('./')
  await page.evaluate(
    ([suffix, personal, groups]) => {
      localStorage.setItem(`trace-data${suffix}`, personal!)
      localStorage.setItem(`trace-groups${suffix}`, groups!)
    },
    [SUFFIX, JSON.stringify(data), JSON.stringify({ version: 1, groups: [trip] })],
  )
  await page.reload()
  await page.goto('./#/group/trip')
  await page.getByRole('button', { name: 'Edit group' }).tap()
  await expect(page.getByRole('heading', { name: 'Edit group' })).toBeVisible()
}
/** Longer than a double tap, whose second half Trace ignores when the first changed the screen. */
const pause = (page: Page) => page.waitForTimeout(450)
const buttons = (page: Page) => (name: string | RegExp) => page.getByRole('button', { name })

test('a couple is paired, settles as one after a reload, and is separated again', async ({ page }) => {
  await openTrip(page)
  const button = buttons(page)
  await button(/^Carla/).tap()
  await pause(page)
  await button(/^Settling together/).tap()
  await page.getByRole('checkbox', { name: 'Dana' }).check()
  await expect(page.getByText('Carla & Dana will settle together, and owe ₱200.')).toBeVisible()
  await button('Save').tap()
  await expect(button(/^Carla/)).toContainText('Settles with Dana')

  await page.reload()
  await button('Back').tap()
  await expect(button('Mark paid: Carla & Dana pay you ₱200')).toBeVisible()

  await button('Edit group').tap()
  await button(/^Dana/).tap()
  await pause(page)
  await button(/^Settling together/).tap()
  await pause(page)
  await button('Settle separately').tap()
  await expect(page.getByText('Dana owes ₱100.')).toBeVisible()
  await button('Separate').tap()
  await button('Back').tap()
  await expect(button('Mark paid: Dana pays you ₱100')).toBeVisible()
})

test('someone with history is warned about, leaves, still settles, and can come back', async ({ page }) => {
  await openTrip(page)
  const button = buttons(page)
  await button(/^Ben/).tap()
  await pause(page)
  await button('Remove from group').tap()
  await expect(page.getByText('Ben is in 1 expense. Ben still owes ₱100.')).toBeVisible()
  await button('Mark as left').tap()
  const left = page.getByRole('list', { name: 'Left the group' })
  await expect(left).toContainText('Still owes ₱100')

  await button('Back').tap()
  await expect(button('Mark paid: Ben pays you ₱100')).toBeVisible()
  await button('Add group expense').tap()
  await button(/^Split/).tap()
  await expect(page.getByRole('checkbox')).toHaveCount(4)
  await expect(page.getByRole('dialog')).not.toContainText('Ben')
  await button('Cancel').tap()
  await button('Close').tap()

  await button('Edit group').tap()
  await left.getByRole('button').tap()
  await pause(page)
  await button('Bring back').tap()
  await expect(left).toHaveCount(0)

  // Someone in nothing is simply taken out.
  await button(/^Eli/).tap()
  await pause(page)
  await button('Remove from group').tap()
  await expect(button(/^Eli/)).toHaveCount(0)
  await button('Undo').tap()
  await expect(button(/^Eli/)).toBeVisible()
})

test('a deleted group leaves the kept share in History, and Undo brings it back', async ({ page }) => {
  await openTrip(page)
  const button = buttons(page)
  const spent = async () => {
    await button('Home').tap()
    const card = page.locator('.card')
    await expect(card).toContainText('₱100')
  }
  await button('Delete group').tap()
  await expect(page.getByText('This deletes 1 expense from your phone.')).toBeVisible()
  await expect(page.getByText(/₱300 is still unpaid/)).toBeVisible()
  await expect(page.getByRole('radio', { name: /^Keep ₱100/ })).toBeChecked()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete group' }).tap()
  await expect(page.getByText(/No groups yet/)).toBeVisible()
  await button('Undo').tap()
  await expect(button(/^Baguio trip/)).toBeVisible()
  await spent()

  await page.goto('./#/group/trip/people')
  await button('Delete group').tap()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete group' }).tap()
  await expect(page.getByText(/No groups yet/)).toBeVisible()
  await spent()
  await page.reload()
  await button('History').tap()
  await button(/^Dinner/).tap()
  await expect(page.getByRole('heading', { name: 'Edit expense' })).toBeVisible()
  await expect(button('Delete expense')).toBeVisible()

  // Neither Back nor an old address reaches the deleted group.
  await page.goto('./#/group/trip/people')
  await expect(page.getByText(/No groups yet/)).toBeVisible()
})

test('15 people with long names fit a small phone, with every dialog button in reach', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  const long = Array.from({ length: 14 }, (_, i) => `${i}${'W'.repeat(28)}`)
  await openTrip(page, long)
  const button = buttons(page)
  const fits = async () => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
    const small = await page.locator('button:visible').evaluateAll((all) =>
      all.filter((b) => b.getBoundingClientRect().height < 44 || b.getBoundingClientRect().width < 44).map((b) => b.textContent),
    )
    expect(small).toEqual([])
  }
  await fits()
  await button(/^3W/).tap()
  await pause(page)
  await button(/^Settling together/).tap()
  for (const box of await page.getByRole('checkbox').all()) await box.check()
  await expect(page.getByText(/^15 people will settle together/)).toBeVisible()
  await expect(button('Save')).toBeInViewport({ ratio: 1 })
  await fits()
  await button('Save').tap()
  await fits()
  await button('Back').tap()
  await expect(button('Edit group')).toBeVisible()
  await fits()
})

test('one-word names stay inside every dialog on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await openTrip(page, ['1', '2', '3', '4'].map((n) => `${n}${'W'.repeat(29)}`))
  const button = buttons(page)
  const inside = async () => {
    const over = await page.getByRole('dialog').evaluate((dialog) =>
      [dialog, ...dialog.querySelectorAll('*')]
        .filter((e) => !e.closest('svg, input') && e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0)
        .map((e) => `${e.tagName} ${e.textContent}`),
    )
    expect(over).toEqual([])
  }
  const step = async (name: string | RegExp) => {
    await button(name).tap()
    await pause(page)
    await inside()
  }
  await step(/^1W/)
  await step(/^Settling together/)
  await page.getByRole('checkbox', { name: /^2W/ }).check()
  await inside()
  await button('Save').tap()
  await pause(page)
  await step(/^1W/)
  await step(/^Settling together/)
  await step('Settle separately')
  await step('Cancel')
  await step('Cancel')
  await step('Remove from group')
  await button('Mark as left').tap()
  await pause(page)
  await step(/^1W/)
  await button('Close').tap()
  await pause(page)
  await step('Delete group')
})

/** Two real touches at one spot, this far apart. */
async function doubleTap(page: Page, name: string, gap: number) {
  const button = page.getByRole('button', { name, exact: true })
  // Clear of the bottom bar, which covers the end of a small screen.
  await button.evaluate((b) => b.scrollIntoView({ block: 'center' }))
  const box = (await button.boundingBox())!
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
  await page.touchscreen.tap(x, y)
  await page.waitForTimeout(gap)
  await page.touchscreen.tap(x, y)
  await pause(page)
}

for (const [width, height] of [[320, 568], [375, 667], [390, 844]] as const) {
  test(`a double tap on Add adds one person and does nothing else at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await openTrip(page)
    const input = page.getByLabel("Person's name")
    const names = ['Fe', 'Gino', 'Hana']
    for (const [i, gap] of [60, 150, 280].entries()) {
      await input.fill(names[i]!)
      await doubleTap(page, 'Add', gap)
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await expect(page.getByRole('list', { name: 'People' }).getByRole('listitem')).toHaveCount(6 + i)
    }
    await page.goto('./#/group/new')
    for (const [i, gap] of [60, 150, 280].entries()) {
      await input.fill(names[i]!)
      await doubleTap(page, 'Add', gap)
      await expect(page.getByRole('button', { name: /^Remove / })).toHaveCount(i + 1)
    }
    // A real tap soon after still works.
    await page.getByRole('button', { name: 'Remove Hana' }).tap()
    await expect(page.getByRole('button', { name: /^Remove / })).toHaveCount(2)
  })
}

test('fast taps that are meant all count', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await openTrip(page)
  const button = buttons(page)
  const main = page.getByRole('navigation')
  // Both sides of the gap between two keys, closer together than two taps of one finger.
  const between = async (left: string, right: string) => {
    const a = (await page.getByRole('button', { name: left, exact: true }).boundingBox())!
    const b = (await page.getByRole('button', { name: right, exact: true }).boundingBox())!
    await page.touchscreen.tap(a.x + a.width - 3, a.y + a.height / 2)
    await page.touchscreen.tap(b.x + 3, b.y + b.height / 2)
  }
  await button('Add group expense').tap()
  await pause(page)
  await between('1', '2')
  await between('5', '6')
  await expect(page.locator('.amount')).toHaveText('₱1,256')
  await button(/^Split/).tap()
  await pause(page)
  const boxes = await page.getByRole('checkbox').all()
  for (const box of boxes) await box.tap()
  for (const box of boxes) await expect(box).not.toBeChecked()
  await page.getByText('Shares', { exact: true }).tap()
  const more = button('One share more for Ben')
  for (let i = 0; i < 4; i++) await more.tap()
  await button('One share less for Ben').tap()
  await expect(page.getByLabel('Shares for Ben', { exact: true })).toHaveValue('4')
  await button('Cancel').tap()
  await pause(page)
  await button('Close').tap()
  await expect(main).toBeVisible()
  for (const [tab, title] of [['History', 'History'], ['Insights', 'Insights'], ['Groups', 'Groups']] as const) {
    await main.getByRole('button', { name: tab }).tap()
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible()
  }
  for (const tab of ['History', 'Insights']) {
    await main.getByRole('button', { name: tab }).tap()
    await expect(page.getByRole('heading', { name: tab, exact: true })).toBeVisible()
    const label = page.locator('.stepper')
    const start = await label.textContent()
    for (let i = 0; i < 3; i++) await button(/^Previous/).tap()
    await button(/^Next/).tap()
    await button(/^Next/).tap()
    await expect(label).not.toHaveText(start!)
    await button(/^Next/).tap()
    await expect(label).toHaveText(start!)
  }
})
