import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Dialog } from '../components/Dialog'
import { Icon } from '../components/Icon'
import { Segmented } from '../components/Segmented'
import { newId } from '../data/DataProvider'
import type { GroupExpense, Item, Member, Split } from '../domain/groups'
import { formatPesos, MAX_CENTAVOS } from '../domain/money'
import { amountsTotal, MAX_SHARES, sharersOf, sharesOf } from '../domain/split'
import { DialogEnd, focusFirstProblem } from './DialogEnd'
import { assignedWords, billWords, itemPeople, nameWithStatus, stillInWords } from './groupWords'
import { ItemEditor } from './ItemEditor'
import { PeopleChoice } from './PeopleChoice'
import { PersonAmounts } from './PersonAmounts'
import {
  chosenIn,
  fieldsOf,
  isProblem,
  itemsAmong,
  readParts,
  readShares,
  readSplit,
  same,
  type SplitFields,
  type Texts,
} from './splitFields'
import { useListed } from './useListed'

const KINDS = [
  { value: 'equal', label: 'Equally' },
  { value: 'exact', label: 'Exact amounts' },
  { value: 'shares', label: 'Shares' },
  { value: 'items', label: 'Item by item' },
] as const

const HINTS: Record<Split['kind'], string> = {
  equal: 'The people you choose pay the same.',
  exact: "Type each person's share. Leave it blank for anyone not sharing.",
  shares: 'Someone with 2 shares pays twice as much as someone with 1. Use 0 for anyone not sharing.',
  items: "Add what's on the receipt and who shared each item.",
}

interface ShareCountsProps {
  members: Member[]
  texts: Texts
  /** What each person would pay, or null until that can be worked out. */
  amounts: Map<string, number> | null
  onChange: (texts: Texts) => void
}

function ShareCounts({ members, texts, amounts, onChange }: ShareCountsProps) {
  const id = useId()
  return (
    <div className="panel">
      {members.map((m) => {
        const name = nameWithStatus(m)
        const text = texts[m.id] ?? '0'
        const shares = readShares(text)
        const errorId = `${id}-${m.id}`
        const set = (next: string | number) => onChange({ ...texts, [m.id]: String(next) })
        return (
          <div key={m.id} className="person-field">
            <div className="choice">
              <span>
                {name}
                {shares === 0 ? (
                  <span className="muted">Not sharing</span>
                ) : (
                  amounts?.has(m.id) && <span className="muted">{formatPesos(amounts.get(m.id)!)}</span>
                )}
              </span>
              <div className="share-count">
                <button
                  type="button"
                  aria-label={`One share less for ${name}`}
                  disabled={shares === null || shares === 0}
                  onClick={() => set(shares! - 1)}
                >
                  <Icon name="minus" />
                </button>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  aria-label={`Shares for ${name}`}
                  aria-invalid={shares === null}
                  aria-describedby={shares === null ? errorId : undefined}
                  value={text}
                  // Typing replaces the number instead of adding to it.
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => set(e.target.value)}
                />
                <button
                  type="button"
                  aria-label={`One share more for ${name}`}
                  disabled={shares === null || shares === MAX_SHARES}
                  onClick={() => set(shares! + 1)}
                >
                  <Icon name="plus" />
                </button>
              </div>
            </div>
            {shares === null && (
              <p className="error" id={errorId}>
                {`Use a whole number from 0 to ${MAX_SHARES}.`}
              </p>
            )}
          </div>
        )
      })}
    </div>
  )
}

const ADD_ITEM = 'add-item'
const rowId = (item: Item) => `item-${item.id}`

const itemName = (item: Item, items: Item[]) => item.name || `Item ${items.indexOf(item) + 1}`

interface ItemListProps {
  items: Item[]
  members: Member[]
  onEdit: (item: Item) => void
}

