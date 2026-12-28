import type { CategoryId } from './types'

/** The phone's owner. Their name is '' and is shown as "You". */
export const OWNER_ID = 'me'

export interface Member {
  id: string
  name: string
  /** Members with the same value settle together. */
  unit: string | null
  /** True once removed with history. */
  left: boolean
}

export interface Part {
  memberId: string
  /** Whole centavos, above zero. */
  amount: number
}

export interface Weight {
  memberId: string
  /** Whole number, 1 to 99. */
  shares: number
}

export interface Item {
  id: string
  name: string
  /** Whole centavos, above zero. */
  amount: number
  memberIds: string[]
}

export type Split =
  | { kind: 'equal'; memberIds: string[] }
  | { kind: 'exact'; parts: Part[] }
  | { kind: 'shares'; weights: Weight[] }
  | { kind: 'items'; items: Item[] }

export interface GroupExpense {
  id: string
  /** '' shows the category instead. */
  description: string
  /** Whole centavos. */
  amount: number
  /** Local date, YYYY-MM-DD. */
  date: string
  category: CategoryId
  /** Adds up to the amount. */
  payers: Part[]
  split: Split
  createdAt: number
}

export interface Payment {
  id: string
  /** Member ids, not units, so later changes to couples never break history. */
  from: string
  to: string
  /** Whole centavos. */
  amount: number
  /** Local date, YYYY-MM-DD. */
  date: string
  createdAt: number
}

export interface Group {
  id: string
  name: string
  /** List order decides who gets leftover centavos. */
  members: Member[]
  expenses: GroupExpense[]
  payments: Payment[]
  createdAt: number
}

export interface GroupsData {
  version: 1
  groups: Group[]
}
