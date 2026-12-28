import { formatPesos } from '../domain/money'
import { categoryLabel, type Expense } from '../domain/types'
import { dayLabel } from '../format'
import { Row } from './Row'

interface Props {
  expense: Expense
  /** Pass today's date to show when the expense happened. */
  today?: string
  onClick: () => void
}

export function ExpenseRow({ expense, today, onClick }: Props) {
  const category = categoryLabel(expense.category)
  return (
    <Row
      icon={expense.category}
      title={expense.note || category}
      detail={expense.note && category}
      amount={formatPesos(expense.amount)}
      note={today && dayLabel(expense.date, today)}
      onClick={onClick}
    />
  )
}
