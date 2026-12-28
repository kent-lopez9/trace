import { ExpenseRow } from '../components/ExpenseRow'
import { Header } from '../components/Header'
import { Stepper } from '../components/Stepper'
import { useTrace } from '../data/DataProvider'
import { useSpending } from '../data/GroupsProvider'
import { addMonths, monthOf } from '../domain/dates'
import { formatPesos } from '../domain/money'
import { summarizePeriod } from '../domain/periods'
import { dayLabel, monthLabel } from '../format'

interface Props {
  /** The month being viewed, or null for the current one. */
  month: string | null
  onMonth: (month: string | null) => void
}

export function History({ month: chosen, onMonth }: Props) {
  const { today } = useTrace()
  const spending = useSpending()
  const thisMonth = monthOf(today)
  const month = chosen ?? thisMonth
  const { byDay, expenses } = summarizePeriod(spending, 'month', `${month}-01`, today)
  const move = (by: number) => {
    const next = addMonths(month, by)
    onMonth(next >= thisMonth ? null : next)
  }
  return (
    <>
      <Header title="History" />
      <Stepper
        label={monthLabel(month, today)}
        unit="month"
        atLatest={month >= thisMonth}
        onPrevious={() => move(-1)}
        onNext={() => move(1)}
      />
      {byDay
        .filter((day) => day.total > 0)
        .reverse()
        .map((day) => (
          <section key={day.date}>
            <div className="between">
              <h2 className="section">{dayLabel(day.date, today)}</h2>
              <span className="muted">{formatPesos(day.total)}</span>
            </div>
            <ul className="panel">
              {expenses
                .filter((e) => e.date === day.date)
                .map((e) => (
                  <ExpenseRow key={e.id} expense={e} />
                ))}
            </ul>
          </section>
        ))}
      {expenses.length > 0 ? (
        <p className="muted tip">Tap an expense to edit or delete it.</p>
      ) : (
        <p className="empty">Nothing spent this month.</p>
      )}
    </>
  )
}
