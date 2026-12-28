import { useSyncExternalStore } from 'react'
import { ExpenseRow } from '../components/ExpenseRow'
import { Header } from '../components/Header'
import { GROUPS_PROBLEMS } from '../copy'
import { useTrace } from '../data/DataProvider'
import { useGroups, useSpending } from '../data/GroupsProvider'
import { summarizeBudget, type BudgetSummary, type Status } from '../domain/budget'
import { formatPesos } from '../domain/money'
import { newestFirst } from '../domain/periods'
import { longDay } from '../format'
import { go } from '../route'

export function greeting(hour: number, name: string): string {
  const part = hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'
  return name ? `Good ${part}, ${name}` : `Good ${part}`
}

function onReturn(callback: () => void) {
  document.addEventListener('visibilitychange', callback)
  return () => document.removeEventListener('visibilitychange', callback)
}

const PILL: Record<Status, string> = {
  'On track': 'pill',
  Careful: 'pill careful',
  'Over budget': 'pill over',
}

function BudgetCard({ budget, spent, left, status }: BudgetSummary) {
  if (budget === null || left === null || status === null) {
    return (
      <section className="card">
        <span>Spent this month</span>
        <div className="big">{formatPesos(spent)}</div>
        <p className="section">Set a budget to see what you have left.</p>
        <button type="button" className="button light" onClick={() => go('settings')}>
          Set my budget
        </button>
      </section>
    )
  }
  const over = left < 0
  return (
    <section className="card">
      <div className="between">
        <span>{over ? 'This month' : 'Left this month'}</span>
        <span className={PILL[status]}>{status}</span>
      </div>
      <div className="big">{over ? `${formatPesos(-left)} over` : formatPesos(left)}</div>
      <div className={over ? 'progress over' : 'progress'} aria-hidden="true">
        <div style={{ width: `${Math.min(100, (spent / budget) * 100)}%` }} />
      </div>
      <span>
        {formatPesos(spent)} spent of {formatPesos(budget)}
      </span>
    </section>
  )
}

export function Home() {
  const { data, today } = useTrace()
  const { state: groupsState } = useGroups()
  const spending = useSpending()
  const hour = useSyncExternalStore(onReturn, () => new Date().getHours())
  const summary = summarizeBudget({ ...data, expenses: spending }, today)
  const recent = newestFirst(spending).slice(0, 5)
  return (
    <>
      <Header title={greeting(hour, data.name)} detail={longDay(today)} />
      {groupsState !== 'ok' && (
        <section className="panel roomy dialog-body">
          <div>
            <strong>{GROUPS_PROBLEMS[groupsState].title}</strong>
            <p className="muted">Your share of group expenses isn't being counted.</p>
          </div>
          <button type="button" className="mini" onClick={() => go('groups')}>
            Open Groups
          </button>
        </section>
      )}
      <BudgetCard {...summary} />
      {summary.perDay !== null && (
        <div className="per-day between">
          <span>Safe to spend per day</span>
          <strong>{formatPesos(summary.perDay)}</strong>
        </div>
      )}
      <div className="between">
        <h2 className="section">Recent expenses</h2>
        {recent.length > 0 && (
          <button type="button" className="text-button" onClick={() => go('history')}>
            See all
          </button>
        )}
      </div>
      {recent.length > 0 ? (
        <ul className="panel">
          {recent.map((e) => (
            <ExpenseRow key={e.id} expense={e} today={today} />
          ))}
        </ul>
      ) : (
        <p className="panel empty">No expenses yet. Add your first one.</p>
      )}
    </>
  )
}
