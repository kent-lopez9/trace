import { useRef, useState, type FormEvent } from 'react'
import { Dialog } from '../components/Dialog'
import { Icon } from '../components/Icon'
import { Keypad } from '../components/Keypad'
import { editableAmount, showAmount, useAmount } from '../components/useAmount'
import { useDoubleTap } from '../components/useDoubleTap'
import { newId, useTrace } from '../data/DataProvider'
import { useGroups } from '../data/GroupsProvider'
import { isDateKey } from '../domain/dates'
import { OWNER_ID, type Group, type GroupExpense, type Part, type Split } from '../domain/groups'
import { parsePesos } from '../domain/money'
import { checkExpense, sharersOf, sharesOf } from '../domain/split'
import { CATEGORIES, categoryLabel, type CategoryId } from '../domain/types'
import { ChoiceList } from './ChoiceList'
import {
  extraWords,
  lastCategory,
  payerWords,
  problemWords,
  saveProblem,
  shareWords,
  spendingWords,
  splitWords,
} from './groupWords'
import { PayerDialog } from './PayerDialog'
import { SplitDialog } from './SplitDialog'

function FieldButton({ label, value, onClick }: { label: string; value: string; onClick: () => void }) {
  return (
    <button type="button" className="field" onClick={onClick}>
      <span className="muted">{label}</span>{' '}
      <span className="value">{value}</span>
      <Icon name="next" />
    </button>
  )
}

interface Props {
  group: Group
  expense?: GroupExpense
  onClose: () => void
  onDelete?: () => boolean
}

