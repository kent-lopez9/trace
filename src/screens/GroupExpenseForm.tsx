import { useRef, useState, type FormEvent } from 'react'
import { Dialog } from '../components/Dialog'
import { Icon, type IconName } from '../components/Icon'
import { Keypad } from '../components/Keypad'
import { editableAmount, showAmount, useAmount } from '../components/useAmount'
import { newId, useTrace } from '../data/DataProvider'
import { useGroups } from '../data/GroupsProvider'
import { isDateKey } from '../domain/dates'
import { OWNER_ID, type Group, type GroupExpense, type Member } from '../domain/groups'
import { formatPesos, parsePesos } from '../domain/money'
import { checkExpense, sharesOf } from '../domain/split'
import { CATEGORIES, categoryLabel, type CategoryId } from '../domain/types'
import {
  lastCategory,
  memberName,
  payerWords,
  problemWords,
  saveProblem,
  shareWords,
  spendingWords,
  splitWords,
} from './groupWords'

const nameWithStatus = (m: Member) => (m.left ? `${memberName(m)} (left the group)` : memberName(m))

function FieldButton({ label, value, onClick }: { label: string; value: string; onClick: () => void }) {
  return (
    <button type="button" className="field" onClick={onClick}>
      <span className="muted">{label}</span>{' '}
      <span className="value">{value}</span>
      <Icon name="next" />
    </button>
  )
}

interface ChoiceProps<T extends string> {
  title: string
  detail?: string
  options: { id: T; label: string; icon: IconName }[]
  chosen: T | null
  onChoose: (id: T) => void
  onClose: () => void
}

/** Picks one thing. A tap chooses it and closes. */
function ChoiceDialog<T extends string>(props: ChoiceProps<T>) {
  const { title, detail, options, chosen, onChoose, onClose } = props
  return (
    <Dialog title={title} onClose={onClose}>
      {detail && <p>{detail}</p>}
      <div className="panel">
        {options.map(({ id, label, icon }) => (
          <button
            key={id}
            type="button"
            className="setting"
            aria-pressed={id === chosen}
            onClick={() => {
              onChoose(id)
              onClose()
            }}
          >
            <span className="badge">
              <Icon name={icon} />
            </span>
            <span>{label}</span>
            {id === chosen && <span className="muted">Chosen</span>}
          </button>
        ))}
      </div>
      <button type="button" className="button quiet" onClick={onClose}>
        Cancel
      </button>
    </Dialog>
  )
}

interface SplitProps {
  members: Member[]
  initial: string[]
  /** How the expense is split now, when that isn't equally. */
  otherSplit: string | null
  onDone: (memberIds: string[]) => void
  onClose: () => void
}

function SplitDialog({ members, initial, otherSplit, onDone, onClose }: SplitProps) {
  const [chosen, setChosen] = useState(initial)
  const [error, setError] = useState('')
  const done = () => {
    if (chosen.length === 0) return setError('Choose at least one person.')
    onDone(members.map((m) => m.id).filter((id) => chosen.includes(id)))
    onClose()
  }
  return (
    <Dialog title="Who shares it?" onClose={onClose}>
      <p>
        {otherSplit
          ? `This expense is split ${otherSplit.toLowerCase()}. It stays that way unless you split it equally here.`
          : 'The people you choose pay the same.'}
      </p>
      <div className="panel">
        {members.map((m) => (
          <label key={m.id} className="choice">
            <span>{nameWithStatus(m)}</span>
            <input
              type="checkbox"
              checked={chosen.includes(m.id)}
              onChange={(e) => {
                setError('')
                setChosen(e.target.checked ? [...chosen, m.id] : chosen.filter((id) => id !== m.id))
              }}
            />
          </label>
        ))}
      </div>
      <p className="error" role="alert">
        {error}
      </p>
      <button type="button" className="button" onClick={done}>
        {otherSplit ? 'Split equally' : 'Done'}
      </button>
      <button type="button" className="button quiet" onClick={onClose}>
        Cancel
      </button>
    </Dialog>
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
  const [payerId, setPayerId] = useState<string | null>(null)
  const [sharerIds, setSharerIds] = useState<string[] | null>(null)
  const [category, setCategory] = useState<CategoryId | null>(null)
  const [date, setDate] = useState<string | null>(null)
  const [id] = useState(newId)
  const [dialog, setDialog] = useState<'payer' | 'split' | 'category' | null>(null)
  const [errors, setErrors] = useState<string[]>([])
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
    const onlyPayer = payerId ?? (start.payers.length === 1 ? start.payers[0]!.memberId : null)
    return {
      ...start,
      amount: total,
      description: description === null ? start.description : description.trim(),
      date: date ?? start.date,
      category: category ?? start.category,
      // Several payers can't be shown here, so they stay until one person is chosen.
      payers: onlyPayer === null ? start.payers : paidBy(onlyPayer),
      split: sharerIds ? { kind: 'equal', memberIds: sharerIds } : start.split,
    }
  }

  const { members } = group
  const draft = build(group)
  const problem = checkExpense(draft, members)
  const problemText = problem && problemWords(problem, expense?.amount ?? 0)
  const shares = problem ? null : sharesOf(draft, members)
  const sharing =
    draft.split.kind === 'equal'
      ? draft.split.memberIds
      : [...sharesOf(expense ?? draft, members).keys()]
  const involved = new Set([...draft.payers.map((p) => p.memberId), ...sharing])
  // Someone who left stays in the expenses they were part of.
  const choices = members.filter((m) => !m.left || involved.has(m.id))

  // Closing twice would go back two screens.
  const close = () => {
    if (finished.current) return
    finished.current = true
    onClose()
  }

  const finish = (done: boolean) => {
    if (done) close()
    else setErrors([saveProblem()])
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (finished.current) return
    const dateOk = isDateKey(draft.date) && draft.date <= today
    if (problemText || !dateOk) {
      return setErrors([
        ...(problemText ? [problemText] : []),
        ...(dateOk ? [] : ['Choose today or an earlier date.']),
      ])
    }
    finish(
      changeGroup(group.id, (latest) => {
        const saved = build(latest)
        return {
          ...latest,
          expenses: latest.expenses.some((e) => e.id === saved.id)
            ? latest.expenses.map((e) => (e.id === saved.id ? saved : e))
            : [...latest.expenses, saved],
        }
      }),
    )
  }

  const summary = shares
    ? `${shareWords(shares)} ${spendingWords(shares, !expense)}`
    : problem?.code === 'bad-amount'
      ? "Type the amount to see each person's share."
      : problemText

  return (
    <main className="app">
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
        <ChoiceDialog
          title="Who paid?"
          detail={
            draft.payers.length > 1
              ? `Now: ${draft.payers
                  .map((p) => `${payerWords([p], members)} ${formatPesos(p.amount)}`)
                  .join(', ')}. Choosing one person replaces this.`
              : undefined
          }
          options={choices.map((m) => ({ id: m.id, label: nameWithStatus(m), icon: 'user' }))}
          chosen={draft.payers.length === 1 ? draft.payers[0]!.memberId : null}
          onChoose={setPayerId}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'split' && (
        <SplitDialog
          members={choices}
          initial={sharing}
          otherSplit={draft.split.kind === 'equal' ? null : splitWords(draft.split, members)}
          onDone={setSharerIds}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'category' && (
        <ChoiceDialog
          title="Category"
          options={CATEGORIES.map((c) => ({ ...c, icon: c.id }))}
          chosen={draft.category}
          onChoose={setCategory}
          onClose={() => setDialog(null)}
        />
      )}
    </main>
  )
}
