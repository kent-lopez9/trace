import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readdir, readFile, rm, symlink } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { extname, join, relative, resolve } from 'node:path'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'

const TEST_SITE = process.env.TRACE_SITE === 'test'
const BUILD = TEST_SITE ? '_site/trace/test' : 'dist/app'
const DATA = TEST_SITE ? 'trace-data-test' : 'trace-data'
const GROUPS = TEST_SITE ? 'trace-groups-test' : 'trace-groups'
/** The app as people had it before groups. */
const PUBLISHED = '138650f'

// Every amount here is worked out in centavos, apart from the app's own rules.
const BUDGET = 2_000_000
const VAN = 100_000
/** Everyone's part when it doesn't divide evenly: the first people get a centavo more. */
const equalParts = (total: number, people: number) =>
  Array.from({ length: people }, (_, i) => Math.floor(total / people) + (i < total % people ? 1 : 0))
const [VAN_MINE, VAN_BEA, VAN_CARLO] = equalParts(VAN, 3) as [number, number, number]

function pesos(centavos: number): string {
  const whole = String(Math.floor(centavos / 100)).replace(/\B(?=(\d{3})+$)/g, ',')
  const rest = centavos % 100
  return `₱${whole}${rest === 0 ? '' : `.${String(rest).padStart(2, '0')}`}`
}

/**
 * Moves the phone's clock, which then keeps running. Without this, a test that starts just before
 * midnight would end in another day, or in a month with nothing spent.
 */
async function setClock(context: BrowserContext, local: string) {
  await context.addInitScript((shift) => {
    const Real = Date
    window.Date = class extends Real {
      constructor(...given: unknown[]) {
        super(...((given.length > 0 ? given : [Real.now() + shift]) as [number]))
      }
      static now = () => Real.now() + shift
    } as DateConstructor
  }, new Date(local).getTime() - Date.now())
}

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true })
const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true })
const bar = (page: Page, name: string) => page.getByRole('navigation').getByRole('button', { name, exact: true })
const left = (page: Page) => page.locator('.card .big')
const stored = (page: Page, key: string) => page.evaluate((k) => localStorage.getItem(k), key)

async function setUp(page: Page, name = 'Alex') {
  await button(page, 'Get started').click()
  await page.getByLabel('Your name').fill(name)
  await button(page, 'Continue').click()
  await page.getByLabel('Monthly budget in pesos').fill(String(BUDGET / 100))
  await button(page, 'Start using Trace').click()
  await expect(left(page)).toHaveText(pesos(BUDGET))
}

async function typeAmount(page: Page, centavos: number) {
  for (const key of String(centavos / 100)) await button(page, key).click()
}

async function addPersonal(page: Page, note: string, centavos: number) {
  await button(page, 'Add expense').click()
  await typeAmount(page, centavos)
  await page.getByRole('radio', { name: 'Food' }).check()
  await page.getByLabel('Note (optional)').fill(note)
  await button(page, 'Save expense').click()
  await expect(button(page, new RegExp(`^${note}`))).toBeVisible()
}

/** Makes a group of three through the screens, from any main screen. */
async function createGroup(page: Page) {
  await bar(page, 'Groups').click()
  await button(page, /^(Create a group|New group)$/).click()
  await page.getByLabel('Group name').fill('Tagaytay trip')
  for (const name of ['Bea', 'Carlo']) {
    await page.getByLabel("Person's name").fill(name)
    await button(page, 'Add').click()
  }
  await button(page, 'Create group').click()
  await expect(heading(page, 'Tagaytay trip')).toBeVisible()
}

async function addShared(page: Page, description: string, centavos: number) {
  await button(page, 'Add group expense').click()
  await typeAmount(page, centavos)
  await page.getByLabel('What for').fill(description)
  await button(page, 'Save expense').click()
  await expect(page.getByRole('list', { name: 'Expenses' })).toContainText(description)
}

