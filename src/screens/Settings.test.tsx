import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { backupText } from '../data/backup'
import { GROUPS_KEY, readGroups, saveGroups } from '../data/groupStorage'
import { loadData, saveData, STORAGE_KEY } from '../data/storage'
import { monthOf, toDateKey } from '../domain/dates'
import { appData, expense, group } from '../test-data'

const config = vi.hoisted(() => ({ FEEDBACK_URL: '', TEST_SITE: false }))
vi.mock('../config', () => config)

beforeEach(() => {
  config.FEEDBACK_URL = ''
  config.TEST_SITE = false
  saveData(appData({ name: 'Alex', expenses: [expense('2026-12-01', 5)] }))
  history.replaceState(null, '', '#/settings')
})

const press = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }))
const stored = () => {
  const result = loadData()
  return result.ok ? result.data : null
}
const restore = (text: string) =>
  userEvent.upload(
    screen.getByLabelText(/Restore/),
    new File([text], 'backup.json', { type: 'application/json' }),
  )

test('name and budget can be changed', async () => {
  render(<App />)
  await press(/^Name/)
  const name = screen.getByRole('textbox', { name: 'Your name' })
  await userEvent.clear(name)
  await userEvent.type(name, 'Sam')
  await press('Save name')
  await press(/^Monthly budget/)
  await userEvent.type(screen.getByRole('textbox', { name: 'Monthly budget in pesos' }), 'abc')
  await press('Save budget')
  expect(screen.getByText('Enter an amount above zero.')).toBeInTheDocument()
  await userEvent.clear(screen.getByRole('textbox', { name: 'Monthly budget in pesos' }))
  await userEvent.type(screen.getByRole('textbox', { name: 'Monthly budget in pesos' }), '15000')
  await press('Save budget')
  expect(stored()).toMatchObject({
    name: 'Sam',
    budgets: { [monthOf(toDateKey(new Date()))]: 1500000 },
  })
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('closing a dialog returns to the button that opened it', async () => {
  render(<App />)
  await press(/^Name/)
  await press('Cancel')
  expect(screen.getByRole('button', { name: /^Name/ })).toHaveFocus()
})

test('appearance can be fixed or follow the phone', async () => {
  let phoneIsDark = false
  let phoneChanged = () => {}
  window.matchMedia = ((query: string) => ({
    get matches() {
      return phoneIsDark
    },
    media: query,
    addEventListener: (_: string, listener: () => void) => (phoneChanged = listener),
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia
  render(<App />)
  const theme = () => document.documentElement.dataset.theme
  expect(screen.getByRole('radio', { name: 'Use phone' })).toBeChecked()
  expect(theme()).toBe('light')
  phoneIsDark = true
  act(() => phoneChanged())
  expect(theme()).toBe('dark')
  await userEvent.click(screen.getByRole('radio', { name: 'Light' }))
  expect(theme()).toBe('light')
  await userEvent.click(screen.getByRole('radio', { name: 'Dark' }))
  expect(theme()).toBe('dark')
  expect(stored()?.theme).toBe('dark')
})

test('restoring asks first, and Cancel changes nothing', async () => {
  const backup = appData({
    name: 'Old me',
    expenses: [expense('2026-11-01', 1), expense('2026-11-02', 2), expense('2026-11-03', 3)],
  })
  render(<App />)
  await restore(backupText(backup))
  const question = 'Replace your data with this backup? It has 3 expenses.'
  expect(await screen.findByText(question)).toBeInTheDocument()
  await press('Cancel')
  expect(stored()?.name).toBe('Alex')
  await restore(backupText(backup))
  await screen.findByText(question)
  await press('Replace my data')
  expect(stored()).toEqual(backup)
  expect(screen.getByText('Backup restored.')).toBeInTheDocument()
})

test('a file that cannot be restored says why and changes nothing', async () => {
  render(<App />)
  await restore('hello')
  expect(await screen.findByText("This isn't a Trace backup file.")).toBeInTheDocument()
  await restore(JSON.stringify({ app: 'trace', data: { version: 2 } }))
  expect(
    await screen.findByText(
      'This backup is from a newer version of Trace. Close Trace fully, open it again, then try again.',
    ),
  ).toBeInTheDocument()
  expect(stored()?.name).toBe('Alex')
})

test('feedback appears only once there is a form to open', () => {
  const { unmount } = render(<App />)
  expect(screen.queryByRole('link', { name: /Send feedback/ })).not.toBeInTheDocument()
  unmount()
  config.FEEDBACK_URL = 'https://forms.example/trace'
  render(<App />)
  const link = screen.getByRole('link', { name: /Send feedback/ })
  expect(link).toHaveAttribute('href', 'https://forms.example/trace')
  expect(link).toHaveAttribute('target', '_blank')
  expect(link).toHaveAttribute('rel', 'noopener noreferrer')
})

test('explains how to add Trace to the home screen', async () => {
  render(<App />)
  await press(/Add to home screen/)
  expect(screen.getByText(/before you add expenses/)).toBeInTheDocument()
  expect(screen.getByText(/Already added some\?/)).toBeInTheDocument()
  expect(screen.getByText(/menu beside the address/)).toBeInTheDocument()
})

test('the test site says so, and the real one does not', () => {
  const note = /This is the test version of Trace/
  const { unmount } = render(<App />)
  expect(screen.queryByText(note)).not.toBeInTheDocument()
  unmount()
  config.TEST_SITE = true
  render(<App />)
  expect(screen.getByText(note)).toBeInTheDocument()
})

const storedGroups = () => {
  const result = readGroups()
  return result.state === 'ok' ? result.data.groups : result.state
}
const NEWER = '{"version":2,"groups":{}}'
const replace = 'Replace my data'

/** Makes saves to one key fail, as a full phone would. */
function failSaves(key: string) {
  const save = Storage.prototype.setItem
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k, value) {
    if (k === key) throw new Error('full')
    save.call(this, k, value)
  })
}

test('restoring a backup with groups counts them, then replaces both', async () => {
  saveGroups({ version: 1, groups: [group({ name: 'Old trip' })] })
  const backup = appData({ expenses: [expense('2026-11-01', 1)] })
  const groups = [group(), group({ name: 'Flat' })]
  render(<App />)
  await restore(backupText(backup, groups))
  expect(
    await screen.findByText('Replace your data with this backup? It has 1 expense and 2 groups.'),
  ).toBeInTheDocument()
  expect(storedGroups()).toMatchObject([{ name: 'Old trip' }])
  await press(replace)
  expect(stored()).toEqual(backup)
  expect(storedGroups()).toEqual(groups)
  expect(screen.getByText('Backup restored.')).toBeInTheDocument()
})

test('an old backup says the current groups stay, and keeps them', async () => {
  const groups = [group()]
  saveGroups({ version: 1, groups })
  const backup = appData({ name: 'Old me' })
  render(<App />)
  await restore(backupText(backup))
  expect(
    await screen.findByText('This backup has no groups, so your 1 group will stay as it is.'),
  ).toBeInTheDocument()
  await press(replace)
  expect(stored()).toEqual(backup)
  expect(storedGroups()).toEqual(groups)
})

test('an old backup says nothing about groups when there are none', async () => {
  render(<App />)
  await restore(backupText(appData()))
  await screen.findByText(/Replace your data/)
  expect(screen.queryByText(/no groups/)).not.toBeInTheDocument()
  await press(replace)
  expect(localStorage.getItem(GROUPS_KEY)).toBeNull()
})

test.each([
  ['unreadable', '{oops'],
  ['newer', NEWER],
])('an old backup leaves %s groups untouched and says so', async (_, raw) => {
  localStorage.setItem(GROUPS_KEY, raw)
  render(<App />)
  await restore(backupText(appData({ name: 'Old me' })))
  expect(
    await screen.findByText("Trace can't open the groups on this phone. They will stay as they are."),
  ).toBeInTheDocument()
  await press(replace)
  expect(stored()?.name).toBe('Old me')
  expect(localStorage.getItem(GROUPS_KEY)).toBe(raw)
})

test.each([
  ['unreadable', '{oops', /can't read the groups on this phone/],
  ['newer', NEWER, /groups on this phone are from a newer version/],
])('a backup with groups never replaces %s ones', async (_, raw, message) => {
  localStorage.setItem(GROUPS_KEY, raw)
  render(<App />)
  await restore(backupText(appData({ name: 'Old me' }), [group()]))
  expect(await screen.findByText(message)).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(stored()?.name).toBe('Alex')
  expect(localStorage.getItem(GROUPS_KEY)).toBe(raw)
})

test('groups that become newer while the question is open are not replaced', async () => {
  render(<App />)
  await restore(backupText(appData({ name: 'Old me' }), [group()]))
  await screen.findByText(/Replace your data/)
  localStorage.setItem(GROUPS_KEY, NEWER)
  await press(replace)
  expect(screen.getByText(/groups on this phone are from a newer version/)).toBeInTheDocument()
  expect(stored()?.name).toBe('Alex')
  expect(localStorage.getItem(GROUPS_KEY)).toBe(NEWER)
})

test('if the groups cannot be saved, the expenses are put back', async () => {
  const groups = [group()]
  saveGroups({ version: 1, groups })
  render(<App />)
  const before = stored()
  await restore(backupText(appData({ name: 'Old me' }), [group({ name: 'Flat' })]))
  await screen.findByText(/Replace your data/)
  failSaves(GROUPS_KEY)
  await press(replace)
  expect(screen.getByText(/couldn't save this/)).toBeInTheDocument()
  expect(screen.queryByText('Backup restored.')).not.toBeInTheDocument()
  expect(stored()).toEqual(before)
  expect(storedGroups()).toEqual(groups)
})

test('putting back keeps what another tab saved a moment ago', async () => {
  render(<App />)
  await restore(backupText(appData({ name: 'Old me' }), [group()]))
  await screen.findByText(/Replace your data/)
  const latest = appData({ name: 'Alex', expenses: [expense('2026-12-02', 7)] })
  saveData(latest)
  failSaves(GROUPS_KEY)
  await press(replace)
  expect(stored()).toEqual(latest)
})

test('if the expenses cannot be saved, the groups are not touched', async () => {
  const groups = [group()]
  saveGroups({ version: 1, groups })
  render(<App />)
  await restore(backupText(appData({ name: 'Old me' }), [group({ name: 'Flat' })]))
  await screen.findByText(/Replace your data/)
  failSaves(STORAGE_KEY)
  await press(replace)
  expect(screen.getByText(/couldn't save this/)).toBeInTheDocument()
  expect(stored()?.name).toBe('Alex')
  expect(storedGroups()).toEqual(groups)
})

test('if the expenses cannot be put back either, it says what happened', async () => {
  render(<App />)
  await restore(backupText(appData({ name: 'Old me' }), [group()]))
  await screen.findByText(/Replace your data/)
  const save = Storage.prototype.setItem
  let saves = 0
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
    if (saves++ > 0) throw new Error('full')
    save.call(this, key, value)
  })
  await press(replace)
  expect(
    screen.getByText(/The backup's expenses were restored, but its groups were not/),
  ).toBeInTheDocument()
  expect(stored()?.name).toBe('Old me')
})

test('Back up includes groups', async () => {
  const groups = [group()]
  saveGroups({ version: 1, groups })
  const share = vi.fn((_: ShareData) => Promise.resolve())
  Object.assign(navigator, { canShare: () => true, share })
  try {
    render(<App />)
    await press(/Back up.*expenses and groups/)
    expect(await share.mock.calls[0]![0].files![0]!.text()).toBe(backupText(stored()!, groups))
  } finally {
    Reflect.deleteProperty(navigator, 'canShare')
    Reflect.deleteProperty(navigator, 'share')
  }
})

test.each([
  ['unreadable', '{oops', /can't read your groups, so a backup only has your expenses/],
  ['newer', NEWER, /newer version of Trace, so a backup only has your expenses/],
])('says when a backup leaves out %s groups', (_, raw, message) => {
  localStorage.setItem(GROUPS_KEY, raw)
  render(<App />)
  expect(screen.getByText(message)).toBeInTheDocument()
})

test('says when a backup leaves out groups the browser will not open', () => {
  const read = Storage.prototype.getItem
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(function (this: Storage, key) {
    if (key === GROUPS_KEY) throw new Error('blocked')
    return read.call(this, key)
  })
  render(<App />)
  expect(
    screen.getByText(/can't open your groups right now, so a backup only has your expenses/),
  ).toBeInTheDocument()
})

/** Opens the export and returns the files the phone is asked to share. */
async function openExport() {
  const share = vi.fn((_: ShareData) => Promise.resolve())
  vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { canShare: () => true, share }))
  render(<App />)
  await press(/^Export to spreadsheet/)
  return () => share.mock.calls.map(([shared]) => shared.files![0]!)
}

const thisMonth = () => toDateKey(new Date())

test('exports this month or everything, then closes', async () => {
  saveData(appData({ expenses: [expense('2020-01-05', 5), expense(thisMonth(), 7)] }))
  saveGroups({ version: 1, groups: [group()] })
  const files = await openExport()
  await press('This month')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  await press(/^Export to spreadsheet/)
  await press('Everything')
  const [month, all] = files()
  expect(month!.name).toBe(`trace-expenses-${monthOf(thisMonth())}.csv`)
  expect(await month!.text()).toContain(',Food,7.00,')
  expect(await month!.text()).not.toContain('2020-01-05')
  expect(await all!.text()).toContain('2020-01-05,Food,5.00,')
  expect(await all!.text()).toContain('2026-12-27,Food,100.00,Dinner,Baguio trip,300.00')
})

test('says when there is nothing to export instead of saving an empty file', async () => {
  saveData(appData({ expenses: [expense('2020-01-05', 5)] }))
  const files = await openExport()
  await press('This month')
  expect(screen.getByText('You have no expenses this month.')).toBeInTheDocument()
  expect(files()).toEqual([])
  await press('Everything')
  expect(files()).toHaveLength(1)
})

test('says when there are no expenses at all', async () => {
  saveData(appData())
  const files = await openExport()
  await press('Everything')
  expect(screen.getByText('You have no expenses yet.')).toBeInTheDocument()
  expect(files()).toEqual([])
})

test('the export says it is not a backup, and that others can read it', async () => {
  await openExport()
  expect(screen.getByText(/can't be restored/)).toBeInTheDocument()
  expect(screen.getByText(/Anyone you send it to can read/)).toBeInTheDocument()
  expect(screen.queryByText(/group shares/)).not.toBeInTheDocument()
})

test.each([
  ['unreadable', '{oops'],
  ['newer', NEWER],
])('the export says it leaves out %s groups', async (_, raw) => {
  localStorage.setItem(GROUPS_KEY, raw)
  await openExport()
  expect(screen.getByText(/can't open your groups, so this file leaves out your group shares/)).toBeInTheDocument()
})
