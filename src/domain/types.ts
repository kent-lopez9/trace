export const CATEGORIES = [
  { id: 'food', label: 'Food' },
  { id: 'transport', label: 'Transport' },
  { id: 'bills', label: 'Bills' },
  { id: 'shopping', label: 'Shopping' },
  { id: 'health', label: 'Health' },
  { id: 'fun', label: 'Fun' },
  { id: 'other', label: 'Other' },
] as const

export type CategoryId = (typeof CATEGORIES)[number]['id']

export function categoryLabel(id: CategoryId): string {
  return CATEGORIES.find((c) => c.id === id)!.label
}

export interface Expense {
  id: string
  /** Whole centavos. */
  amount: number
  category: CategoryId
  /** Local date, YYYY-MM-DD. */
  date: string
  note: string
  createdAt: number
}

export type Theme = 'system' | 'light' | 'dark'

export interface AppData {
  version: 1
  name: string
  theme: Theme
  onboarded: boolean
  /** Budget in centavos, keyed by the month (YYYY-MM) it starts applying. */
  budgets: Record<string, number>
  expenses: Expense[]
}
