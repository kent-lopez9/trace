import { useState, type FormEvent } from 'react'
import { NAME_LIMIT } from './Welcome'

interface Props {
  label: string
  button: string
  initial: string
  decimal?: boolean
  /** Returns what went wrong, or null once saved. */
  onSave: (text: string) => string | null
  onClose: () => void
  /** Where Cancel goes, when that isn't closing. */
  onCancel?: () => void
}

/** One thing to type, inside a dialog. */
export function EditForm({ label, button, initial, decimal, onSave, onClose, onCancel = onClose }: Props) {
  const [text, setText] = useState(initial)
  const [error, setError] = useState('')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const problem = onSave(text)
    if (problem) setError(problem)
    else onClose()
  }
  return (
    <form className="dialog-body" onSubmit={submit} noValidate>
      <input
        className="text-input"
        aria-label={label}
        aria-describedby="edit-error"
        inputMode={decimal ? 'decimal' : 'text'}
        maxLength={decimal ? 14 : NAME_LIMIT}
        autoComplete="off"
        autoFocus
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setError('')
        }}
      />
      <p className="error" id="edit-error" aria-live="polite">
        {error}
      </p>
      <button type="submit" className="button">
        {button}
      </button>
      <button type="button" className="button quiet" onClick={onCancel}>
        Cancel
      </button>
    </form>
  )
}
