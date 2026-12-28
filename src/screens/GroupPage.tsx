import type { CSSProperties } from 'react'
import { Icon } from '../components/Icon'
import { Row } from '../components/Row'
import { useTrace } from '../data/DataProvider'
import { explain, unitBalances, type Unit } from '../domain/balances'
import { OWNER_ID, type Group } from '../domain/groups'
import { formatPesos } from '../domain/money'
import { newestFirst } from '../domain/periods'
import { categoryLabel } from '../domain/types'
import { dayLabel } from '../format'
import { go, leave } from '../route'
import { balanceWords, payerWords, peopleCount, unitName } from './groupWords'

function BalanceCard({ group, unit }: { group: Group; unit: Unit }) {
  const { balance, paid, shares, sent, received } = explain(group, unit.id)
  const name = unitName(unit, group.members)
  const amount = formatPesos(Math.abs(balance))
  const together = unit.memberIds.length > 1
  return (
    <section className="card">
      <span>
        {balance !== 0
          ? `${name} ${balanceWords(unit, balance)}`
          : together
            ? `${name} are settled up`
            : "You're settled up"}
      </span>
      <div className="big fit" style={{ '--length': amount.length } as CSSProperties}>
        {amount}
      </div>
      {group.expenses.length > 0 && (
        <p>
          {together
            ? `You paid ${formatPesos(paid.total)} together. Your shares come to ${formatPesos(shares.total)}.`
            : `You paid ${formatPesos(paid.total)}. Your share is ${formatPesos(shares.total)}.`}
        </p>
      )}
      {/* Only in groups restored from a backup until payments can be marked here. */}
      {sent.total > 0 && <p>{`You've paid back ${formatPesos(sent.total)}.`}</p>}
      {received.total > 0 && <p>{`You've been paid back ${formatPesos(received.total)}.`}</p>}
    </section>
  )
}

export function GroupPage({ group }: { group: Group }) {
  const { today } = useTrace()
  const { members } = group
  const balances = unitBalances(group).sort((a, b) => b.amount - a.amount)
  const own = balances.find((b) => b.unit.memberIds.includes(OWNER_ID))!.unit
  const detailOf = (unit: Unit) => {
    if (unit.memberIds.length > 1) return 'Settle together'
    const paid = `Paid ${formatPesos(explain(group, unit.id).paid.total)}`
    return members.find((m) => m.id === unit.id)?.left ? `Left the group. ${paid}` : paid
  }
  return (
    <>
      <header className="header group-header">
        <button
          type="button"
          className="icon-button"
          aria-label="Back"
          onClick={() => leave('groups')}
        >
          <Icon name="previous" />
        </button>
        <div>
          <h1 className="title">{group.name}</h1>
          <p className="muted">{peopleCount(members)}</p>
        </div>
      </header>
      <BalanceCard group={group} unit={own} />

      <h2 className="section">Balances</h2>
      <ul className="panel" aria-label="Balances">
        {balances.map(({ unit, amount }) => (
          <Row
            key={unit.id}
            icon={unit.memberIds.length > 1 ? 'groups' : 'user'}
            title={unitName(unit, members)}
            wrap
            detail={detailOf(unit)}
            amount={amount === 0 ? undefined : formatPesos(Math.abs(amount))}
            note={balanceWords(unit, amount)}
          />
        ))}
      </ul>

      <h2 className="section">Expenses</h2>
      {group.expenses.length > 0 ? (
        <>
          <ul className="panel" aria-label="Expenses">
            {newestFirst(group.expenses).map((expense) => (
              <Row
                key={expense.id}
                icon={expense.category}
                title={expense.description || categoryLabel(expense.category)}
                wrap
                detail={`${payerWords(expense.payers, members)} paid`}
                amount={formatPesos(expense.amount)}
                note={dayLabel(expense.date, today)}
                onClick={() => go(`group/${group.id}/edit/${expense.id}`)}
              />
            ))}
          </ul>
          <p className="muted tip">Tap an expense to edit or delete it.</p>
        </>
      ) : (
        <p className="panel empty">No expenses yet. Add what someone paid for.</p>
      )}
    </>
  )
}
