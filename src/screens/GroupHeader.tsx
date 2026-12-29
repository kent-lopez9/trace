import type { ReactNode } from 'react'
import { Icon } from '../components/Icon'
import { leave } from '../route'

interface Props {
  title: string
  detail: string
  /** Where Back goes when nothing in Trace was open before this. */
  parent: string
  /** A button for the far end. */
  children?: ReactNode
}

/** The top of a screen inside a group, with a way back. */
export function GroupHeader({ title, detail, parent, children }: Props) {
  return (
    <header className="header group-header">
      <button type="button" className="icon-button" aria-label="Back" onClick={() => leave(parent)}>
        <Icon name="previous" />
      </button>
      <div>
        <h1 className="title">{title}</h1>
        <p className="muted">{detail}</p>
      </div>
      {children}
    </header>
  )
}
