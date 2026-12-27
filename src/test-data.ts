import type { AppData, CategoryId, Expense } from './domain/types'

let next = 0

/** An expense for tests. The amount is in pesos. */
export function expense(
  date: string,
  pesos: number,
  category: CategoryId = 'food',
  note = '',
): Expense {
  next += 1
  return { id: `e${next}`, amount: Math.round(pesos * 100), category, date, note, createdAt: next }
}

export function appData(changes: Partial<AppData> = {}): AppData {
  return {
    version: 1,
    name: '',
    theme: 'system',
    onboarded: true,
    budgets: {},
    expenses: [],
    ...changes,
  }
}
