import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test'

// The answers were worked out without the app's code, so nothing here may come from src/.
// A difference is a mistake in the app or in the answers. Never change this test to hide one.

type Amounts = Record<string, number>
interface Payment {
  from: string
  to: string
  amount: number
}
interface Item {
  name: string
  amount: number
  people: string[]
}
type Split =
  | { kind: 'equal'; people: string[] }
  | { kind: 'shares'; shares: Amounts }
  | { kind: 'exact'; amounts: Amounts }
  | { kind: 'items'; items: Item[] }
interface Case {
  group: string
  members: { name: string; owner?: boolean }[]
  couple: [string, string]
  expenses: {
    description: string
    amount: number
    category: string
    payers: { name: string; amount: number }[]
    split: Split
  }[]
  partPayment: Payment
}
interface Standing {
  balances: { people: Amounts; units: Amounts }
  fewestPayments: number
  payments: Payment[]
}
interface Answers extends Standing {
  expenses: { description: string; amount: number; shares: Amounts; serviceCharge?: number }[]
  totalPaid: Amounts
  totalShare: Amounts
  ownerSpending: { name: string; total: number; byCategory: Amounts }
  afterPartPayment: Standing
}

const FOLDER = join('e2e', 'final-case')
const read = (name: string) => readFileSync(join(FOLDER, name), 'utf8')
const given = JSON.parse(read('case.json')) as Case
const answers = JSON.parse(read('answers.json')) as Answers

const BUDGET = 2_000_000
const OWNER = given.members.find((m) => m.owner)!.name
const NAMES = given.members.map((m) => m.name)
const COUPLE = given.couple.join(' & ')
const { total: SPENT, byCategory: SPENT_BY } = answers.ownerSpending

// Carries on after a difference, so one run shows every place where the app disagrees.
const check = expect.configure({ soft: true, timeout: 1000 })

// A step that can't be done says so soon, instead of using up the whole test.
test.use({ actionTimeout: 10_000 })

const sum = (list: number[]) => list.reduce((total, n) => total + n, 0)
const byName = (a: string, b: string) => a.localeCompare(b)
const capital = (text: string) => text[0]!.toUpperCase() + text.slice(1)

function pesos(centavos: number): string {
  const whole = String(Math.floor(centavos / 100)).replace(/\B(?=(\d{3})+$)/g, ',')
  const rest = centavos % 100
  return `₱${whole}${rest === 0 ? '' : `.${String(rest).padStart(2, '0')}`}`
}
/** As someone would type it. */
const typed = (centavos: number) => pesos(centavos).replace(/[₱,]/g, '')

// A "unit" is one person, or the couple under both names, as in answers.json.
const peopleIn = (unit: string) => unit.split(' & ')
const shown = (unit: string) => (unit === OWNER ? 'You' : unit)
const inside = (unit: string) => (unit === OWNER ? 'you' : unit)
const isPlural = (unit: string) => unit === OWNER || peopleIn(unit).length > 1

function balanceWords(unit: string, balance: number): string {
  if (balance === 0) return 'settled up'
  if (balance > 0) return isPlural(unit) ? 'are owed' : 'is owed'
  return isPlural(unit) ? 'owe' : 'owes'
}

const button = (at: Page | Locator, name: string | RegExp) => at.getByRole('button', { name, exact: true })
const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true })
const list = (page: Page, name: string) => page.getByRole('list', { name, exact: true })
const bar = (page: Page, name: string) => button(page.getByRole('navigation'), name)
const dialog = (page: Page) => page.getByRole('dialog')

/** What each row of a list shows. */
const rowsOf = (rows: Locator) =>
  rows.getByRole('listitem').evaluateAll((items) =>
    items.map((item) => {
      const text = (selector: string) => item.querySelector(selector)?.textContent ?? ''
      const note = text('.expense-amount .muted')
      const end = text('.expense-amount')
      return {
        title: text('.expense-title'),
        detail: text('.expense-text .muted'),
        amount: end.slice(0, end.length - note.length),
        note,
      }
    }),
  )

