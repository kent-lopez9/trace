import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { saveData } from '../data/storage'
import type { AppData } from '../domain/types'
import { appData, expense } from '../test-data'
import { greeting } from './Home'

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 28, 9), toFake: ['Date'] })
})

const open = (changes: Partial<AppData>) => {
  saveData(appData(changes))
  render(<App />)
}
const budgets = { '2026-12': 2000000 }

test('greets by time of day, with a name when there is one', () => {
  expect(greeting(9, 'Alex')).toBe('Good morning, Alex')
  expect(greeting(13, '')).toBe('Good afternoon')
  expect(greeting(18, '')).toBe('Good evening')
})

test('shows what is left and how the month is going', () => {
  open({ name: 'Alex', budgets, expenses: [expense('2026-12-05', 11550)] })
  for (const text of [
    'Good morning, Alex',
    'Monday, December 28',
    '₱8,450',
    'On track',
    '₱2,112',
    '₱11,550 spent of ₱20,000',
  ]) {
    expect(screen.getByText(text)).toBeInTheDocument()
  }
})

test('shows how far over budget', () => {
  open({ budgets, expenses: [expense('2026-12-05', 20500)] })
  expect(screen.getByText('₱500 over')).toBeInTheDocument()
  expect(screen.getByText('Over budget')).toBeInTheDocument()
  expect(screen.queryByText('Safe to spend per day')).not.toBeInTheDocument()
})

test('without a budget, offers to set one', async () => {
  open({})
  expect(screen.getByText('No expenses yet. Add your first one.')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Set my budget' }))
  expect(location.hash).toBe('#/settings')
})

test('lists the five newest expenses and links to the rest', async () => {
  open({ budgets, expenses: [1, 2, 3, 4, 5, 6].map((d) => expense(`2026-12-0${d}`, d, 'food', `Meal ${d}`)) })
  expect(screen.getByText('Meal 6')).toBeInTheDocument()
  expect(screen.getByText('Meal 2')).toBeInTheDocument()
  expect(screen.queryByText('Meal 1')).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'See all' }))
  expect(location.hash).toBe('#/history')
})
