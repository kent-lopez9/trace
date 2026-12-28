import { OWNER_ID, type Group } from './groups'
import { sharesOf } from './split'
import type { Expense } from './types'

/** A personal expense, or the owner's share of a group's expense. */
export type SpendingEntry = Expense & {
  share?: {
    groupId: string
    groupName: string
    expenseId: string
    /** The whole bill, in centavos. */
    total: number
  }
}

export function shareId(expenseId: string): string {
  return `share-${expenseId}`
}

/** Everything the owner spent. Payments are left out: paying someone back isn't new spending. */
export function spendingOf(expenses: Expense[], groups: Group[]): SpendingEntry[] {
  // A deleted group's shares can be kept as personal expenses, so don't count those twice.
  const kept = new Set(expenses.map((e) => e.id))
  const shares = groups.flatMap((group) =>
    group.expenses.flatMap((expense): SpendingEntry[] => {
      const id = shareId(expense.id)
      const amount = sharesOf(expense, group.members).get(OWNER_ID) ?? 0
      if (amount === 0 || kept.has(id)) return []
      return [
        {
          id,
          amount,
          category: expense.category,
          date: expense.date,
          note: expense.description,
          createdAt: expense.createdAt,
          share: {
            groupId: group.id,
            groupName: group.name,
            expenseId: expense.id,
            total: expense.amount,
          },
        },
      ]
    }),
  )
  return [...expenses, ...shares]
}