export function GroupExpenseForm({ group, expense, onClose, onDelete }: Props) {
  const { today } = useTrace()
  const { changeGroup } = useGroups()
  const amount = useAmount(expense ? editableAmount(expense.amount) : '')
  // Each stays null until it is changed here, so saving never touches the rest of the expense.
  const [description, setDescription] = useState<string | null>(null)
  // One person's id, who then always pays the whole amount, or what each of several paid.
  const [paid, setPaid] = useState<string | Part[] | null>(null)
  const [split, setSplit] = useState<Split | null>(null)
  const [category, setCategory] = useState<CategoryId | null>(null)
  const [date, setDate] = useState<string | null>(null)
  const [id] = useState(newId)
  const [dialog, setDialog] = useState<'payer' | 'split' | 'category' | null>(null)
  const [tried, setTried] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const doubleTap = useDoubleTap()
  const finished = useRef(false)

  /** The expense as this form would save it in `to`, which can be newer than what is on screen. */
  const build = (to: Group): GroupExpense => {
    const old = expense && (to.expenses.find((e) => e.id === expense.id) ?? expense)
    const total = old && !amount.changed ? old.amount : (parsePesos(amount.text) ?? 0)
    const paidBy = (memberId: string) => [{ memberId, amount: total }]
    const start: GroupExpense = old ?? {
      id,
      description: '',
      amount: total,
      date: today,
      category: lastCategory(to),
      payers: paidBy(OWNER_ID),
      split: { kind: 'equal', memberIds: to.members.filter((m) => !m.left).map((m) => m.id) },
      createdAt: Date.now(),
    }
    const payers = paid ?? (start.payers.length === 1 ? start.payers[0]!.memberId : start.payers)
    return {
      ...start,
      amount: total,
      description: description === null ? start.description : description.trim(),
      date: date ?? start.date,
      category: category ?? start.category,
      payers: typeof payers === 'string' ? paidBy(payers) : payers,
      split: split ?? start.split,
    }
  }

  const { members } = group
  const draft = build(group)
  const problem = checkExpense(draft, members)
  const problemText = problem && problemWords(problem, draft)
  const shares = problem ? null : sharesOf(draft, members)
  // Someone who left stays in the expenses they were part of, even once taken out here.
  const involved = new Set(
    [draft, ...(expense ? [expense] : [])].flatMap((e) => [
      ...e.payers.map((p) => p.memberId),
      ...sharersOf(e.split),
    ]),
  )
  const choices = members.filter((m) => !m.left || involved.has(m.id))

  // Several people are chosen until one is, even while only one of them has an amount.
  const onlyPayer =
    typeof paid === 'string'
      ? paid
      : paid === null && draft.payers.length === 1
        ? draft.payers[0]!.memberId
        : null

  // Closing twice would go back two screens.
  const close = () => {
    if (finished.current) return
    finished.current = true
    onClose()
  }

  const finish = (done: boolean, reason = saveProblem) => {
    if (done) close()
    else setSaveError(reason())
  }

  const dateOk = isDateKey(draft.date) && draft.date <= today
  // Worked out again after every change, so an amount in a message is never out of date.
  const errors = [
    tried && problemText,
    tried && !dateOk && 'Choose today or an earlier date.',
    saveError,
  ].filter((error) => typeof error === 'string')

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (finished.current) return
    setSaveError(null)
    setTried(true)
    if (problem || !dateOk) return
    let clash: string | null = null
    const done = changeGroup(group.id, (latest) => {
      const saved = build(latest)
      // Another tab may have changed the amount or the people, and then this isn't saved.
      const found = checkExpense(saved, latest.members)
      clash = found && problemWords(found, saved)
      return {
        ...latest,
        expenses: latest.expenses.some((e) => e.id === saved.id)
          ? latest.expenses.map((e) => (e.id === saved.id ? saved : e))
          : [...latest.expenses, saved],
      }
    })
    finish(done, () => clash ?? saveProblem())
  }

  const extra = draft.split.kind === 'items' ? extraWords(draft.amount, draft.split.items) : ''
  const summary = shares
    ? `${shareWords(shares)}${extra} ${spendingWords(shares, !expense)}`
    : problem?.code === 'bad-amount'
      ? "Type the amount to see each person's share."
      : problemText

  return (
    <main className="app" {...doubleTap}>
      <form className="screen form shared-form" onSubmit={submit} noValidate>
        <div className="between">
          <h1 className="title">{expense ? 'Edit group expense' : `Add to ${group.name}`}</h1>
          <button type="button" className="icon-button" aria-label="Close" onClick={close}>
            <Icon name="close" />
          </button>
        </div>
        <div className="amount" aria-live="polite">
          {showAmount(amount.text)}
        </div>
        <div className="panel">
          <label className="field">
            <span className="muted">What for</span>
            <input
              type="text"
              maxLength={80}
              autoComplete="off"
              placeholder="Optional"
              value={description ?? expense?.description ?? ''}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
          <FieldButton
            label="Paid by"
            value={payerWords(draft.payers, members)}
            onClick={() => setDialog('payer')}
          />
          <FieldButton
            label="Split"
            value={splitWords(draft.split, members)}
            onClick={() => setDialog('split')}
          />
          <FieldButton
            label="Category"
            value={categoryLabel(draft.category)}
            onClick={() => setDialog('category')}
          />
          <label className="field">
            <span className="muted">Date</span>
            <input
              type="date"
              max={today}
              value={draft.date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
        </div>
        {/* Not repeated while the same words are shown as an error below. */}
        <p className="muted tip" aria-live="polite">
          {summary !== null && !errors.includes(summary) && summary}
        </p>
        <Keypad onPress={amount.press} />
        <div className="form-end">
          <div role="alert">
            {errors.map((error) => (
              <p key={error} className="error">
                {error}
              </p>
            ))}
          </div>
          <button type="submit" className="button">
            {expense ? 'Save changes' : 'Save expense'}
          </button>
          {onDelete && (
            <button
              type="button"
              className="button danger"
              onClick={() => {
                if (!finished.current) finish(onDelete())
              }}
            >
              Delete expense
            </button>
          )}
        </div>
      </form>

      {dialog === 'payer' && (
        <PayerDialog
          members={choices}
          bill={draft.amount}
          payers={draft.payers}
          onlyPayer={onlyPayer}
          onOne={setPaid}
          onSeveral={(payers) =>
            setPaid(
              payers.length === 1 && payers[0]!.amount === draft.amount
                ? payers[0]!.memberId
                : payers,
            )
          }
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'split' && (
        <SplitDialog
          members={choices}
          expense={draft}
          onDone={(chosen, bill) => {
            setSplit(chosen)
            if (bill !== undefined) amount.set(editableAmount(bill))
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'category' && (
        <Dialog title="Category" onClose={() => setDialog(null)}>
          <ChoiceList
            options={CATEGORIES.map((c) => ({ ...c, icon: c.id }))}
            chosen={draft.category}
            onChoose={(chosen) => {
              setCategory(chosen)
              setDialog(null)
            }}
          />
          <button type="button" className="button quiet" onClick={() => setDialog(null)}>
            Cancel
          </button>
        </Dialog>
      )}
    </main>
  )
}
