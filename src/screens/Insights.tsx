import { Bars } from '../components/Bars'
import { Donut } from '../components/Donut'
import { ExpenseRow } from '../components/ExpenseRow'
import { Header } from '../components/Header'
import { Segmented } from '../components/Segmented'
import { Stepper } from '../components/Stepper'
import { useTrace } from '../data/DataProvider'
import { monthOf } from '../domain/dates'
import { formatPesos } from '../domain/money'
import {
  isLatestPeriod,
  monthlyTotals,
  shiftPeriod,
  summarizePeriod,
  type PeriodKind,
  type PeriodSummary,
} from '../domain/periods'
import { categoryLabel } from '../domain/types'
import { dayLabel, monthLabel, shortDate, shortMonth, shortWeekday } from '../format'
import { go } from '../route'

const KINDS = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
] as const

const MONTHS_COMPARED = 5

export interface InsightsView {
  kind: PeriodKind
  /** Any date inside the period being viewed, or null for the current one. */
  anchor: string | null
}

interface Props {
  view: InsightsView
  onView: (view: InsightsView) => void
}

function CategoryList({ parts }: { parts: PeriodSummary['byCategory'] }) {
  return (
    <ul aria-label="By category">
      {parts.map((part) => (
        <li key={part.id} className="between legend">
          <span>
            <span className="dot" style={{ background: `var(--cat-${part.id})` }} />
            {categoryLabel(part.id)}
          </span>
          <strong>{formatPesos(part.total)}</strong>
        </li>
      ))}
    </ul>
  )
}

export function Insights({ view, onView }: Props) {
  const { data, today } = useTrace()
  const { kind } = view
  const anchor = view.anchor ?? today
  const period = summarizePeriod(data.expenses, kind, anchor, today)
  const empty = period.total === 0

  const show = (nextKind: PeriodKind, date: string) =>
    onView({ kind: nextKind, anchor: isLatestPeriod(nextKind, date, today) ? null : date })

  const label = {
    day: dayLabel(anchor, today),
    week: `${shortDate(period.start, today)} to ${shortDate(period.end, today)}`,
    month: monthLabel(monthOf(anchor), today),
  }[kind]

  return (
    <>
      <Header title="Insights" />
      <Segmented
        label="Show spending by"
        options={KINDS}
        value={kind}
        onChange={(next) => show(next, anchor)}
      />
      <Stepper
        label={label}
        unit={kind}
        atLatest={isLatestPeriod(kind, anchor, today)}
        onPrevious={() => show(kind, shiftPeriod(kind, anchor, -1))}
        onNext={() => show(kind, shiftPeriod(kind, anchor, 1))}
      />

      {kind !== 'month' && (
        <section className="card">
          <span>Spent</span>
          <div className="big">{formatPesos(period.total)}</div>
          <span>
            {kind === 'week'
              ? `About ${formatPesos(period.average)} a day`
              : `Your daily average ${monthOf(anchor) === monthOf(today) ? 'this' : 'that'} month is ${formatPesos(
                  summarizePeriod(data.expenses, 'month', anchor, today).average,
                )}`}
          </span>
        </section>
      )}

      {empty && <p className="empty">Nothing spent in this period.</p>}

      {kind === 'day' && !empty && (
        <>
          <h2 className="section">Expenses</h2>
          <ul className="panel">
            {period.expenses.map((e) => (
              <ExpenseRow key={e.id} expense={e} onClick={() => go(`edit/${e.id}`)} />
            ))}
          </ul>
        </>
      )}

      {kind === 'week' && (
        <div className="panel roomy">
          <Bars
            bars={period.byDay.map((day) => ({
              key: day.date,
              label: shortWeekday(day.date),
              description: `${shortDate(day.date, today)}, ${formatPesos(day.total)}`,
              total: day.total,
              highlighted: day.date === today,
              disabled: day.date > today,
            }))}
            onSelect={(date) => show('day', date)}
          />
        </div>
      )}

      {kind !== 'day' && !empty && (
        <div className="panel roomy">
          {kind === 'month' && <Donut parts={period.byCategory} total={period.total} />}
          <CategoryList parts={period.byCategory} />
        </div>
      )}

      {kind === 'month' && (
        <>
          <h2 className="section">Monthly spending</h2>
          <Bars
            bars={monthlyTotals(data.expenses, monthOf(anchor), MONTHS_COMPARED).map((m) => ({
              key: m.month,
              label: shortMonth(m.month),
              description: `${monthLabel(m.month, today)}, ${formatPesos(m.total)}`,
              total: m.total,
              highlighted: m.month === monthOf(anchor),
            }))}
            onSelect={(month) => show('month', `${month}-01`)}
          />
        </>
      )}
    </>
  )
}