/** Stays at noon of the real day, so no run passes midnight or the end of a month. */
async function setClock(context: BrowserContext) {
  await context.addInitScript((shift) => {
    const Real = Date
    window.Date = class extends Real {
      constructor(...args: unknown[]) {
        super(...((args.length > 0 ? args : [Real.now() + shift]) as [number]))
      }
      static now = () => Real.now() + shift
    } as DateConstructor
  }, new Date().setHours(12, 0, 0, 0) - Date.now())
}

/** Keeps what would go to the phone's share sheet, which a test can't drive. */
async function catchShared(context: BrowserContext) {
  await context.addInitScript(() => {
    const share = async ({ text }: ShareData) => {
      document.documentElement.dataset.shared = text
    }
    Object.defineProperty(navigator, 'share', { value: share })
  })
}

/** Saves a picture in light and dark, only when TRACE_SHOTS names a folder. */
async function picture(page: Page, name: string, whole = true) {
  const folder = process.env.TRACE_SHOTS
  if (!folder) return
  await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 })
  const size = page.viewportSize()!
  // A taller screen instead of a full-page picture, where the bottom bar would cover the middle.
  const height = whole ? await page.evaluate(() => document.documentElement.scrollHeight) : size.height
  await page.setViewportSize({ width: size.width, height })
  await page.evaluate(() => window.scrollTo(0, 0))
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
    await page.screenshot({ path: join(folder, `${name}-${colorScheme}.png`) })
  }
  await page.emulateMedia({ colorScheme: 'light' })
  await page.setViewportSize(size)
}

async function setUp(page: Page) {
  await page.goto('./')
  await button(page, 'Get started').click()
  await page.getByLabel('Your name').fill(OWNER)
  await button(page, 'Continue').click()
  await page.getByLabel('Monthly budget in pesos').fill(typed(BUDGET))
  await button(page, 'Start using Trace').click()
  await expect(page.locator('.card .big')).toHaveText(pesos(BUDGET))
}

async function createGroup(page: Page) {
  await bar(page, 'Groups').click()
  await button(page, 'Create a group').click()
  await page.getByLabel('Group name').fill(given.group)
  for (const name of NAMES.filter((n) => n !== OWNER)) {
    await page.getByLabel("Person's name").fill(name)
    await button(page, 'Add').click()
  }
  await button(page, 'Create group').click()
  await expect(heading(page, given.group)).toBeVisible()
}

async function openGroup(page: Page) {
  await bar(page, 'Groups').click()
  await button(page, new RegExp(`^${given.group}`)).click()
  await expect(heading(page, given.group)).toBeVisible()
}

/** Opens who the first of the couple settles with. */
async function openSettling(page: Page) {
  await button(page, 'Edit group').click()
  await button(list(page, 'People'), new RegExp(`^${given.couple[0]}`)).click()
  await button(dialog(page), /^Settling together/).click()
}

async function backToGroup(page: Page) {
  await expect(dialog(page)).toHaveCount(0)
  await button(page, 'Back').click()
  await expect(heading(page, given.group)).toBeVisible()
}

async function pairCouple(page: Page) {
  await openSettling(page)
  await dialog(page).getByRole('checkbox', { name: given.couple[1], exact: true }).check()
  await button(dialog(page), 'Save').click()
  await backToGroup(page)
}

async function separateCouple(page: Page) {
  await openSettling(page)
  await button(dialog(page), 'Settle separately').click()
  await button(dialog(page), 'Separate').click()
  await backToGroup(page)
}

/** Ticks exactly these people in the open dialog. */
async function tick(page: Page, people: string[]) {
  for (const name of NAMES) {
    const box = dialog(page).getByRole('checkbox', { name: shown(name), exact: true })
    await box.setChecked(people.includes(name))
  }
}

async function typePayers(page: Page, payers: { name: string; amount: number }[]) {
  await button(page, /^Paid by/).click()
  const choose = (label: string) => dialog(page).getByText(label, { exact: true }).click()
  if (payers.length === 1) return choose(shown(payers[0]!.name))
  await choose('Several people')
  for (const { name, amount } of payers) {
    await page.getByLabel(`Amount for ${shown(name)}`, { exact: true }).fill(typed(amount))
  }
  await button(dialog(page), 'Done').click()
}

