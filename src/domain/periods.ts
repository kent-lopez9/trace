import { floorToPesos } from './budget'
import { addDays, addMonths, daysInMonth, monthOf, weekStart } from './dates'
import { CATEGORIES, type CategoryId, type Expense } from './types'

export type PeriodKind = 'day' | 'week' | 'month'

export interface PeriodSummary<T extends Expense = Expense> {
  start: string
  end: string
  total: number
  average: number
  byCategory: { id: CategoryId; total: number }[]
  byDay: { date: string; total: number }[]
  expenses: T[]
}

const sum = (list: Expense[]) => list.reduce((total, e) => total + e.amount, 0)

export function newestFirst<T extends Pick<Expense, 'date' | 'createdAt'>>(expenses: T[]): T[] {
  return [...expenses].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
}

function bounds(kind: PeriodKind, anchor: string): { start: string; end: string } {
  if (kind === 'day') return { start: anchor, end: anchor }
  if (kind === 'week') {
    const start = weekStart(anchor)
    return { start, end: addDays(start, 6) }
  }
  const month = monthOf(anchor)
  return { start: `${month}-01`, end: `${month}-${daysInMonth(month)}` }
}

export function summarizePeriod<T extends Expense>(
  all: T[],
  kind: PeriodKind,
  anchor: string,
  today: string,
): PeriodSummary<T> {
  const { start, end } = bounds(kind, anchor)
  const expenses = newestFirst(all.filter((e) => e.date >= start && e.date <= end))
  const byDay: PeriodSummary['byDay'] = []
  for (let date = start; date <= end; date = addDays(date, 1)) {
    byDay.push({ date, total: sum(expenses.filter((e) => e.date === date)) })
  }
  const byCategory = CATEGORIES.map(({ id }) => ({
    id,
    total: sum(expenses.filter((e) => e.category === id)),
  }))
    .filter((c) => c.total > 0)
    .sort((a, b) => b.total - a.total)
  const total = sum(expenses)
  const elapsed = byDay.filter((d) => d.date <= today).length || 1
  return { start, end, total, average: floorToPesos(total / elapsed), byCategory, byDay, expenses }
}

export function shiftPeriod(kind: PeriodKind, anchor: string, by: 1 | -1): string {
  if (kind === 'month') return `${addMonths(monthOf(anchor), by)}-01`
  return addDays(anchor, kind === 'week' ? by * 7 : by)
}

export function isLatestPeriod(kind: PeriodKind, anchor: string, today: string): boolean {
  return bounds(kind, anchor).end >= today
}

export function monthlyTotals(
  expenses: Expense[],
  endMonth: string,
  count: number,
): { month: string; total: number }[] {
  return Array.from({ length: count }, (_, i) => {
    const month = addMonths(endMonth, i - count + 1)
    return { month, total: sum(expenses.filter((e) => monthOf(e.date) === month)) }
  })
}
