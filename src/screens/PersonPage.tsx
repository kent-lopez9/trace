import type { ReactNode } from 'react'
import { Row } from '../components/Row'
import { useTrace } from '../data/DataProvider'
import { explain, type ExpenseLine, type PaymentLine, type Unit } from '../domain/balances'
import type { Group, GroupExpense, Payment } from '../domain/groups'
import { formatPesos } from '../domain/money'
import { newestFirst } from '../domain/periods'
import { categoryLabel } from '../domain/types'
import { dayLabel } from '../format'
import { go } from '../route'
import { BalanceCard } from './BalanceCard'
import { GroupHeader } from './GroupHeader'
import { otherSide, shareTitle, splitDetail, sumWords, unitName } from './groupWords'
import { ShareButton } from './ShareButton'

function Lines({ title, children }: { title: string; children: ReactNode[] }) {
  if (children.length === 0) return null
  return (
    <>
      <h2 className="section">{title}</h2>
      <ul className="panel" aria-label={title}>
        {children}
      </ul>
    </>
  )
}

/** Puts lines in order by the expense or payment each is about. */
const newest = <T,>(lines: T[], about: (line: T) => GroupExpense | Payment): T[] =>
  newestFirst(
    lines.map((line) => ({ line, date: about(line).date, createdAt: about(line).createdAt })),
  ).map(({ line }) => line)
const newestExpenses = (lines: ExpenseLine[]) => newest(lines, (l) => l.expense)
const newestPayments = (lines: PaymentLine[]) => newest(lines, (l) => l.payment)

interface Props {
  group: Group
  unit: Unit
  onCopied: () => void
}

/** Everything behind one balance: what they share, what they paid, and payments since. */
export function PersonPage({ group, unit, onCopied }: Props) {
  const { today } = useTrace()
  const { members } = group
  const explained = explain(group, unit.id)
  const { shares, paid, sent, received } = explained
  const name = unitName(unit, members)
  const left = members.filter((m) => unit.memberIds.includes(m.id)).every((m) => m.left)
  const nothing = [shares, paid, sent, received].every((part) => part.lines.length === 0)

  const expenseRow = (expense: GroupExpense, amount: number, detail: string, note?: string) => (
    <Row
      key={expense.id}
      icon={expense.category}
      title={expense.description || categoryLabel(expense.category)}
      wrap
      detail={detail}
      amount={formatPesos(amount)}
      note={note}
      onClick={() => go(`group/${group.id}/edit/${expense.id}`)}
    />
  )
  const paymentRow = (side: 'from' | 'to', { payment, amount }: PaymentLine) => (
    <Row
      key={payment.id}
      icon="user"
      title={`${side === 'to' ? 'To' : 'From'} ${otherSide(payment, side, group)}`}
      wrap
      detail={dayLabel(payment.date, today)}
      amount={formatPesos(amount)}
    />
  )
  return (
    <>
      <GroupHeader
        title={name}
        detail={left ? `Left ${group.name}` : group.name}
        parent={`group/${group.id}`}
      >
        <ShareButton group={group} onCopied={onCopied} />
      </GroupHeader>
      <BalanceCard group={group} unit={unit} explained={explained} />
      {nothing ? (
        <p className="empty">No expenses or payments yet.</p>
      ) : (
        <>
          <Lines title={shareTitle(unit, members)}>
            {newestExpenses(shares.lines).map(({ expense, amount }) =>
              expenseRow(expense, amount, splitDetail(expense, members), `of ${formatPesos(expense.amount)}`),
            )}
          </Lines>
          <Lines title={`${name} paid`}>
            {newestExpenses(paid.lines).map(({ expense, amount }) =>
              expenseRow(expense, amount, dayLabel(expense.date, today)),
            )}
          </Lines>
          <Lines title="Payments sent">
            {newestPayments(sent.lines).map((line) => paymentRow('to', line))}
          </Lines>
          <Lines title="Payments received">
            {newestPayments(received.lines).map((line) => paymentRow('from', line))}
          </Lines>
          <p className="muted tip">{sumWords(unit, explained)}</p>
        </>
      )}
    </>
  )
}
