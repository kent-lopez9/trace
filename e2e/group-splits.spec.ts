import { expect, test, type Page } from '@playwright/test'

const SUFFIX = process.env.TRACE_SITE === 'test' ? '-test' : ''

/** Opens the add form of a group with this many people, the owner included. */
async function openForm(page: Page, people: number) {
  const data = { version: 1, name: 'Alex', theme: 'light', onboarded: true, budgets: {}, expenses: [] }
  const members = Array.from({ length: people }, (_, i) => ({
    id: i === 0 ? 'me' : `p${i}`,
    name: i === 0 ? '' : `Person ${i}`,
    unit: null,
    left: false,
  }))
  const trip = { id: 'trip', name: 'Baguio trip', members, expenses: [], payments: [], createdAt: 1 }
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
  await page.getByRole('button', { name: 'Add group expense' }).click()
}

test('a receipt with a service charge is split item by item and comes back as typed', async ({ page }) => {
  await openForm(page, 3)
  const button = (name: string | RegExp) => page.getByRole('button', { name })
  await button(/^Split/).click()
  await page.getByRole('radio', { name: 'Item by item' }).check()
  await button('Add item').click()
  await expect(page.getByLabel('Name (optional)')).toBeFocused()
  await page.keyboard.type('Soup')
  await page.keyboard.press('Enter')
  await page.keyboard.type('200')
  await page.keyboard.press('Enter')
  await expect(button('Add item')).toBeFocused()
  await button('Add item').click()
  await page.getByLabel('Amount').fill('100')
  await page.getByRole('checkbox', { name: 'You' }).uncheck()
  await button('Save item').click()
  await button('Done').click()
  for (const key of ['3', '3', '0']) await button(key).click()
  await expect(page.getByText(/Includes a ₱30 service charge/)).toBeVisible()
  await button('Save expense').click()

  await page.getByRole('list', { name: 'Expenses' }).getByRole('button').click()
  await button(/^Split/).click()
  await expect(button(/^Soup\s+Everyone\s+₱200$/)).toBeVisible()
  await expect(button(/^Item 2\s+Person 1 and Person 2\s+₱100$/)).toBeVisible()
})

test('with 15 people, the buttons stay in reach on a small phone, even above its keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  // Stands in for the phone keyboard, which covers the page without resizing it.
  await page.addInitScript(() => {
    const view = Object.assign(new EventTarget(), { height: 568, offsetTop: 0, scale: 1 })
    Object.defineProperty(window, 'visualViewport', { value: view })
  })
  await openForm(page, 15)
  await page.getByRole('button', { name: /^Split/ }).click()
  const done = page.getByRole('button', { name: 'Done' })
  for (const kind of ['Equally', 'Exact amounts', 'Shares', 'Item by item']) {
    await page.getByRole('radio', { name: kind }).check()
    await expect(done).toBeInViewport({ ratio: 1 })
    const dialog = page.getByRole('dialog')
    expect(await dialog.evaluate((d) => d.scrollWidth - d.clientWidth)).toBe(0)
  }
  await page.getByRole('radio', { name: 'Shares' }).check()
  for (const name of ['One share less for Person 1', 'One share more for Person 1']) {
    const box = (await page.getByRole('button', { name, exact: true }).boundingBox())!
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
  }
  const count = (await page.getByLabel('Shares for Person 1', { exact: true }).boundingBox())!
  expect(Math.min(count.width, count.height)).toBeGreaterThanOrEqual(44)

  await page.getByRole('radio', { name: 'Exact amounts' }).check()
  for (const person of ['Person 7', 'Person 14']) {
    const typing = page.getByLabel(`Amount for ${person}`, { exact: true })
    await typing.focus()
    // Just above the buttons, where the keyboard will cover it.
    await typing.evaluate((input) => input.scrollIntoView({ block: 'end' }))
    const keyboard = (height: number, offsetTop: number) =>
      page.evaluate((size) => {
        Object.assign(window.visualViewport!, size)
        window.visualViewport!.dispatchEvent(new Event('resize'))
      }, { height, offsetTop })
    await keyboard(300, 40)
    // Long enough for a scroll that the browser makes by itself.
    await page.waitForTimeout(100)
    const buttons = (await done.boundingBox())!
    expect(buttons.y + buttons.height).toBeLessThanOrEqual(340)
    const field = (await typing.boundingBox())!
    expect(field.y).toBeGreaterThanOrEqual(40)
    expect(field.y + field.height).toBeLessThanOrEqual(buttons.y)
    await keyboard(568, 0)
  }
})

test('a double tap on a row does not pick what opens under it', async ({ page }) => {
  await openForm(page, 15)
  const row = (await page.getByRole('button', { name: /^Paid by/ }).boundingBox())!
  const at = [row.x + 100, row.y + 20] as const
  await page.touchscreen.tap(...at)
  await page.touchscreen.tap(...at)
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.waitForTimeout(450)
  await page.touchscreen.tap(...at)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Paid by/ })).not.toContainText('You')
})