async function payInFull(page: Page, name: string) {
  await button(page, name).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

async function serviceWorkerReady(page: Page) {
  await page.evaluate(() =>
    Promise.race([
      navigator.serviceWorker.ready,
      new Promise((_, fail) => setTimeout(() => fail(new Error('no service worker')), 5000)),
    ]),
  )
}

/** Saves a backup through Settings, which must be open, and returns its path. */
async function backUp(page: Page) {
  // Desktop browsers may offer a share sheet, which a test can't drive.
  await page.evaluate(() => Object.defineProperty(navigator, 'canShare', { value: undefined }))
  const download = page.waitForEvent('download')
  await button(page, /^Back up/).click()
  return (await download).path()
}

for (const [when, clock] of [
  ['on the last day of a month', '2027-02-28T12:00'],
  ['just after New Year', '2027-01-01T00:05'],
  ['just before New Year', '2026-12-31T23:50'],
] as const) {
  test(`a shared expense needs only an amount, a description and Save, ${when}`, async ({ page, context }) => {
    await setClock(context, clock)
    await page.goto('./')
    await setUp(page)
    await createGroup(page)

    await button(page, 'Add group expense').click()
    const presets = async () => {
      await expect(button(page, /^Paid by/)).toHaveText(/^Paid by\s*You$/)
      await expect(button(page, /^Split/)).toHaveText(/^Split\s*Equally, all 3$/)
      await expect(page.getByLabel('Date')).toHaveValue(clock.slice(0, 10))
    }
    await presets()
    await typeAmount(page, VAN)
    await page.getByLabel('What for').fill('Van')
    await presets()
    await button(page, 'Save expense').click()

    await expect(page.locator('.card')).toContainText('You are owed')
    await expect(left(page)).toHaveText(pesos(VAN - VAN_MINE))
    await expect(page.getByRole('list', { name: 'Expenses' }).getByRole('button')).toHaveText(
      new RegExp(`Van.*You paid.*${pesos(VAN)}.*Today`),
    )

    await bar(page, 'Home').click()
    await expect(left(page)).toHaveText(pesos(BUDGET - VAN_MINE))
    await expect(page.locator('.card')).toContainText(`${pesos(VAN_MINE)} spent of ${pesos(BUDGET)}`)
    const row = button(page, /^Van/)
    await expect(row).toContainText('Your share · Tagaytay trip')
    await expect(row.locator('.expense-amount')).toHaveText(`${pesos(VAN_MINE)}Today`)

    await bar(page, 'History').click()
    await expect(row.locator('.expense-amount')).toHaveText(`${pesos(VAN_MINE)}of ${pesos(VAN)}`)
    await expect(page.locator('section', { has: heading(page, 'Today') }).locator('.between')).toContainText(
      pesos(VAN_MINE),
    )

    await bar(page, 'Insights').click()
    await page.getByRole('radio', { name: 'Month' }).check()
    await expect(page.locator('.donut-total')).toHaveText(pesos(VAN_MINE))
    await expect(page.getByRole('list', { name: 'By category' })).toHaveText(`Food${pesos(VAN_MINE)}`)
    await expect(page.getByText('From groups, already included').locator('..')).toContainText(pesos(VAN_MINE))
  })
}

test('a group opens, changes and keeps its changes with the network off', async ({ page, context }) => {
  await setClock(context, '2027-03-10T12:00')
  await page.goto('./')
  await setUp(page)
  await createGroup(page)
  await addShared(page, 'Van', VAN)
  await serviceWorkerReady(page)
  await context.setOffline(true)
  await page.reload()

  await bar(page, 'Groups').click()
  await button(page, /^Tagaytay trip/).click()
  const SNACKS = 30_000
  const [snacksMine, snacksBea, snacksCarlo] = equalParts(SNACKS, 3) as [number, number, number]
  await addShared(page, 'Snacks', SNACKS)
  await payInFull(page, `Mark paid: Bea pays you ${pesos(VAN_BEA + snacksBea)}`)

  await page.reload()
  await expect(page.getByRole('list', { name: 'Expenses' }).getByRole('listitem')).toHaveCount(2)
  await expect(page.getByRole('list', { name: 'Expenses' })).toContainText('Snacks')
  await expect(page.getByRole('list', { name: 'Payments made' })).toContainText(
    `Bea paid you${pesos(VAN_BEA + snacksBea)}`,
  )
  await expect(heading(page, '1 payment settles everything')).toBeVisible()
  await expect(button(page, `Mark paid: Carlo pays you ${pesos(VAN_CARLO + snacksCarlo)}`)).toBeVisible()
  await bar(page, 'Home').click()
  // Being paid back is not spending, so only the two shares count.
  await expect(left(page)).toHaveText(pesos(BUDGET - VAN_MINE - snacksMine))
})

test('a backup brings a group, its balances and your spending back', async ({ page, context }) => {
  await setClock(context, '2027-03-10T12:00')
  const LUNCH = 15_000
  await page.goto('./')
  await setUp(page)
  await addPersonal(page, 'Lunch', LUNCH)
  await createGroup(page)
  await addShared(page, 'Van', VAN)
  await payInFull(page, `Mark paid: Bea pays you ${pesos(VAN_BEA)}`)

  const asBefore = async () => {
    await bar(page, 'Home').click()
    await expect(heading(page, 'Good afternoon, Alex')).toBeVisible()
    await expect(left(page)).toHaveText(pesos(BUDGET - LUNCH - VAN_MINE))
    await expect(button(page, /^Lunch/)).toBeVisible()
    await bar(page, 'Groups').click()
    await button(page, /^Tagaytay trip/).click()
    await expect(left(page)).toHaveText(pesos(VAN_CARLO))
    const balances = page.getByRole('list', { name: 'Balances' })
    await expect(balances.getByRole('button', { name: /^You/ })).toContainText(`${pesos(VAN_CARLO)}are owed`)
    await expect(balances.getByRole('button', { name: /^Bea/ })).toContainText('settled up')
    await expect(balances.getByRole('button', { name: /^Carlo/ })).toContainText(`${pesos(VAN_CARLO)}owes`)
    await expect(page.getByRole('list', { name: 'Payments made' })).toContainText(`Bea paid you${pesos(VAN_BEA)}`)
  }
  await asBefore()
  const before = JSON.parse((await stored(page, GROUPS))!)

  await bar(page, 'Home').click()
  await button(page, 'Settings').click()
  const backup = await backUp(page)
  await page.evaluate(() => localStorage.clear())
  await page.goto('./')
  await page.reload()
  await setUp(page, 'Someone else')
  await bar(page, 'Groups').click()
  await expect(page.getByText(/^No groups yet/)).toBeVisible()

  await button(page, 'Settings').click()
  await page.getByLabel(/^Restore/).setInputFiles(backup)
  await expect(page.getByText('It has 1 expense and 1 group.')).toBeVisible()
  await button(page, 'Replace my data').click()
  await expect(page.getByText('Backup restored.')).toBeVisible()
  await asBefore()
  expect(JSON.parse((await stored(page, GROUPS))!)).toEqual(before)
  await page.reload()
  await asBefore()
})

test('an old backup says the group stays, and it does', async ({ page, context }) => {
  await setClock(context, '2027-03-10T12:00')
  await page.goto('./')
  await setUp(page)
  await createGroup(page)
  await addShared(page, 'Van', VAN)
  const group = await stored(page, GROUPS)

  const TAXI = 25_000
  const expense = { id: 'taxi', amount: TAXI, category: 'transport', date: '2027-03-09', note: 'Taxi', createdAt: 1 }
  const data = {
    version: 1,
    name: 'Alex',
    theme: 'light',
    onboarded: true,
    budgets: { '2027-03': BUDGET },
    expenses: [expense],
  }
  await bar(page, 'Home').click()
  await button(page, 'Settings').click()
  await page.getByLabel(/^Restore/).setInputFiles({
    name: 'trace-backup-2027-03-09.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ app: 'trace', data })),
  })
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('It has 1 expense.')
  await expect(dialog).toContainText('This backup has no groups, so your 1 group will stay as it is.')
  await button(page, 'Replace my data').click()
  await expect(page.getByText('Backup restored.')).toBeVisible()
  expect(await stored(page, GROUPS)).toBe(group)

  await page.reload()
  await bar(page, 'Home').click()
  await expect(left(page)).toHaveText(pesos(BUDGET - TAXI - VAN_MINE))
  await expect(button(page, /^Taxi/)).toBeVisible()
  await bar(page, 'Groups').click()
  await expect(button(page, /^Tagaytay trip/)).toContainText(`${pesos(VAN - VAN_MINE)}owed to you`)
})

function hasPublishedVersion(): boolean {
  try {
    execFileSync('git', ['cat-file', '-e', `${PUBLISHED}^{commit}`], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
}

/** Builds the app as it was published into this folder, and returns where it is. */
async function buildPublished(folder: string): Promise<string> {
  const code = join(folder, 'code')
  await mkdir(code)
  execFileSync('git', ['archive', '--format=tar', '-o', join(folder, 'code.tar'), PUBLISHED])
  execFileSync('tar', ['-xf', join(folder, 'code.tar'), '-C', code])
  await symlink(resolve('node_modules'), join(code, 'node_modules'))
  // TRACE_SITE carries over, so the test site is updated from an older test site.
  execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build'], { cwd: code, stdio: 'pipe' })
  return join(code, BUILD)
}

/** Serves one folder at a time at the same address, like a site that gets a new version. */
function serve(folder: string) {
  let site = folder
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
  return {
    address: `http://localhost:${(server.address() as AddressInfo).port}/`,
    publish: (next: string) => {
      site = next
    },
    close: () => server.close(),
  }
}

test('the published app updates in place, and going back to it leaves groups alone', async ({ page, context }) => {
  test.skip(Boolean(process.env.TRACE_URL), 'needs local builds it can swap')
  test.skip(!hasPublishedVersion(), `needs commit ${PUBLISHED}, which a shallow clone leaves out`)
  // Includes building the old version.
  test.setTimeout(60_000)
  await setClock(context, '2027-03-10T12:00')
  const LUNCH = 15_000
  const FARE = 8_000
  const COFFEE = 12_000
  const folder = await mkdtemp(join(tmpdir(), 'trace-'))
  const old = await buildPublished(folder)
  const site = serve(old)

  const readable = (tab: Page) => expect(tab.getByText("Trace can't read your saved data")).toHaveCount(0)
  /** Reloads until the other version is in charge, told apart by what is in the bottom bar. */
  const arrives = (button: 'Groups' | 'Settings') =>
    expect(async () => {
      await page.reload()
      await expect(bar(page, button)).toBeVisible({ timeout: 500 })
    }).toPass({ timeout: 15_000, intervals: [250] })

  try {
    await page.goto(site.address)
    await setUp(page)
    await addPersonal(page, 'Lunch', LUNCH)
    await serviceWorkerReady(page)
    await expect(bar(page, 'Settings')).toBeVisible()
    await bar(page, 'Settings').click()
    const oldBackup = await backUp(page)
    await bar(page, 'Home').click()
    const oldTab = await context.newPage()
    await oldTab.goto(site.address)
    await expect(left(oldTab)).toHaveText(pesos(BUDGET - LUNCH))
    const personal = await stored(page, DATA)

    site.publish(resolve(BUILD))
    await arrives('Groups')
    await expect(heading(page, 'Good afternoon, Alex')).toBeVisible()
    await expect(left(page)).toHaveText(pesos(BUDGET - LUNCH))
    await expect(button(page, /^Lunch/)).toBeVisible()
    await bar(page, 'Groups').click()
    await expect(page.getByText(/^No groups yet/)).toBeVisible()
    expect(await stored(page, DATA)).toBe(personal)
    expect(await stored(page, GROUPS)).toBeNull()

    await createGroup(page)
    await addShared(page, 'Van', VAN)
    await bar(page, 'Home').click()
    await expect(left(page)).toHaveText(pesos(BUDGET - LUNCH - VAN_MINE))
    // A group is no reason to touch what older copies read.
    expect(await stored(page, DATA)).toBe(personal)
    const groups = await stored(page, GROUPS)
    expect(groups).toContain('Van')

    // A tab left open from before the update still runs the old version.
    await expect(bar(oldTab, 'Settings')).toBeVisible()
    await readable(oldTab)
    await addPersonal(oldTab, 'Fare', FARE)
    await expect(left(oldTab)).toHaveText(pesos(BUDGET - LUNCH - FARE))
    expect(await stored(oldTab, GROUPS)).toBe(groups)
    await expect(left(page)).toHaveText(pesos(BUDGET - LUNCH - FARE - VAN_MINE))

    // A backup made by the old version leaves the group alone too.
    await button(page, 'Settings').click()
    await page.getByLabel(/^Restore/).setInputFiles(oldBackup)
    await expect(page.getByRole('dialog')).toContainText('your 1 group will stay as it is')
    await button(page, 'Replace my data').click()
    await expect(page.getByText('Backup restored.')).toBeVisible()
    expect(await stored(page, GROUPS)).toBe(groups)
    await bar(page, 'Home').click()
    await expect(left(page)).toHaveText(pesos(BUDGET - LUNCH - VAN_MINE))

    site.publish(old)
    await arrives('Settings')
    await readable(page)
    await expect(left(page)).toHaveText(pesos(BUDGET - LUNCH))
    await addPersonal(page, 'Coffee', COFFEE)
    await page.reload()
    await readable(page)
    await expect(left(page)).toHaveText(pesos(BUDGET - LUNCH - COFFEE))
    expect(await stored(page, GROUPS)).toBe(groups)

    site.publish(resolve(BUILD))
    await arrives('Groups')
    await expect(left(page)).toHaveText(pesos(BUDGET - LUNCH - COFFEE - VAN_MINE))
    await bar(page, 'Groups').click()
    await expect(button(page, /^Tagaytay trip/)).toContainText(`${pesos(VAN - VAN_MINE)}owed to you`)
  } finally {
    site.close()
    await rm(folder, { recursive: true, force: true })
  }
})

/** A group with everything a screen can show: a couple, someone who left, a receipt and a payment. */
function fullGroup() {
  const person = (id: string, name: string, more = {}) => ({ id, name, unit: null, left: false, ...more })
  return {
    id: 'trip',
    name: 'Tagaytay trip',
    members: [
      person('me', ''),
      person('bea', 'Bea'),
      person('carlo', 'Carlo', { unit: 'pair' }),
      person('dina', 'Dina', { unit: 'pair' }),
      person('enzo', 'Enzo', { left: true }),
      person('fely', 'Fely'),
    ],
    expenses: [
      {
        id: 'van',
        description: 'Van',
        amount: 100_000,
        date: '2027-03-02',
        category: 'transport',
        payers: [{ memberId: 'me', amount: 100_000 }],
        split: { kind: 'equal', memberIds: ['me', 'bea', 'carlo', 'dina', 'enzo'] },
        createdAt: 1,
      },
      {
        id: 'dinner',
        description: 'Dinner',
        amount: 66_000,
        date: '2027-03-03',
        category: 'food',
        payers: [
          { memberId: 'me', amount: 50_000 },
          { memberId: 'bea', amount: 16_000 },
        ],
        split: {
          kind: 'items',
          items: [
            { id: 'soup', name: 'Soup', amount: 40_000, memberIds: ['me', 'bea', 'carlo', 'dina'] },
            { id: 'rice', name: 'Rice', amount: 20_000, memberIds: ['bea', 'carlo'] },
          ],
        },
        createdAt: 2,
      },
    ],
    payments: [{ id: 'paid', from: 'bea', to: 'me', amount: 5_000, date: '2027-03-04', createdAt: 3 }],
    createdAt: 1,
  }
}

/** Starts Trace with this appearance and the full group. */
async function openFull(page: Page, theme: 'light' | 'dark') {
  const data = { version: 1, name: 'Alex', theme, onboarded: true, budgets: {}, expenses: [] }
  await page.goto('./')
  await page.evaluate(
    ([dataKey, groupsKey, personal, groups]) => {
      localStorage.setItem(dataKey!, personal!)
      localStorage.setItem(groupsKey!, groups!)
    },
    [DATA, GROUPS, JSON.stringify(data), JSON.stringify({ version: 1, groups: [fullGroup()] })],
  )
  await page.reload()
}

/** What is wrong with the open dialog, or with the whole screen when there is none. */
const look = (page: Page, theme: 'light' | 'dark') =>
  page.evaluate((theme) => {
    const problems: string[] = []
    const dialog = document.querySelector('dialog[open]')
    const root = dialog ?? document.body
    const nameOf = (e: Element) =>
      (e.getAttribute('aria-label') || e.textContent || e.getAttribute('type') || e.tagName).trim().slice(0, 40)

    const pageWidth = document.documentElement.scrollWidth
    if (pageWidth > innerWidth) problems.push(`the page is ${pageWidth}px wide`)
    if (dialog && dialog.scrollWidth > dialog.clientWidth) problems.push('the dialog scrolls sideways')

    for (const control of root.querySelectorAll('button, a, input, select, textarea')) {
      // Tapping anywhere on a label works, so it is the label that must be large enough.
      const box = (control.closest('label') ?? control).getBoundingClientRect()
      if (box.width > 0 && Math.min(box.width, box.height) < 43.9) {
        problems.push(`${nameOf(control)} is ${Math.round(box.width)} by ${Math.round(box.height)}px`)
      }
      if (box.left < -0.5 || box.right > innerWidth + 0.5) problems.push(`${nameOf(control)} is off the side`)
    }

    type Color = [number, number, number, number]
    const read = (text: string): Color => {
      const parts = /^rgba?\(([^)]+)\)$/.exec(text)?.[1]!.split(/[\s,/]+/).map(Number)
      if (!parts || parts.some(Number.isNaN)) throw new Error(`can't read the colour ${text}`)
      return [parts[0]!, parts[1]!, parts[2]!, parts[3] ?? 1]
    }
    const over = ([r, g, b, a]: Color, [x, y, z]: Color): Color => [
      r * a + x * (1 - a),
      g * a + y * (1 - a),
      b * a + z * (1 - a),
      1,
    ]
    const light = (color: Color) => {
      const [r, g, b] = color.slice(0, 3).map((v) => {
        const c = v / 255
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
    }
    const behind = (element: Element | null): Color => {
      if (!element) return [255, 255, 255, 1]
      const color = read(getComputedStyle(element).backgroundColor)
      return color[3] === 1 ? color : over(color, behind(element.parentElement))
    }
    let texts = 0
    const check = (element: Element, text: string, style: CSSStyleDeclaration, ownOpacity = '1') => {
      const back = behind(element)
      let color = read(style.color)
      color = [color[0], color[1], color[2], color[3] * Number(ownOpacity)]
      for (let e: Element | null = element; e; e = e.parentElement) {
        color = [color[0], color[1], color[2], color[3] * Number(getComputedStyle(e).opacity)]
      }
      const [a, b] = [light(over(color, back)), light(back)]
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
      texts++
      if (ratio < 4.5) problems.push(`"${text.slice(0, 40)}" has a contrast of ${ratio.toFixed(2)}`)
    }
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    while (walk.nextNode()) {
      const text = walk.currentNode.textContent!.trim()
      const element = walk.currentNode.parentElement!
      // Buttons that can't be used now are meant to look faded.
      if (text === '' || !element.checkVisibility() || element.closest('script, style, :disabled')) continue
      // The page behind an open dialog is not what is being read.
      if (!dialog && element.closest('dialog')) continue
      check(element, text, getComputedStyle(element))
    }
    for (const field of root.querySelectorAll<HTMLInputElement>('input, textarea')) {
      if (['radio', 'checkbox', 'file'].includes(field.type)) continue
      if (field.value !== '') check(field, field.value, getComputedStyle(field))
      else if (field.placeholder) {
        const style = getComputedStyle(field, '::placeholder')
        // Faded apart from its field, so its own opacity counts too.
        check(field, field.placeholder, style, style.opacity)
      }
    }
    if (texts === 0) problems.push('there was no text to check')

    const shown = document.documentElement.dataset.theme
    const ground = light(behind(root))
    if (shown !== theme) problems.push(`the theme is ${shown}`)
    if (theme === 'dark' ? ground > 0.05 : ground < 0.8) problems.push(`the background isn't ${theme}`)
    return [...new Set(problems)]
  }, theme)

for (const theme of ['light', 'dark'] as const) {
  test(`group screens and dialogs fit a small phone and are readable in ${theme}`, async ({ page, context }) => {
    await setClock(context, '2027-03-10T12:00')
    await page.setViewportSize({ width: 320, height: 568 })
    // The phone is set the other way, so only Trace's own setting can give this theme.
    await page.emulateMedia({ colorScheme: theme === 'dark' ? 'light' : 'dark' })
    await openFull(page, theme)

    const screen = async (title: string) => {
      await expect(heading(page, title)).toBeVisible()
      await expect(page.getByRole('dialog')).toHaveCount(0)
      expect(await look(page, theme), title).toEqual([])
    }
    const dialog = async (title: string) => {
      await expect(page.getByRole('dialog').getByRole('heading', { name: title, exact: true })).toBeVisible()
      expect(await look(page, theme), title).toEqual([])
    }
    const press = (name: string | RegExp) => button(page, name).click()
    const inDialog = (name: string | RegExp) =>
      page.getByRole('dialog').getByRole('button', { name, exact: true }).click()

    // An address of a group that isn't there leads to the list.
    await page.goto('./#/group/gone')
    await expect(page).toHaveURL(/#\/groups$/)
    await screen('Groups')
    await press('New group')
    await screen('New group')
    await page.getByLabel("Person's name").fill('Bea')
    await press('Add')
    await press('Add')
    await press('Create group')
    await expect(page.getByText('Give the group a name.')).toBeVisible()
    await screen('New group')
    await press('Close')

    await press(/^Tagaytay trip/)
    await screen('Tagaytay trip')
    await press(/^Mark paid: Bea/)
    await dialog('Bea pays you')
    await page.getByLabel('Amount paid').fill('99999')
    await inDialog('Save')
    await expect(page.getByText(/^That's too much\./)).toBeVisible()
    await dialog('Bea pays you')
    await inDialog('Cancel')

    await press('Add group expense')
    await screen('Add to Tagaytay trip')
    await press('Save expense')
    await expect(page.getByText('Enter an amount.')).toBeVisible()
    await screen('Add to Tagaytay trip')
    await press(/^Category/)
    await dialog('Category')
    await inDialog('Cancel')
    await press(/^Paid by/)
    await dialog('Who paid?')
    await inDialog('Several people')
    await dialog('How much did each pay?')
    await inDialog('Cancel')
    await press(/^Split/)
    for (const kind of ['Equally', 'Exact amounts', 'Shares', 'Item by item']) {
      await page.getByRole('radio', { name: kind }).check()
      await dialog('How is it split?')
    }
    await inDialog('Add item')
    await dialog('Add an item')
    await inDialog('Cancel')
    await inDialog('Cancel')
    await press('Close')

    await page.getByRole('list', { name: 'Expenses' }).getByRole('button', { name: /^Dinner/ }).click()
    await screen('Edit group expense')
    await press(/^Split/)
    await dialog('How is it split?')
    await inDialog(/^Soup/)
    await dialog('Edit Soup')
    await inDialog('Cancel')
    await inDialog('Cancel')
    await press('Close')

    // Without sharing or copying, the text is shown to be copied by hand.
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'share', { value: undefined })
      Object.defineProperty(navigator, 'clipboard', { value: undefined })
    })
    await press('Share who owes what')
    await dialog('Copy this to share it')
    await inDialog('Close')

    const balances = page.getByRole('list', { name: 'Balances' })
    await balances.getByRole('button', { name: /^Bea/ }).click()
    await screen('Bea')
    await press('Back')
    await balances.getByRole('button', { name: /^Carlo & Dina/ }).click()
    await screen('Carlo & Dina')
    await press('Back')

    await press('Edit group')
    await screen('Edit group')
    await press(/^Group name/)
    await dialog('Group name')
    await inDialog('Cancel')
    await press(/^Carlo/)
    await dialog('Carlo')
    await inDialog(/^Name/)
    await dialog('Rename Carlo')
    await inDialog('Cancel')
    await inDialog('Remove from group')
    await dialog('Remove Carlo?')
    await inDialog('Cancel')
    await inDialog(/^Settling together/)
    await dialog('Who does Carlo settle with?')
    await inDialog('Settle separately')
    await dialog('Settle separately?')
    await inDialog('Cancel')
    await inDialog('Cancel')
    await inDialog('Close')
    await press('Delete group')
    await dialog('Delete Tagaytay trip?')
    await inDialog('Cancel')

    // The message after a change, over the screen.
    await press(/^Enzo/)
    await dialog('Enzo')
    await inDialog('Bring back')
    await expect(page.getByText('Enzo is back in the group')).toBeVisible()
    await screen('Edit group')

    // Another tab removes someone while their dialog is open here.
    await press(/^Fely/)
    await dialog('Fely')
    const otherTab = await context.newPage()
    await otherTab.goto('./')
    await otherTab.evaluate((key) => {
      const data = JSON.parse(localStorage.getItem(key)!)
      data.groups[0].members = data.groups[0].members.filter((m: { id: string }) => m.id !== 'fely')
      localStorage.setItem(key, JSON.stringify(data))
    }, GROUPS)
    await otherTab.close()
    await dialog('Fely was removed')
    await inDialog('Close')

    const reopenWith = async (groups: string) => {
      await page.evaluate(([key, value]) => localStorage.setItem(key!, value!), [GROUPS, groups])
      await page.goto('./#/groups')
      await page.reload()
    }
    await reopenWith(JSON.stringify({ version: 1, groups: [] }))
    await expect(page.getByText(/^No groups yet/)).toBeVisible()
    await screen('Groups')
    await reopenWith('not groups')
    await expect(heading(page, "Trace can't read your groups")).toBeVisible()
    await press('Start fresh')
    await expect(page.getByText(/^This erases the groups on this phone/)).toBeVisible()
    await screen('Groups')
  })
}

test('Settings opens from every main screen and goes back to it', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await openFull(page, 'light')
  for (const tab of ['Home', 'History', 'Insights', 'Groups']) {
    await bar(page, tab).click()
    await expect(bar(page, tab)).toHaveAttribute('aria-current', 'page')
    await button(page, 'Settings').click()
    await expect(heading(page, 'Settings')).toBeVisible()
    await expect(page.getByRole('navigation').locator('[aria-current]')).toHaveCount(0)
    await page.goBack()
    await expect(bar(page, tab)).toHaveAttribute('aria-current', 'page')
  }
})

test('groups are saved only under their own key, and only once there is one', async ({ page, context }) => {
  await setClock(context, '2027-03-10T12:00')
  // What the other site on this address would have saved. It must not be read or changed.
  const otherKey = TEST_SITE ? 'trace-groups' : 'trace-groups-test'
  const other = JSON.stringify({ version: 1, groups: [{ ...fullGroup(), name: 'Other site' }] })
  await page.goto('./')
  await page.evaluate(([key, value]) => localStorage.setItem(key!, value!), [otherKey, other])
  await page.reload()
  const keys = () => page.evaluate(() => Object.keys(localStorage).sort())
  const before = [DATA, otherKey].sort()

  await setUp(page)
  await bar(page, 'Groups').click()
  await expect(page.getByText(/^No groups yet/)).toBeVisible()
  await expect(page.getByText('Other site')).toHaveCount(0)
  await button(page, 'Create a group').click()
  await page.getByLabel('Group name').fill('Not saved')
  await button(page, 'Close').click()
  await expect(page.getByText(/^No groups yet/)).toBeVisible()
  expect(await keys()).toEqual(before)
  const personal = await stored(page, DATA)

  await createGroup(page)
  await addShared(page, 'Van', VAN)
  expect(await keys()).toEqual([...before, GROUPS].sort())
  expect(await stored(page, GROUPS)).toContain('Tagaytay trip')
  expect(await stored(page, DATA)).toBe(personal)
  expect(await stored(page, otherKey)).toBe(other)
})

test('nothing about a group leaves the phone or shows in the address', async ({ page, context }) => {
  test.skip(Boolean(process.env.TRACE_URL), 'needs the list of files in the local build')
  const requests: string[] = []
  const addresses: string[] = []
  // From the whole browser, so the service worker's requests are seen too.
  context.on('request', (r) => requests.push(`${r.method()} ${r.url()}${r.postData() === null ? '' : ' with a body'}`))
  page.on('websocket', (socket) => requests.push(`SOCKET ${socket.url()}`))
  page.on('framenavigated', (frame) => addresses.push(frame.url()))

  await setClock(context, '2027-03-10T12:00')
  await page.goto('./')
  const home = page.url()
  await setUp(page)
  await serviceWorkerReady(page)
  await createGroup(page)
  await addShared(page, 'Van', VAN)
  await payInFull(page, `Mark paid: Bea pays you ${pesos(VAN_BEA)}`)
  await page.getByRole('list', { name: 'Expenses' }).getByRole('button').click()
  await page.getByLabel('What for').fill('Van and driver')
  await button(page, 'Save changes').click()
  await page.getByRole('list', { name: 'Balances' }).getByRole('button', { name: /^Carlo/ }).click()
  await expect(heading(page, 'Carlo')).toBeVisible()
  await button(page, 'Back').click()
  await button(page, 'Edit group').click()
  await button(page, /^Carlo/).click()
  await button(page, /^Settling together/).click()
  await page.getByRole('checkbox', { name: 'Bea' }).check()
  await button(page, 'Save').click()
  await expect(button(page, /^Carlo/)).toContainText('Settles with Bea')
  for (const tab of ['Home', 'History', 'Insights']) {
    await bar(page, tab).click()
    await expect(bar(page, tab)).toHaveAttribute('aria-current', 'page')
  }
  await page.goto('./#/groups')
  await button(page, /^Tagaytay trip/).click()
  await button(page, 'Edit group').click()
  await button(page, 'Delete group').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete group' }).click()
  await expect(page.getByText(/^No groups yet/)).toBeVisible()

  expect(requests.length).toBeGreaterThan(0)
  // Only files that are in the build: a server would also be told any other address.
  const files = (await readdir(BUILD, { recursive: true, withFileTypes: true }))
    .filter((f) => f.isFile())
    .map((f) => relative(BUILD, join(f.parentPath, f.name)))
  const own = new Set(['', ...files].map((f) => `GET ${home}${f}`))
  expect(requests.filter((r) => !own.has(r))).toEqual([])
  // Ids are random, so every address must be one of these, with no room for a name or an amount.
  const id = '[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}'
  const allowed = new RegExp(
    `^(#/(home|history|insights|groups|settings|group/new|group/${id}(/(add|people|edit/${id}|person/(me|${id})))?))?$`,
  )
  const places = addresses.map((a) => a.replace(home, ''))
  expect(places.filter((p) => !allowed.test(p))).toEqual([])
  for (const page of ['/add', '/people', '/edit/', '/person/']) {
    expect(places.some((p) => p.includes(page)), page).toBe(true)
  }
})
