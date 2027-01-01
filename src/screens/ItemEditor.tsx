import { useEffect, useId, useRef, useState } from 'react'
import { editableAmount } from '../components/useAmount'
import type { Item, Member } from '../domain/groups'
import { parsePesos } from '../domain/money'
import { DialogEnd } from './DialogEnd'
import { PeopleChoice } from './PeopleChoice'
import { amountProblem } from './splitFields'
import { useListed } from './useListed'

interface Props {
  /** Everyone in the group, including people who left. */
  members: Member[]
  /** People to list even if they left. */
  involved: string[]
  /** A new item has an amount of 0. */
  item: Item
  onSave: (item: Item) => void
  onRemove: () => void
  onCancel: () => void
}

/** One line of a receipt: its name, its amount and who shares it. */
export function ItemEditor({ members, involved, item, onSave, onRemove, onCancel }: Props) {
  const isNew = item.amount === 0
  const [name, setName] = useState(item.name)
  const [text, setText] = useState(isNew ? '' : editableAmount(item.amount))
  const [chosen, setChosen] = useState(item.memberIds)
  const listed = useListed(members, involved, chosen)
  // Without anyone another tab has removed from the group.
  const sharers = chosen.filter((s) => members.some((m) => m.id === s))
  const [tried, setTried] = useState(false)
  const id = useId()
  const nameInput = useRef<HTMLInputElement>(null)
  const amountInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (isNew) nameInput.current?.focus()
  }, [isNew])

  const amount = parsePesos(text)
  // Only a missing amount waits for Save: anything typed wrongly is explained at once.
  const problem = amountProblem(text) ?? (tried && amount === null ? "Enter the item's amount." : null)

  const save = () => {
    setTried(true)
    if (amountProblem(text) !== null || amount === null) return amountInput.current?.focus()
    if (sharers.length === 0) return
    const unchanged =
      sharers.length === item.memberIds.length && sharers.every((s) => item.memberIds.includes(s))
    onSave({
      ...item,
      name: name.trim(),
      amount,
      memberIds: unchanged
        ? item.memberIds
        : members.map((m) => m.id).filter((memberId) => sharers.includes(memberId)),
    })
  }

  return (
    <>
      <div className="item-fields">
        <label className="muted" htmlFor={`${id}-name`}>
          Name (optional)
        </label>
        <input
          id={`${id}-name`}
          ref={nameInput}
          className="text-input"
          autoComplete="off"
          enterKeyHint="next"
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) amountInput.current?.focus()
          }}
        />
        <label className="muted" htmlFor={`${id}-amount`}>
          Amount
        </label>
        <input
          id={`${id}-amount`}
          ref={amountInput}
          className="text-input"
          inputMode="decimal"
          autoComplete="off"
          placeholder="₱0"
          aria-invalid={problem !== null}
          aria-describedby={`${id}-problem`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            // Saving moves the focus to a button, which the same key press would then tap.
            e.preventDefault()
            save()
          }}
        />
        <p className="error" id={`${id}-problem`} role="alert">
          {problem}
        </p>
      </div>
      <h3 className="item-people">Who shared it?</h3>
      <PeopleChoice members={listed} chosen={sharers} onChange={setChosen} />
      {!isNew && (
        <button type="button" className="button danger" onClick={onRemove}>
          Remove item
        </button>
      )}
      <DialogEnd
        error={tried && sharers.length === 0 ? 'Choose at least one person.' : ''}
        doneLabel="Save item"
        onDone={save}
        onCancel={onCancel}
      />
    </>
  )
}