const KINDS: Record<Split['kind'], string> = {
  equal: 'Equally',
  exact: 'Exact amounts',
  shares: 'Shares',
  items: 'Item by item',
}

async function typeSplit(page: Page, split: Split) {
  await button(page, /^Split/).click()
  await dialog(page).getByRole('radio', { name: KINDS[split.kind], exact: true }).check()
  if (split.kind === 'equal') await tick(page, split.people)
  if (split.kind === 'shares') {
    for (const name of NAMES) {
      await page.getByLabel(`Shares for ${shown(name)}`, { exact: true }).fill(String(split.shares[name] ?? 0))
    }
  }
  if (split.kind === 'exact') {
    for (const [name, amount] of Object.entries(split.amounts)) {
      await page.getByLabel(`Amount for ${shown(name)}`, { exact: true }).fill(typed(amount))
    }
  }
  if (split.kind === 'items') {
    for (const item of split.items) {
      await button(dialog(page), 'Add item').click()
      await page.getByLabel('Name (optional)').fill(item.name)
      await page.getByLabel('Amount', { exact: true }).fill(typed(item.amount))
      await tick(page, item.people)
      await button(dialog(page), 'Save item').click()
    }
  }
  await button(dialog(page), 'Done').click()
  await expect(dialog(page)).toHaveCount(0)
}

async function addExpense(page: Page, index: number) {
  const { description, amount, category, payers, split } = given.expenses[index]!
  const { shares, serviceCharge } = answers.expenses[index]!
  await button(page, 'Add group expense').click()
  for (const key of typed(amount)) await button(page, key === '.' ? 'Decimal point' : key).click()
  await page.getByLabel('What for').fill(description)
  await typePayers(page, payers)
  await button(page, /^Category/).click()
  await dialog(page).getByText(capital(category), { exact: true }).click()
  await typeSplit(page, split)

  const tip = page.locator('.tip')
  await check(tip, `${description}: what it adds to spending`).toContainText(
    `Your spending goes up by ${pesos(shares[OWNER]!)}.`,
  )
  if (serviceCharge !== undefined) {
    await check(tip, `${description}: service charge`).toContainText(
      `Includes a ${pesos(serviceCharge)} service charge.`,
    )
  }
  await button(page, 'Save expense').click()
  await expect(list(page, 'Expenses').getByText(description, { exact: true })).toBeVisible()
}

/** The balances in words, and who pays whom, on the group page. */
async function checkGroup(page: Page, when: string, { balances, fewestPayments, payments }: Standing) {
  const title = fewestPayments === 0 ? 'Everyone is settled up' : `${fewestPayments} payments settle everything`
  await check(heading(page, title), `${when}: number of payments`).toBeVisible()
  await check
    .poll(
      async () => (await list(page, 'Payments to make').getByRole('listitem').locator('> span').allTextContents()).sort(byName),
      `${when}: payments to make`,
    )
    .toEqual(
      payments
        .map((p) => `${shown(p.from)} ${isPlural(p.from) ? 'pay' : 'pays'} ${inside(p.to)}${pesos(p.amount)}`)
        .sort(byName),
    )
  await checkBalances(page, when, balances.units)
}

async function checkBalances(page: Page, when: string, balances: Amounts) {
  const expected = Object.entries(balances).map(([unit, balance]) => ({
    title: shown(unit),
    detail: unit === COUPLE ? 'Settle together' : `Paid ${pesos(answers.totalPaid[unit]!)}`,
    amount: balance === 0 ? '' : pesos(Math.abs(balance)),
    note: balanceWords(unit, balance),
  }))
  await check
    .poll(
      async () => (await rowsOf(list(page, 'Balances'))).sort((a, b) => byName(a.title, b.title)),
      `${when}: balances`,
    )
    .toEqual(expected.sort((a, b) => byName(a.title, b.title)))
}

