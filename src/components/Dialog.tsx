import { useEffect, useId, useRef, useState, type ReactNode } from 'react'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
}

export function Dialog({ title, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  // Read before anything in the dialog can take the focus.
  const [opener] = useState(() => document.activeElement)
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal()
    return () => {
      if (opener instanceof HTMLElement) opener.focus()
    }
  }, [opener])
  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        // A file picker's own cancel event bubbles up here too.
        if (event.target === ref.current) onClose()
      }}
      onClick={(event) => {
        if (event.target === ref.current) onClose()
      }}
    >
      <div className="dialog-body">
        <h2 className="title" id={titleId}>
          {title}
        </h2>
        {children}
      </div>
    </dialog>
  )
}
