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

/** How much of this spending came from groups, in centavos. */
export function fromGroups(spending: SpendingEntry[]): number {
  return spending.reduce((total, e) => (e.share ? total + e.amount : total), 0)
}

/** Everything the owner spent. Payments are left out: paying someone back isn't new spending. */
export function spendingOf(expenses: Expense[], groups: Group[]): SpendingEntry[] {
  // A share can also have a copy among personal expenses, kept when its group was deleted. While
  // the group expense exists, only the live share counts: the copy may be out of date.
  const live = new Set(groups.flatMap((group) => group.expenses.map((e) => shareId(e.id))))
  const shares = groups.flatMap((group) =>
    group.expenses.flatMap((expense): SpendingEntry[] => {
      const id = shareId(expense.id)
      const amount = sharesOf(expense, group.members).get(OWNER_ID) ?? 0
      if (amount === 0) return []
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
  return [...expenses.filter((e) => !live.has(e.id)), ...shares]
}
