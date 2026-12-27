import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { saveData } from '../data/storage'
import { appData, expense } from '../test-data'

const week = [220, 180, 310, 150, 640, 420, 1850].map((pesos, i) =>
  expense(`2026-12-${21 + i}`, pesos, i === 6 ? 'bills' : 'food', `Day ${i + 1}`),
)

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 28, 9), toFake: ['Date'] })
  saveData(appData({ expenses: [...week, expense('2026-12-28', 180, 'fun', 'Cinema')] }))
  history.replaceState(null, '', '#/insights')
  render(<App />)
})

const view = (name: string) => userEvent.click(screen.getByRole('radio', { name }))
const press = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }))

test('opens on the month, with a total and each category', () => {
  expect(screen.getByRole('radio', { name: 'Month' })).toBeChecked()
  expect(screen.getByText('₱3,950')).toBeInTheDocument()
  const rows = within(screen.getByRole('list', { name: 'By category' })).getAllByRole('listitem')
  expect(rows.map((r) => r.textContent)).toEqual(['Food₱1,920', 'Bills₱1,850', 'Fun₱180'])
  expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled()
})

test('a week shows its total, its average and a bar for each day', async () => {
  await view('Week')
  expect(screen.getByRole('button', { name: 'Next week' })).toBeDisabled()
  await press('Previous week')
  expect(screen.getByText('Dec 21 to Dec 27')).toBeInTheDocument()
  expect(screen.getByText('₱3,770')).toBeInTheDocument()
  expect(screen.getByText('About ₱538 a day')).toBeInTheDocument()
})

test('tapping a bar opens that day', async () => {
  await view('Week')
  await press('Previous week')
  await press('Dec 27, ₱1,850')
  expect(screen.getByRole('radio', { name: 'Day' })).toBeChecked()
  expect(screen.getByText('Yesterday')).toBeInTheDocument()
  expect(screen.getByText('Day 7')).toBeInTheDocument()
  expect(screen.queryByText('Day 6')).not.toBeInTheDocument()
  expect(screen.getByText('Your daily average this month is ₱141')).toBeInTheDocument()
})

test('days that have not happened yet cannot be opened', async () => {
  await view('Week')
  expect(screen.getByRole('button', { name: 'Dec 29, ₱0' })).toBeDisabled()
})

test('changing the view keeps the date, but never goes past today', async () => {
  await press('Previous month')
  await view('Day')
  expect(screen.getByText('Nov 1')).toBeInTheDocument()
  expect(screen.getByText('Nothing spent in this period.')).toBeInTheDocument()
  await view('Month')
  await press('Next month')
  await view('Day')
  expect(screen.getByRole('button', { name: 'Next day' })).toBeDisabled()
  expect(screen.getByText('Cinema')).toBeInTheDocument()
})
