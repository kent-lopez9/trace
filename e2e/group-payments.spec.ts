import { expect, test, type Page } from '@playwright/test'

const SUFFIX = process.env.TRACE_SITE === 'test' ? '-test' : ''

/** Opens a trip where Ben and Carla each owe the owner ₱100. */
async function openTrip(page: Page, name = 'Baguio trip') {
  const data = { version: 1, name: 'Alex', theme: 'light', onboarded: true, budgets: {}, expenses: [] }
  const person = (id: string, name: string) => ({ id, name, unit: null, left: false })
  const dinner = {
    id: 'dinner',
    description: 'Dinner',
    amount: 30000,
    date: '2026-01-02',
    category: 'food',
    payers: [{ memberId: 'me', amount: 30000 }],
    split: { kind: 'equal', memberIds: ['me', 'ben', 'carla'] },
    createdAt: 1,
  }
  const members = [person('me', ''), person('ben', 'Ben'), person('carla', 'Carla')]
  const trip = { id: 'trip', name, members, expenses: [dinner], payments: [], createdAt: 1 }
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
}

test('a debt is paid in part, then in full, and each payment can be undone', async ({ page }) => {
  await openTrip(page)
  const button = (name: string | RegExp) => page.getByRole('button', { name, exact: true })
  const made = page.getByRole('list', { name: 'Payments made' }).getByRole('listitem')
  await expect(page.getByRole('heading', { name: '2 payments settle everything' })).toBeVisible()

  await button('Mark paid: Ben pays you ₱100').tap()
  await page.getByLabel('Amount paid').fill('150')
  await button('Save').tap()
  await expect(page.getByText("That's too much. Ben has ₱100 left to pay you.")).toBeVisible()
  await page.getByLabel('Amount paid').fill('40')
  await button('Save').tap()
  await expect(button('Mark paid: Ben pays you ₱60')).toBeVisible()

  // In full, with only two taps.
  await button('Mark paid: Ben pays you ₱60').tap()
  await expect(button('Cancel')).toBeFocused()
  await button('Save').tap()
  await expect(page.getByRole('heading', { name: '1 payment settles everything' })).toBeVisible()
  await expect(made).toHaveCount(2)

  await button('Undo').tap()
  await expect(made).toHaveCount(1)
  await page.reload()
  await button(/^Undo: Ben paid you ₱40/).tap()
  await expect(made).toHaveCount(0)
  await expect(button('Mark paid: Ben pays you ₱100')).toBeVisible()
  await button('Undo').tap()
  await expect(made).toHaveCount(1)

  await page.getByRole('list', { name: 'Balances' }).getByRole('button', { name: /Ben/ }).tap()
  await expect(page.getByText('₱100 share, less ₱0 paid, less ₱40 sent, is ₱60.')).toBeVisible()
})

test('a group name that is one long word fits a small phone on both pages', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await openTrip(page, `W${'w'.repeat(29)}`)
  const width = () => page.evaluate(() => document.documentElement.scrollWidth)
  await expect(page.getByRole('list', { name: 'Balances' })).toBeVisible()
  expect(await width()).toBe(320)
  await page.goto('./#/group/trip/person/ben')
  await expect(page.getByRole('heading', { name: 'Ben', exact: true })).toBeVisible()
  expect(await width()).toBe(320)
})
