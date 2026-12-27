import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { loadData, saveData } from '../data/storage'
import { appData, expense } from '../test-data'

const lunch = expense('2026-12-28', 150, 'food', 'Lunch')
const bus = expense('2026-12-28', 30, 'transport', 'Bus fare')
const internet = expense('2026-12-27', 1500, 'bills', 'Internet')
const shoes = expense('2026-11-10', 2000, 'shopping', 'Shoes')

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 28, 9), toFake: ['Date'] })
  saveData(appData({ expenses: [internet, lunch, bus, shoes] }))
  history.replaceState(null, '', '#/history')
  render(<App />)
})

const press = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }))

test('groups the month by day, newest first, with daily totals', () => {
  const days = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
  expect(days).toEqual(['Today', 'Yesterday'])
  expect(screen.getByText('₱180')).toBeInTheDocument()
  expect(screen.queryByText('Shoes')).not.toBeInTheDocument()
})

test('moves between months but not into the future', async () => {
  expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled()
  await press('Previous month')
  expect(screen.getByText('Shoes')).toBeInTheDocument()
  await press('Previous month')
  expect(screen.getByText('Nothing spent this month.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Next month' })).toBeEnabled()
})

test('a deleted expense can be brought back, and the month stays put', async () => {
  await press('Previous month')
  await press(/Shoes/)
  await screen.findByRole('heading', { name: 'Edit expense' })
  await press('Delete expense')
  expect(await screen.findByText('Expense deleted')).toBeInTheDocument()
  expect(screen.queryByText('Shoes')).not.toBeInTheDocument()
  await press('Undo')
  await waitFor(() => expect(screen.getByText('Shoes')).toBeInTheDocument())
  expect(screen.getByText('November')).toBeInTheDocument()
  const result = loadData()
  expect(result.ok && result.data.expenses).toContainEqual(shoes)
})

test('an address for a missing expense goes to History', async () => {
  location.hash = '#/edit/nope'
  await waitFor(() => expect(location.hash).toBe('#/history'))
})