/** Every share, total and payment behind each balance. Starts and ends on the group page. */
async function checkPeople(page: Page, when: string, balances: Amounts, made: Payment[]) {
  for (const [unit, balance] of Object.entries(balances)) {
    const people = peopleIn(unit)
    const together = people.length > 1
    const name = shown(unit)
    const about = `${when}, ${unit}`
    await list(page, 'Balances').getByText(name, { exact: true }).click()
    await expect(heading(page, name)).toBeVisible()

    const shares = answers.expenses
      .map((e) => ({ title: e.description, amount: sum(people.map((p) => e.shares[p]!)), bill: e.amount }))
      .filter((e) => e.amount > 0)
    const shareTitle = unit === OWNER ? 'Your share' : `${unit}'s ${together ? 'shares' : 'share'}`
    await check
      .poll(
        async () => (await rowsOf(list(page, shareTitle))).map(({ title, amount, note }) => ({ title, amount, note })),
        `${about}: share of every expense`,
      )
      .toEqual(
        shares.map((e) => ({ title: e.title, amount: pesos(e.amount), note: `of ${pesos(e.bill)}` })).reverse(),
      )

    const paid = given.expenses
      .map((e) => ({ title: e.description, amount: sum(e.payers.filter((p) => people.includes(p.name)).map((p) => p.amount)) }))
      .filter((e) => e.amount > 0)
    await check
      .poll(
        async () => (await rowsOf(list(page, `${name} paid`))).map(({ title, amount }) => ({ title, amount })),
        `${about}: what they paid for`,
      )
      .toEqual(paid.map((e) => ({ title: e.title, amount: pesos(e.amount) })).reverse())

    const totalPaid = pesos(sum(people.map((p) => answers.totalPaid[p]!)))
    const totalShare = pesos(sum(people.map((p) => answers.totalShare[p]!)))
    const own = unit === OWNER
    const sent = sum(made.filter((p) => p.from === unit).map((p) => p.amount))
    const received = sum(made.filter((p) => p.to === unit).map((p) => p.amount))
    const card = page.locator('.card')
    const words = balanceWords(unit, balance)
    const settled = own ? "You're settled up" : `${name} ${together ? 'are' : 'is'} settled up`
    await check(card.locator('> span'), `${about}: balance in words`).toHaveText(
      balance === 0 ? settled : `${name} ${words}`,
    )
    await check(card.locator('.big'), `${about}: balance`).toHaveText(pesos(Math.abs(balance)))
    await check(card.locator('p'), `${about}: total paid and total share`).toHaveText([
      together
        ? `Paid ${totalPaid} together. Shares come to ${totalShare}.`
        : `${own ? 'You paid' : 'Paid'} ${totalPaid}. ${own ? 'Your share' : 'Share'} is ${totalShare}.`,
      ...(sent > 0 ? [`${own ? "You've paid back" : 'Paid back'} ${pesos(sent)}.`] : []),
      ...(received > 0 ? [`${own ? "You've been paid back" : 'Got back'} ${pesos(received)}.`] : []),
    ])
    if (when === 'Before paying' && unit === COUPLE) await picture(page, 'couple')
    await button(page, 'Back').click()
    await expect(heading(page, given.group)).toBeVisible()
  }
}

/** The couple's page adds their shares together, so each is only seen while they settle separately. */
async function checkApart(page: Page, when: string, balances: Amounts, made: Payment[]) {
  await separateCouple(page)
  await checkBalances(page, `${when}, couple apart`, balances)
  await checkPeople(page, `${when}, couple apart`, balances, made)
  await pairCouple(page)
}

