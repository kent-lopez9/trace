import { useEffect, useRef, useState } from 'react'
import { Row } from '../components/Row'
import { useTrace } from '../data/DataProvider'
import { explain, unitBalances, type Unit } from '../domain/balances'
import type { Group, Payment } from '../domain/groups'
import { formatPesos } from '../domain/money'
import { suggestPayments, type Suggestion } from '../domain/payments'
import { newestFirst } from '../domain/periods'
import { categoryLabel } from '../domain/types'
import { dayLabel } from '../format'
import { go } from '../route'
import { BalanceCard } from './BalanceCard'
import { GroupHeader } from './GroupHeader'
import {
  balanceWords,
  isOwn,
  isTogether,
  payerWords,
  paymentWords,
  payWords,
  peopleCount,
  saveProblem,
  settleTitle,
  unitName,
} from './groupWords'
import { PaymentDialog } from './PaymentDialog'
import { ShareButton } from './ShareButton'

interface PaymentRowProps {
  words: string
  amount: number
  /** When it was paid, for payments already made. */
  day?: string
  action: string
  onAction: () => void
}

function PaymentRow({ words, amount, day, action, onAction }: PaymentRowProps) {
  const pesos = formatPesos(amount)
  return (
    <li className="between payment">
      <span>
        {words}
        <strong>{pesos}</strong>
        {day && <span className="muted">{day}</span>}
      </span>
      <button
        type="button"
        className="mini"
        aria-label={`${action}: ${words} ${pesos}${day ? `, ${day}` : ''}`}
        onClick={onAction}
      >
        {action}
      </button>
    </li>
  )
}

interface Props {
  group: Group
  onPaid: (payment: Payment) => void
  /** Returns false when the payment could not be removed. */
  onRemovePayment: (payment: Payment) => boolean
  onCopied: () => void
}

export function GroupPage({ group, onPaid, onRemovePayment, onCopied }: Props) {
  const { today } = useTrace()
  const { members, payments } = group
  const [paying, setPaying] = useState<Suggestion | null>(null)
  const [removeError, setRemoveError] = useState('')
  const settleHeading = useRef<HTMLHeadingElement>(null)
  /** True after something done here that can take away the button that had the focus. */
  const buttonGone = useRef(false)

  useEffect(() => {
    if (!buttonGone.current) return
    buttonGone.current = false
    if (document.activeElement === document.body) settleHeading.current?.focus({ preventScroll: true })
  }, [payments, paying])

  const balances = unitBalances(group).sort((a, b) => b.amount - a.amount)
  const own = balances.find((b) => isOwn(b.unit))!.unit
  const suggestions = suggestPayments(group)
  const started = group.expenses.length > 0 || payments.length > 0
  const detailOf = (unit: Unit) => {
    if (isTogether(unit)) {
      const gone = members.filter((m) => m.left && unit.memberIds.includes(m.id))
      const names = unitName({ id: '', memberIds: gone.map((m) => m.id) }, members)
      return gone.length > 0 ? `Settle together. ${names} left the group` : 'Settle together'
    }
    const paid = `Paid ${formatPesos(explain(group, unit.id).paid.total)}`
    return members.find((m) => m.id === unit.id)?.left ? `Left the group. ${paid}` : paid
  }
  const remove = (payment: Payment) => {
    const done = onRemovePayment(payment)
    buttonGone.current = done
    setRemoveError(done ? '' : saveProblem())
  }
  return (
    <>
      <GroupHeader title={group.name} detail={peopleCount(members)} parent="groups">
        <ShareButton group={group} onCopied={onCopied} />
      </GroupHeader>
      <BalanceCard group={group} unit={own} explained={explain(group, own.id)} />

      {started && (
        <h2 className="section" ref={settleHeading} tabIndex={-1}>
          {suggestions ? settleTitle(suggestions.length) : 'Payments'}
        </h2>
      )}
      {suggestions === null && (
        <p className="panel empty">Trace can't work out the payments for this group.</p>
      )}
      {suggestions !== null && suggestions.length > 0 && (
        <ul className="panel" aria-label="Payments to make">
          {suggestions.map((suggestion) => (
            <PaymentRow
              key={`${suggestion.from.id} ${suggestion.to.id}`}
              words={payWords(suggestion, members)}
              amount={suggestion.amount}
              action="Mark paid"
              onAction={() => setPaying(suggestion)}
            />
          ))}
        </ul>
      )}

      <div className="between">
        <h2 className="section">Balances</h2>
        <button type="button" className="text-button" onClick={() => go(`group/${group.id}/people`)}>
          Edit group
        </button>
      </div>
      <ul className="panel" aria-label="Balances">
        {balances.map(({ unit, amount }) => (
          <Row
            key={unit.id}
            icon={isTogether(unit) ? 'groups' : 'user'}
            title={unitName(unit, members)}
            wrap
            detail={detailOf(unit)}
            amount={amount === 0 ? undefined : formatPesos(Math.abs(amount))}
            note={balanceWords(unit, amount)}
            onClick={() => go(`group/${group.id}/person/${unit.id}`)}
          />
        ))}
      </ul>
      {started && <p className="muted tip">Tap a name to see what makes up their balance.</p>}

      {payments.length > 0 && (
        <>
          <h2 className="section">Payments made</h2>
          <ul className="panel" aria-label="Payments made">
            {newestFirst(payments).map((payment) => (
              <PaymentRow
                key={payment.id}
                words={paymentWords(payment, group)}
                amount={payment.amount}
                day={dayLabel(payment.date, today)}
                action="Undo"
                onAction={() => remove(payment)}
              />
            ))}
          </ul>
        </>
      )}
      <p className="error" role="alert">
        {removeError}
      </p>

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

      {paying && (
        <PaymentDialog
          group={group}
          suggestion={paying}
          onSaved={(payment) => {
            buttonGone.current = true
            setRemoveError('')
            setPaying(null)
            onPaid(payment)
          }}
          onClose={() => {
            // Another tab may have settled it while this was open.
            buttonGone.current = !suggestions?.some(
              (s) => s.from.id === paying.from.id && s.to.id === paying.to.id,
            )
            setPaying(null)
          }}
        />
      )}
    </>
  )
}
