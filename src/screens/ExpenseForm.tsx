import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Icon } from '../components/Icon'
import { SAVE_FAILED } from '../copy'
import { useTrace } from '../data/DataProvider'
import { isDateKey } from '../domain/dates'
import { parsePesos } from '../domain/money'
import { CATEGORIES, type CategoryId, type Expense } from '../domain/types'

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'Backspace']

/** The amount after pressing a key, ignoring anything that wouldn't make a valid amount. */
function typeKey(text: string, key: string): string {
  if (key === 'Backspace') return text.slice(0, -1)
  const next = key === '.' && text === '' ? '0.' : text === '0' && key !== '.' ? key : text + key
  return /^\d{1,7}(\.\d{0,2})?$/.test(next) ? next : text
}

function showAmount(text: string): string {
  const [whole = '', decimals] = text.split('.')
  const grouped = Number(whole).toLocaleString('en-PH')
  return `₱${grouped}${decimals === undefined ? '' : `.${decimals}`}`
}

function editableAmount(centavos: number): string {
  return centavos % 100 === 0 ? String(centavos / 100) : (centavos / 100).toFixed(2)
}

interface Props {
  expense?: Expense
  onClose: () => void
  onDelete?: () => boolean
}

export function ExpenseForm({ expense, onClose, onDelete }: Props) {
  const { today, saveExpense } = useTrace()
  const [amount, setAmount] = useState(expense ? editableAmount(expense.amount) : '')
  const [category, setCategory] = useState<CategoryId | null>(expense?.category ?? null)
  // Until a date is picked it stays "today", even if midnight passes.
  const [pickedDate, setPickedDate] = useState(expense?.date)
  const [note, setNote] = useState(expense?.note ?? '')
  const [errors, setErrors] = useState<string[]>([])
  const finished = useRef(false)
  const date = pickedDate ?? today

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const typingElsewhere =
        event.target instanceof HTMLInputElement && event.target.type !== 'radio'
      if (typingElsewhere || event.ctrlKey || event.metaKey || event.altKey) return
      if (KEYS.includes(event.key)) {
        event.preventDefault()
        setAmount((text) => typeKey(text, event.key))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Closing twice would go back two screens.
  const close = () => {
    if (finished.current) return
    finished.current = true
    onClose()
  }

  const finish = (done: boolean) => {
    if (done) close()
    else setErrors([SAVE_FAILED])
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (finished.current) return
    const centavos = parsePesos(amount)
    const dateOk = isDateKey(date) && date <= today
    if (centavos === null || category === null || !dateOk) {
      return setErrors([
        ...(centavos === null ? ['Enter an amount.'] : []),
        ...(category === null ? ['Choose a category.'] : []),
        ...(dateOk ? [] : ['Choose today or an earlier date.']),
      ])
    }
    finish(saveExpense({ amount: centavos, category, date, note: note.trim() }, expense?.id))
  }

  return (
    <main className="app">
      <form className="screen form" onSubmit={submit} noValidate>
        <div className="between">
          <h1 className="title">{expense ? 'Edit expense' : 'Add expense'}</h1>
          <button type="button" className="icon-button" aria-label="Close" onClick={close}>
            <Icon name="close" />
          </button>
        </div>
        <div className="amount" aria-live="polite">
          {showAmount(amount)}
        </div>
        <fieldset className="categories">
          <legend className="sr-only">Category</legend>
          {CATEGORIES.map(({ id, label }) => (
            <label key={id}>
              <input
                type="radio"
                name="category"
                checked={category === id}
                onChange={() => setCategory(id)}
              />
              <Icon name={id} />
              {label}
            </label>
          ))}
        </fieldset>
        <div className="panel">
          <label className="field">
            <span className="muted">Date</span>
            <input
              type="date"
              max={today}
              value={date}
              onChange={(e) => setPickedDate(e.target.value)}
            />
          </label>
          <label className="field">
            <span className="muted">Note (optional)</span>
            <input
              type="text"
              maxLength={80}
              autoComplete="off"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
        </div>
        <div className="keypad">
          {KEYS.map((key) => (
            <button
              key={key}
              type="button"
              aria-label={
                key === '.' ? 'Decimal point' : key === 'Backspace' ? 'Delete last digit' : undefined
              }
              onClick={() => setAmount((text) => typeKey(text, key))}
            >
              {key === 'Backspace' ? <Icon name="backspace" /> : key}
            </button>
          ))}
        </div>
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
    </main>
  )
}
