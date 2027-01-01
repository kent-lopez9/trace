import { useEffect, useId, useRef, useState } from 'react'
import { Dialog } from '../components/Dialog'
import { editableAmount } from '../components/useAmount'
import { newId, useTrace } from '../data/DataProvider'
import { useGroups } from '../data/GroupsProvider'
import { MAX_PAYMENT } from '../data/groupStorage'
import type { Group, Member, Payment } from '../domain/groups'
import { formatPesos, parsePesos } from '../domain/money'
import { addPayment, leftToPay, type Suggestion } from '../domain/payments'
import { DialogEnd } from './DialogEnd'
import { leftWords, payWords, saveProblem, sidesOf, type Pair } from './groupWords'
import { amountProblem } from './splitFields'

interface Props {
  group: Group
  suggestion: Suggestion
  onSaved: (payment: Payment) => void
  onClose: () => void
}

/** Records a suggested payment, in full unless a smaller amount is typed. */
export function PaymentDialog({ group, suggestion, onSaved, onClose }: Props) {
  const { today } = useTrace()
  const { changeGroup } = useGroups()
  const [initial] = useState(() => editableAmount(Math.min(suggestion.amount, MAX_PAYMENT)))
  const [text, setText] = useState(initial)
  const [error, setError] = useState('')
  const [id] = useState(newId)
  const input = useRef<HTMLInputElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const fieldId = useId()

  // Keeps the phone keyboard away when paying in full. Not on Save, which a held key would press.
  useEffect(() => {
    cancel.current?.focus()
  }, [])

  const from = suggestion.from.id
  const to = suggestion.to.id
  const [opened] = useState(group)
  /** Everyone the payment covers in this version of the group, where couples may have changed. */
  const coveredIn = (g: Group): { pair: Pair; members: Member[] } =>
    [from, to].every((id) => g.members.some((m) => m.id === id))
      ? { pair: sidesOf({ from, to }, g), members: g.members }
      : { pair: suggestion, members: opened.members }
  const words = (left: number, g: Group) => {
    const { pair, members } = coveredIn(g)
    return leftWords(pair, left, members)
  }
  const shown = coveredIn(group)
  const left = leftToPay(group, from, to)
  // A debt can be larger than one expense, so only what is left to pay limits it.
  const problem = amountProblem(text, Infinity)

  const save = () => {
    const amount = parsePesos(text, Infinity)
    if (problem !== null || amount === null) {
      if (problem === null) setError('Type an amount above zero.')
      return input.current?.focus()
    }
    if (amount > MAX_PAYMENT && amount <= left) {
      return setError(`Record at most ${formatPesos(MAX_PAYMENT)} at a time.`)
    }
    const payment: Payment = { id, from, to, amount, date: today, createdAt: Date.now() }
    const refused: string[] = []
    const done = changeGroup(group.id, (latest) => {
      const now = leftToPay(latest, from, to)
      // Another tab may have just added someone whose debt this would also pay.
      const same = (side: 'from' | 'to') =>
        coveredIn(latest).pair[side].memberIds.join() === shown.pair[side].memberIds.join()
      if (now > 0 && !(same('from') && same('to'))) {
        refused.push(`The group has just changed. ${words(now, latest)} Check the amount, then save again.`)
        return latest
      }
      // Checked here because another tab may have changed what is left to pay.
      const paid = addPayment(latest, payment)
      if (paid) return paid
      refused.push(now > 0 ? `That's too much. ${words(now, latest)}` : words(now, latest))
      return latest
    })
    if (refused.length > 0) setError(refused.join(' '))
    else if (done) onSaved(payment)
    else setError(saveProblem())
  }

  return (
    <Dialog title={payWords(shown.pair, shown.members)} keepOpen={text !== initial} onClose={onClose}>
      <div className="item-fields">
        <label className="muted" htmlFor={fieldId}>
          Amount paid
        </label>
        <input
          id={fieldId}
          ref={input}
          className="text-input"
          inputMode="decimal"
          autoComplete="off"
          enterKeyHint="done"
          placeholder="₱0"
          aria-invalid={problem !== null || error !== ''}
          aria-describedby={`${fieldId}-problem`}
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setError('')
          }}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            // Saving moves the focus to a button, which the same key press would then tap.
            e.preventDefault()
            save()
          }}
        />
        <p className="error" id={`${fieldId}-problem`} aria-live="polite">
          {problem}
        </p>
      </div>
      <DialogEnd
        status={`${words(left, group)}${left > 0 ? ' Type less to record part of it.' : ''}`}
        error={error}
        doneLabel="Save"
        cancelRef={cancel}
        onDone={save}
        onCancel={onClose}
      />
    </Dialog>
  )
}
