import { formatPesos } from '../domain/money'
import type { SpendingEntry } from '../domain/spending'
import { categoryLabel } from '../domain/types'
import { dayLabel } from '../format'
import { go } from '../route'
import { Row } from './Row'

interface Props {
  expense: SpendingEntry
  /** Pass today's date to show when it happened. Without it, a share shows the full bill. */
  today?: string
}

/** Something the owner spent. Tapping it opens the form it was added with. */
export function ExpenseRow({ expense, today }: Props) {
  const { share, note } = expense
  const category = categoryLabel(expense.category)
  const bill = share && `of ${formatPesos(share.total)}`
  return (
    <Row
      icon={expense.category}
      title={note || category}
      wrap={share !== undefined}
      detail={share ? `Your share · ${share.groupName}` : note && category}
      amount={formatPesos(expense.amount)}
      note={today ? dayLabel(expense.date, today) : bill}
      onClick={() => go(share ? `group/${share.groupId}/edit/${share.expenseId}` : `edit/${expense.id}`)}
    />
  )
}
