import type { CSSProperties } from 'react'
import type { Explanation, Unit } from '../domain/balances'
import type { Group } from '../domain/groups'
import { formatPesos } from '../domain/money'
import { balanceTitle, isOwn, paidWords } from './groupWords'

interface Props {
  group: Group
  unit: Unit
  explained: Explanation
}

/** What someone owes or is owed, with the totals behind it. */
export function BalanceCard({ group, unit, explained }: Props) {
  const { balance, paid, shares, sent, received } = explained
  const amount = formatPesos(Math.abs(balance))
  const [paidBack, gotBack] = isOwn(unit) ? ["You've paid back", "You've been paid back"] : ['Paid back', 'Got back']
  return (
    <section className="card">
      <span>{balanceTitle(unit, balance, group.members)}</span>
      <div className="big fit" style={{ '--length': amount.length } as CSSProperties}>
        {amount}
      </div>
      {group.expenses.length > 0 && <p>{paidWords(unit, paid.total, shares.total)}</p>}
      {sent.total > 0 && <p>{`${paidBack} ${formatPesos(sent.total)}.`}</p>}
      {received.total > 0 && <p>{`${gotBack} ${formatPesos(received.total)}.`}</p>}
    </section>
  )
}
