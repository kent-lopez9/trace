import { act, render, renderHook, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { appData, expense } from '../test-data'
import { DataProvider, useTrace } from './DataProvider'
import { loadData, saveData, STORAGE_KEY } from './storage'

const start = () => renderHook(() => useTrace(), { wrapper: DataProvider }).result
const lunch = { amount: 15000, category: 'food', date: '2026-12-28', note: 'Lunch' } as const

const stored = () => {
  const result = loadData()
  if (!result.ok) throw new Error('unreadable')
  return result.data
}

test('adding, editing, deleting and bringing back an expense', () => {
  const trace = start()
  act(() => void trace.current.saveExpense(lunch))
  const first = trace.current.data.expenses[0]!
  act(() => void trace.current.saveExpense({ ...lunch, amount: 20000 }, first.id))
  expect(stored().expenses).toEqual([{ ...first, amount: 20000 }])
  act(() => void trace.current.deleteExpense(first.id))
  expect(stored().expenses).toEqual([])
  act(() => void trace.current.restoreExpense(first))
  expect(stored().expenses).toEqual([first])
})

test('a failed save changes nothing', () => {
  const trace = start()
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('full')
  })
  let saved = true
  act(() => void (saved = trace.current.saveExpense(lunch)))
  expect(saved).toBe(false)
  expect(trace.current.data.expenses).toEqual([])
})

test('a new budget applies from this month and leaves earlier ones alone', () => {
  vi.useFakeTimers({ now: new Date(2026, 11, 28, 10) })
  saveData(appData({ budgets: { '2026-10': 100 } }))
  const trace = start()
  act(() => void trace.current.setBudget(200))
  expect(stored().budgets).toEqual({ '2026-10': 100, '2026-12': 200 })
})

test('today moves on when the app is reopened after midnight', () => {
  vi.useFakeTimers({ now: new Date(2026, 11, 31, 23, 50), toFake: ['Date'] })
  const trace = start()
  expect(trace.current.today).toBe('2026-12-31')
  vi.setSystemTime(new Date(2027, 0, 1, 7))
  act(() => void document.dispatchEvent(new Event('visibilitychange')))
  expect(trace.current.today).toBe('2027-01-01')
})

test('saving keeps an expense added in another tab', () => {
  const trace = start()
  saveData(appData({ expenses: [expense('2026-12-27', 99)] }))
  act(() => void trace.current.saveExpense(lunch))
  expect(stored().expenses.map((e) => e.amount)).toEqual([9900, 15000])
})

test('a change in another tab shows up here', () => {
  const trace = start()
  saveData(appData({ name: 'Alex' }))
  act(() => void window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY })))
  expect(trace.current.data.name).toBe('Alex')
})

test('unreadable data is kept until starting fresh is confirmed', async () => {
  localStorage.setItem(STORAGE_KEY, '{oops')
  render(<DataProvider>App is open</DataProvider>)
  expect(screen.queryByText('App is open')).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Start fresh' }))
  expect(localStorage.getItem(STORAGE_KEY)).toBe('{oops')
  await userEvent.click(screen.getByRole('button', { name: 'Erase and start fresh' }))
  expect(screen.getByText('App is open')).toBeInTheDocument()
})

test('an edit is kept even if another tab deleted that expense', () => {
  const trace = start()
  act(() => void trace.current.saveExpense(lunch, 'gone'))
  expect(stored().expenses).toMatchObject([{ id: 'gone', amount: 15000 }])
})

test('if storage is emptied while Trace is open, the next save keeps what was on screen', () => {
  saveData(appData({ name: 'Alex', expenses: [expense('2026-12-27', 99)] }))
  const trace = start()
  localStorage.clear()
  act(() => void window.dispatchEvent(new StorageEvent('storage', { key: null })))
  act(() => void trace.current.saveExpense(lunch))
  expect(stored().name).toBe('Alex')
  expect(stored().expenses.map((e) => e.amount)).toEqual([9900, 15000])
})

test('when storage cannot be read, nothing is written over it', () => {
  saveData(appData({ name: 'Alex' }))
  const trace = start()
  const read = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new Error('blocked')
  })
  let saved = true
  act(() => void (saved = trace.current.saveExpense(lunch)))
  read.mockRestore()
  expect(saved).toBe(false)
  expect(stored()).toMatchObject({ name: 'Alex', expenses: [] })
})

test('several expenses can be swapped for others in one save', () => {
  const [coffee, old] = [expense('2026-12-26', 1), expense('2026-12-27', 2)]
  saveData(appData({ expenses: [old, coffee] }))
  const trace = start()
  const extra = expense('2026-12-28', 3)
  const updated = { ...old, amount: 5 }
  const save = vi.spyOn(Storage.prototype, 'setItem')
  act(() => void trace.current.replaceExpenses([old.id, 'gone'], [updated, extra]))
  expect(stored().expenses).toEqual([coffee, updated, extra])
  act(() => void trace.current.replaceExpenses(['gone'], []))
  expect(save).toHaveBeenCalledTimes(1)
})
