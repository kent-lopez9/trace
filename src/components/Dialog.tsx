import { useEffect, useId, useRef, useState, type ReactNode } from 'react'

interface Props {
  /** Changing it means a new step: the new title gets the focus, from the top. */
  title: string
  onClose: () => void
  /** Escape goes back a step with this instead of closing. */
  onBack?: () => void
  /** Ignores taps outside, so a stray one can't lose what was typed. */
  keepOpen?: boolean
  children: ReactNode
}

/** End the children with a `dialog-end` to keep its buttons in view while the rest scrolls. */
export function Dialog({ title, onClose, onBack, keepOpen, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const shownTitle = useRef(title)
  const titleId = useId()
  // Read before anything in the dialog can take the focus.
  const [opener] = useState(() => document.activeElement)
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal()
    return () => {
      if (opener instanceof HTMLElement) opener.focus()
    }
  }, [opener])

  useEffect(() => {
    if (shownTitle.current === title) return
    shownTitle.current = title
    if (ref.current) ref.current.scrollTop = 0
    // A step can focus one of its own fields instead.
    if (!heading.current || ref.current?.contains(document.activeElement)) return
    // Set only now, so opening a dialog still focuses its first control.
    heading.current.tabIndex = -1
    heading.current.focus()
  }, [title])

  // The phone keyboard covers the page instead of resizing it, so fit in what is left.
  useEffect(() => {
    const view = window.visualViewport
    if (!view) return
    const fit = () => {
      const style = ref.current?.style
      if (!style) return
      const page = document.documentElement.clientHeight
      const zoomed = view.scale > 1.01
      const covered = !zoomed && page - view.height > 100
      style.setProperty('--visible', covered ? `${view.height}px` : null)
      style.top = covered ? `${view.offsetTop}px` : ''
      style.bottom = covered ? `${page - view.offsetTop - view.height}px` : ''
    }
    const resized = () => {
      fit()
      const typing = document.activeElement
      if (typing instanceof HTMLInputElement && ref.current?.contains(typing)) {
        typing.scrollIntoView({ block: 'nearest' })
      }
    }
    fit()
    view.addEventListener('resize', resized)
    view.addEventListener('scroll', fit)
    return () => {
      view.removeEventListener('resize', resized)
      view.removeEventListener('scroll', fit)
    }
  }, [])

  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        // A file picker's own cancel event bubbles up here too.
        if (event.target !== ref.current) return
        // Browsers close the dialog anyway when the event can't be cancelled.
        if (onBack && event.cancelable) {
          event.preventDefault()
          onBack()
        } else onClose()
      }}
      onClick={(event) => {
        if (event.target === ref.current && !keepOpen) onClose()
      }}
    >
      <div className="dialog-body">
        <h2 className="title" id={titleId} ref={heading}>
          {title}
        </h2>
        {children}
      </div>
    </dialog>
  )
}
