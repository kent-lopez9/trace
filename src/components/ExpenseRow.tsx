import { formatPesos } from '../domain/money'
import { categoryLabel, type Expense } from '../domain/types'
import { dayLabel } from '../format'
import { Icon } from './Icon'

interface Props {
  expense: Expense
  /** Pass today's date to show when the expense happened. */
  today?: string
  onClick: () => void
}

export function ExpenseRow({ expense, today, onClick }: Props) {
  const category = categoryLabel(expense.category)
  return (
    <li>
      <button type="button" className="expense" onClick={onClick}>
        <span className="badge">
          <Icon name={expense.category} />
        </span>
        <span className="expense-text">
          <span className="expense-title">{expense.note || category}</span>
          {expense.note && <span className="muted">{category}</span>}
        </span>
        <span className="expense-amount">
          {formatPesos(expense.amount)}
          {today && <span className="muted">{dayLabel(expense.date, today)}</span>}
        </span>
      </button>
    </li>
  )
}