/** Home, History and Insights count the owner's shares and nothing else. Ends on the group page. */
async function checkSpending(page: Page, when: string) {
  const mine = answers.expenses
    .filter((e) => e.shares[OWNER]! > 0)
    .map((e) => ({
      title: e.description,
      detail: `Your share · ${given.group}`,
      amount: pesos(e.shares[OWNER]!),
      note: `of ${pesos(e.amount)}`,
    }))
    .reverse()

  await bar(page, 'Home').click()
  await expect(page.getByRole('heading', { name: new RegExp(`, ${OWNER}$`) })).toBeVisible()
  const card = page.locator('.card')
  await check(card.locator('.big'), `${when}: left on Home`).toHaveText(pesos(BUDGET - SPENT))
  await check(card.locator('> span'), `${when}: spent on Home`).toHaveText(
    `${pesos(SPENT)} spent of ${pesos(BUDGET)}`,
  )
  await check
    .poll(() => rowsOf(page.locator('main')), `${when}: recent expenses on Home`)
    .toEqual(mine.slice(0, 5).map((e) => ({ ...e, note: 'Today' })))
  if (when === 'Before paying') await picture(page, 'home')

  await bar(page, 'History').click()
  await expect(heading(page, 'History')).toBeVisible()
  const days = page.locator('main section')
  await check(days, `${when}: days in History`).toHaveCount(1)
  await check(days.locator('> .between'), `${when}: total in History`).toHaveText(`Today${pesos(SPENT)}`)
  await check.poll(() => rowsOf(page.locator('main')), `${when}: expenses in History`).toEqual(mine)

  await bar(page, 'Insights').click()
  await page.getByRole('radio', { name: 'Month', exact: true }).check()
  await check(page.locator('.donut-total'), `${when}: total in Insights`).toHaveText(pesos(SPENT))
  await check(page.locator('.per-day'), `${when}: from groups in Insights`).toHaveText(
    `From groups, already included${pesos(SPENT)}`,
  )
  await check
    .poll(
      async () => (await list(page, 'By category').getByRole('listitem').allTextContents()).sort(byName),
      `${when}: categories in Insights`,
    )
    .toEqual(
      Object.entries(SPENT_BY)
        .map(([category, amount]) => `${capital(category)}${pesos(amount)}`)
        .sort(byName),
    )
  if (when === 'Before paying') await picture(page, 'insights')
  await openGroup(page)
}

async function checkMessage(page: Page, { balances, fewestPayments, payments }: Standing) {
  await button(page, 'Share who owes what').click()
  const shared = page.locator('html')
  await expect(shared).toHaveAttribute('data-shared', /./)
  const parts = (await shared.getAttribute('data-shared'))!.split('\n\n').map((part) => part.split('\n'))
  const sorted = ([title, ...lines]: string[]) => [title, ...lines.sort(byName)]
  const several = (unit: string) => peopleIn(unit).length > 1
  check(parts.map(sorted), 'the shared message').toEqual(
    [
      [given.group],
      [
        `${fewestPayments} payments settle everything:`,
        ...payments.map((p) => `${p.from} ${several(p.from) ? 'pay' : 'pays'} ${p.to} ${pesos(p.amount)}`),
      ],
      [
        'Balances:',
        ...Object.entries(balances.units).map(([unit, balance]) => {
          const words = balance > 0 ? (several(unit) ? 'are owed' : 'is owed') : several(unit) ? 'owe' : 'owes'
          return `${unit} ${words} ${pesos(Math.abs(balance))}`
        }),
      ],
    ].map(sorted),
  )
}

/** Opens each saved split again. It names every person, even while the couple settles together. */
async function checkSplits(page: Page, when: string) {
  for (const [index, { description, split }] of given.expenses.entries()) {
    const { shares } = answers.expenses[index]!
    await list(page, 'Expenses').getByText(description, { exact: true }).click()
    await button(page, /^Split/).click()
    const about = `${when}, split of ${description}`
    await check(
      dialog(page).getByRole('radio', { name: KINDS[split.kind], exact: true }),
      `${about}: kind`,
    ).toBeChecked()
    const ticked = async (people: string[], what: string) => {
      for (const name of NAMES) {
        const box = dialog(page).getByRole('checkbox', { name: shown(name), exact: true })
        await check(box, `${about}: ${name} in ${what}`).toBeChecked({ checked: people.includes(name) })
      }
    }
    if (split.kind === 'equal') await ticked(split.people, 'it')
    if (split.kind === 'shares' || split.kind === 'exact') {
      for (const name of NAMES) {
        const row = dialog(page).locator('.person-field').filter({ hasText: shown(name) })
        if (split.kind === 'shares') {
          await check(row.locator('.muted'), `${about}: share of ${name}`).toHaveText(pesos(shares[name]!))
        } else {
          await check(row.locator('input'), `${about}: share of ${name}`).toHaveValue(
            shares[name] === 0 ? '' : typed(shares[name]!),
          )
        }
      }
    }
    if (split.kind === 'items') {
      await check
        .poll(
          async () => (await rowsOf(list(page, 'Items'))).map(({ title, amount }) => ({ title, amount })),
          `${about}: items`,
        )
        .toEqual(split.items.map((i) => ({ title: i.name, amount: pesos(i.amount) })))
      for (const item of split.items) {
        await list(page, 'Items').getByText(item.name, { exact: true }).click()
        await ticked(item.people, item.name)
        await button(dialog(page), 'Cancel').click()
      }
    }
    await button(dialog(page), 'Cancel').click()
    await button(page, 'Close').click()
    await expect(heading(page, given.group)).toBeVisible()
  }
}