function ItemList({ items, members, onEdit }: ItemListProps) {
  if (items.length === 0) return <p className="panel empty">No items yet.</p>
  return (
    <ul className="panel" aria-label="Items">
      {items.map((item) => (
        <li key={item.id}>
          <button type="button" className="expense" id={rowId(item)} onClick={() => onEdit(item)}>
            <span className="expense-text">
              <span className="expense-title wrap">{itemName(item, items)}</span>{' '}
              <span className="muted">{itemPeople(item.memberIds, members)}</span>
            </span>{' '}
            <span className="expense-amount">{formatPesos(item.amount)}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

interface Props {
  /** Everyone in the group, including people who left. */
  members: Member[]
  /** People to list even if they left. */
  involved: string[]
  /** The expense as it is on the form. Its amount is 0 until it is typed. */
  expense: GroupExpense
  /** `bill` is given when the items' total should become the bill amount. */
  onDone: (split: Split, bill?: number) => void
  onClose: () => void
}

export function SplitDialog({ members: everyone, involved, expense, onDone, onClose }: Props) {
  const bill = expense.amount
  // Follows the form until something is changed here, because another tab can change either.
  const current = fieldsOf(expense.split)
  const [changed, setChanged] = useState<SplitFields | null>(null)
  const fields = changed ?? current
  const members = useListed(everyone, involved, chosenIn(fields))
  const [editing, setEditing] = useState<Item | null>(null)
  const [useTotal, setUseTotal] = useState(false)
  const [error, setError] = useState('')
  /** What to focus after an item: the item itself, or Add item ready for the next one. */
  const returnTo = useRef<string | null>(null)

  useEffect(() => {
    if (editing || returnTo.current === null) return
    const target = document.getElementById(returnTo.current) ?? document.getElementById(ADD_ITEM)
    target?.focus()
    returnTo.current = null
  }, [editing])

  const { kind } = fields
  const items = itemsAmong(fields.items, everyone)
  const change = (next: Partial<SplitFields>) => {
    setError('')
    setChanged({ ...fields, ...next })
  }

  if (editing) {
    const known = items.some((i) => i.id === editing.id)
    const back = () => setEditing(null)
    return (
      <Dialog
        title={known ? `Edit ${itemName(editing, items)}` : 'Add an item'}
        keepOpen
        onBack={back}
        onClose={onClose}
      >
        <ItemEditor
          key={editing.id}
          members={everyone}
          involved={involved}
          item={editing}
          onSave={(item) => {
            // By id, so saving twice can't add it twice.
            change({ items: known ? items.map((i) => (i.id === item.id ? item : i)) : [...items, item] })
            back()
          }}
          onRemove={() => {
            change({ items: items.filter((i) => i.id !== editing.id) })
            back()
          }}
          onCancel={back}
        />
      </Dialog>
    )
  }

  const split = readSplit(fields, members)
  const itemsTotal = amountsTotal(items)
  const canUseTotal = kind === 'items' && bill === 0 && itemsTotal > 0 && itemsTotal <= MAX_CENTAVOS

  const status = (): ReactNode => {
    switch (kind) {
      case 'equal':
        return null
      case 'exact': {
        const parts = readParts(fields.exact, members)
        return isProblem(parts) ? 'Fix the amount marked above.' : assignedWords(bill, parts)
      }
      case 'shares': {
        if (isProblem(split) || split.kind !== 'shares') return null
        const count = split.weights.reduce((total, w) => total + w.shares, 0)
        const total = `${count} ${count === 1 ? 'share' : 'shares'} in total.`
        return bill > 0 ? total : `${total} The bill amount isn't typed yet.`
      }
      case 'items':
        return (
          items.length > 0 &&
          `${billWords(bill, items)} ${stillInWords(chosenIn(fields), members)}`.trim()
        )
    }
  }

  const done = () => {
    if (isProblem(split)) {
      focusFirstProblem()
      return setError(split.problem)
    }
    const total = canUseTotal && useTotal ? itemsTotal : undefined
    const gone = sharersOf(expense.split).some((id) => !everyone.some((m) => m.id === id))
    // Left alone, so what is saved keeps its order and another tab's change to it.
    if (total !== undefined || gone || !same(split, readSplit(current, members))) onDone(split, total)
    onClose()
  }

  return (
    <Dialog title="How is it split?" keepOpen={useTotal || !same(fields, current)} onClose={onClose}>
      <Segmented
        label="How it is split"
        options={KINDS}
        value={kind}
        onChange={(value) => change({ kind: value })}
      />
      <p>{HINTS[kind]}</p>
      {kind === 'equal' && (
        <PeopleChoice
          members={members}
          chosen={fields.sharers}
          onChange={(sharers) => change({ sharers })}
        />
      )}
      {kind === 'exact' && (
        <PersonAmounts
          members={members}
          texts={fields.exact}
          onChange={(exact) => change({ exact })}
        />
      )}
      {kind === 'shares' && (
        <ShareCounts
          members={members}
          texts={fields.shares}
          amounts={bill > 0 && !isProblem(split) ? sharesOf({ ...expense, split }, members) : null}
          onChange={(shares) => change({ shares })}
        />
      )}
      {kind === 'items' && (
        <>
          {/* Above the list, so it stays in reach however long the receipt is. */}
          <button
            type="button"
            className="button quiet"
            id={ADD_ITEM}
            onClick={() => {
              returnTo.current = ADD_ITEM
              setEditing({
                id: newId(),
                name: '',
                amount: 0,
                memberIds: members.filter((m) => !m.left).map((m) => m.id),
              })
            }}
          >
            Add item
          </button>
          {canUseTotal && (
            <label className="panel choice">
              <span>{`Use ${formatPesos(itemsTotal)} as the bill amount`}</span>
              <input
                type="checkbox"
                checked={useTotal}
                onChange={(e) => setUseTotal(e.target.checked)}
              />
            </label>
          )}
          <ItemList
            items={items}
            members={members}
            onEdit={(item) => {
              returnTo.current = rowId(item)
              setEditing(item)
            }}
          />
        </>
      )}
      <DialogEnd
        status={status()}
        error={error}
        doneLabel="Done"
        onDone={done}
        onCancel={onClose}
      />
    </Dialog>
  )
}
