import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { backupText } from '../data/backup'
import { loadData, saveData } from '../data/storage'
import { monthOf, toDateKey } from '../domain/dates'
import { appData, expense } from '../test-data'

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
