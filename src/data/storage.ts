import { TEST_SITE } from '../config'
import { isDateKey } from '../domain/dates'
import { MAX_CENTAVOS } from '../domain/money'
import { CATEGORIES, type AppData, type Expense } from '../domain/types'

// Every site on one github.io account shares storage, so the test site needs its own key.
export const STORAGE_KEY = TEST_SITE ? 'trace-data-test' : 'trace-data'

export function emptyData(): AppData {
  return { version: 1, name: '', theme: 'system', onboarded: false, budgets: {}, expenses: [] }
}

export type LoadResult = { ok: true; data: AppData } | { ok: false; raw: string }

/** What is stored now, telling "nothing there" apart from "couldn't look". */
export function readStored(): LoadResult | 'nothing' | 'blocked' {
  let raw: string | null
  try {
    raw = localStorage.getItem(STORAGE_KEY)
  } catch {
    return 'blocked'
  }
  if (raw === null) return 'nothing'
  try {
    const data = validateData(JSON.parse(raw))
    if (data) return { ok: true, data }
  } catch {
    // Not JSON: reported below.
  }
  return { ok: false, raw }
}

export function loadData(): LoadResult {
  const stored = readStored()
  return typeof stored === 'string' ? { ok: true, data: emptyData() } : stored
}

export function saveData(data: AppData): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
    return true
  } catch {
    return false
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isAmount(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) > 0 && (value as number) <= MAX_CENTAVOS
}

function isExpense(value: unknown): value is Expense {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    isAmount(value.amount) &&
    CATEGORIES.some((c) => c.id === value.category) &&
    typeof value.date === 'string' &&
    isDateKey(value.date) &&
    typeof value.note === 'string' &&
    typeof value.createdAt === 'number'
  )
}

export function validateData(value: unknown): AppData | null {
  if (!isRecord(value) || value.version !== 1) return null
  const { name, theme, onboarded, budgets, expenses } = value
  if (typeof name !== 'string' || typeof onboarded !== 'boolean') return null
  if (theme !== 'system' && theme !== 'light' && theme !== 'dark') return null
  if (!isRecord(budgets) || !Array.isArray(expenses)) return null
  const budgetsOk = Object.entries(budgets).every(
    ([month, amount]) => isDateKey(`${month}-01`) && isAmount(amount),
  )
  if (!budgetsOk || !expenses.every(isExpense)) return null
  if (new Set(expenses.map((e) => e.id)).size !== expenses.length) return null
  return { version: 1, name, theme, onboarded, budgets: budgets as Record<string, number>, expenses }
}