/** The payments already recorded, newest first. */
async function checkMade(page: Page, when: string, made: Payment[]) {
  await check(list(page, 'Payments made').getByRole('listitem').locator('> span'), `${when}: payments made`).toHaveText(
    made.map((p) => `${shown(p.from)} paid ${inside(p.to)}${pesos(p.amount)}Today`).reverse(),
  )
}

test('the app gives the answers that were worked out separately', async ({ page, context }) => {
  test.setTimeout(180_000)
  await setClock(context)
  await catchShared(context)
  await setUp(page)
  await createGroup(page)
  await pairCouple(page)
  for (const index of given.expenses.keys()) await addExpense(page, index)

  await test.step('before paying', async () => {
    const when = 'Before paying'
    await checkGroup(page, when, answers)
    await picture(page, 'group', false)
    await checkPeople(page, when, answers.balances.units, [])
    await checkApart(page, when, answers.balances.people, [])
    await checkMessage(page, answers)
    await checkSpending(page, when)
  })

  const { partPayment: part, afterPartPayment: after } = { ...given, ...answers }
  await test.step('after the part payment, and after a reload', async () => {
    await button(page, new RegExp(`^Mark paid: ${shown(part.from)} pays? ${inside(part.to)} `)).click()
    await page.getByLabel('Amount paid').fill(typed(part.amount))
    await button(dialog(page), 'Save').click()
    await expect(dialog(page)).toHaveCount(0)
    for (const when of ['After the part payment', 'After a reload']) {
      if (when === 'After a reload') await page.reload()
      await checkGroup(page, when, after)
      await checkMade(page, when, [part])
      await checkPeople(page, when, after.balances.units, [part])
      await checkSpending(page, when)
    }
    await picture(page, 'group-after-part-payment')
    await checkSplits(page, 'After a reload')
    await checkApart(page, 'After a reload', after.balances.people, [part])
  })

  await test.step('after paying everything', async () => {
    const when = 'After paying everything'
    // As many as the answers say, so one more or one fewer is noticed.
    for (let left = after.fewestPayments; left > 0; left--) {
      const open = button(page, /^Mark paid: /)
      await check(open, `${left} left to pay`).toHaveCount(left)
      await open.first().click()
      await button(dialog(page), 'Save').click()
      await expect(dialog(page)).toHaveCount(0)
    }
    const settled = Object.fromEntries(Object.keys(after.balances.units).map((unit) => [unit, 0]))
    await checkGroup(page, when, { balances: { people: {}, units: settled }, fewestPayments: 0, payments: [] })
    await check(list(page, 'Payments made').getByRole('listitem'), `${when}: payments made`).toHaveCount(
      1 + after.fewestPayments,
    )
    await picture(page, 'settled')
    await checkPeople(page, when, settled, [part, ...after.payments])
    await checkSpending(page, when)
  })
})

test('the script still gives the saved answers', () => {
  const copy = mkdtempSync(join(tmpdir(), 'trace-final-case-'))
  try {
    // Only the case and the script, so the answers can't come from the saved file.
    for (const name of ['case.json', 'answers.mjs']) copyFileSync(join(FOLDER, name), join(copy, name))
    execFileSync(process.execPath, [join(copy, 'answers.mjs')])
    expect(readFileSync(join(copy, 'answers.json'), 'utf8')).toBe(read('answers.json'))
  } finally {
    rmSync(copy, { recursive: true, force: true })
  }
})
