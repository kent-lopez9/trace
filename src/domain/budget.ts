import { dayOfMonth, daysInMonth, monthOf } from './dates'
import type { AppData } from './types'

export type Status = 'On track' | 'Careful' | 'Over budget'

export interface BudgetSummary {
  budget: number | null
  spent: number
  left: number | null
  perDay: number | null
  status: Status | null
}

export function budgetFor(budgets: Record<string, number>, month: string): number | null {
  const latest = Object.keys(budgets)
    .filter((m) => m <= month)
    .sort()
    .at(-1)
  return latest === undefined ? null : budgets[latest]!
}

export function floorToPesos(centavos: number): number {
  return Math.floor(centavos / 100) * 100
}

export function summarizeBudget(data: AppData, today: string): BudgetSummary {
  const month = monthOf(today)
  const spent = data.expenses
    .filter((e) => monthOf(e.date) === month)
    .reduce((sum, e) => sum + e.amount, 0)
  const budget = budgetFor(data.budgets, month)
  if (budget === null) return { budget, spent, left: null, perDay: null, status: null }

  const day = dayOfMonth(today)
  const days = daysInMonth(month)
  const left = budget - spent
  const withinPace = spent * days <= budget * day
  return {
    budget,
    spent,
    left,
    perDay: left > 0 ? floorToPesos(left / (days - day + 1)) : null,
    status: left < 0 ? 'Over budget' : withinPace ? 'On track' : 'Careful',
  }
}
