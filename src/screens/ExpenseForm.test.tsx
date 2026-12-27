import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { SAVE_FAILED } from '../copy'
import { loadData, saveData } from '../data/storage'
import type { Expense } from '../domain/types'
import { appData, expense } from '../test-data'

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 28, 9), toFake: ['Date'] })
})

const stored = () => {
  const result = loadData()
  return result.ok ? result.data.expenses : []
}
const press = async (...names: string[]) => {
  for (const name of names) await userEvent.click(screen.getByRole('button', { name }))
}
const open = async (expenses: Expense[] = []) => {
  saveData(appData({ expenses }))
  render(<App />)
  await press('Add expense')
  await screen.findByRole('heading', { name: 'Add expense' })
}

test('an amount and a category are enough to save an expense for today', async () => {
  await open()
  await press('1', '5', '0')
  await userEvent.click(screen.getByRole('radio', { name: 'Food' }))
  await press('Save expense')
  expect(stored()).toMatchObject([
    { amount: 15000, category: 'food', date: '2026-12-28', note: '' },
  ])
  await waitFor(() => expect(screen.getByRole('navigation')).toBeInTheDocument())
})

test('the pad ignores a second point and a third decimal digit', async () => {
  await open()
  await press('1', 'Decimal point', '2', 'Decimal point', '3', '4')
  expect(screen.getByText('₱1.23')).toBeInTheDocument()
  await press('Delete last digit')
  expect(screen.getByText('₱1.2')).toBeInTheDocument()
})

test('a keyboard can type the amount without touching the note', async () => {
  await open()
  await userEvent.keyboard('1250')
  expect(screen.getByText('₱1,250')).toBeInTheDocument()
  await userEvent.type(screen.getByLabelText('Note (optional)'), 'Table 9')
  expect(screen.getByText('₱1,250')).toBeInTheDocument()
})

test('saving an empty form says what is missing', async () => {
  await open()
  await press('Save expense')
  expect(screen.getByText('Enter an amount.')).toBeInTheDocument()
  expect(screen.getByText('Choose a category.')).toBeInTheDocument()
  expect(stored()).toEqual([])
})

test('a future date is refused', async () => {
  await open()
  await press('5')
  await userEvent.click(screen.getByRole('radio', { name: 'Food' }))
  fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-12-29' } })
  await press('Save expense')
  expect(screen.getByText('Choose today or an earlier date.')).toBeInTheDocument()
  expect(stored()).toEqual([])
})

test('tapping Save twice adds one expense', async () => {
  await open()
  await press('5')
  await userEvent.click(screen.getByRole('radio', { name: 'Food' }))
  const save = screen.getByRole('button', { name: 'Save expense' })
  fireEvent.click(save)
  fireEvent.click(save)
  expect(stored()).toHaveLength(1)
})

test('when saving fails, nothing typed is lost', async () => {
  await open()
  await press('5')
  await userEvent.click(screen.getByRole('radio', { name: 'Food' }))
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('full')
  })
  await press('Save expense')
  expect(screen.getByText(SAVE_FAILED)).toBeInTheDocument()
  expect(screen.getByText('₱5')).toBeInTheDocument()
  expect(screen.getByRole('radio', { name: 'Food' })).toBeChecked()
})

test('editing starts from the saved expense and keeps it the same one', async () => {
  const lunch = expense('2026-12-27', 150.5, 'food', 'Lunch')
  saveData(appData({ expenses: [lunch] }))
  render(<App />)
  await userEvent.click(screen.getByRole('button', { name: /Lunch/ }))
  await screen.findByRole('heading', { name: 'Edit expense' })
  expect(screen.getByText('₱150.50')).toBeInTheDocument()
  expect(screen.getByLabelText('Date')).toHaveValue('2026-12-27')
  await userEvent.click(screen.getByRole('radio', { name: 'Fun' }))
  await press('Save changes')
  expect(stored()).toEqual([{ ...lunch, category: 'fun' }])
})
