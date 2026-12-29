import type { ReactNode, Ref } from 'react'

interface Props {
  status?: ReactNode
  error: string
  doneLabel: string
  cancelRef?: Ref<HTMLButtonElement>
  onDone: () => void
  onCancel: () => void
}

/** The buttons of a long dialog, with how things stand. They stay in view while the rest scrolls. */
export function DialogEnd({ status, error, doneLabel, cancelRef, onDone, onCancel }: Props) {
  return (
    <div className="dialog-end">
      <p className="status" aria-live="polite">
        {error === '' && status}
      </p>
      <p className="error" role="alert">
        {error}
      </p>
      <button type="button" className="button quiet" ref={cancelRef} onClick={onCancel}>
        Cancel
      </button>
      <button type="button" className="button" onClick={onDone}>
        {doneLabel}
      </button>
    </div>
  )
}

/** Moves to the first field with a problem, which can be out of sight in a long list. */
export function focusFirstProblem() {
  document.querySelector<HTMLElement>('dialog[open] [aria-invalid="true"]')?.focus()
}
