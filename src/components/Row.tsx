import type { ReactNode } from 'react'
import { Icon, type IconName } from './Icon'

interface Props {
  icon: IconName
  title: string
  detail?: string | false
  /** Shown on the right, with a smaller line under it. */
  amount?: string
  note?: string | false
  /** Shows the whole title on several lines instead of cutting it short. */
  wrap?: boolean
  /** Without it the row is only text. */
  onClick?: () => void
}

/** One line of a list: an icon, what it is, and an amount. */
export function Row({ icon, title, detail, amount, note, wrap, onClick }: Props) {
  const content: ReactNode = (
    <>
      <span className="badge">
        <Icon name={icon} />
      </span>
      <span className="expense-text">
        <span className={wrap ? 'expense-title wrap' : 'expense-title'}>{title}</span>
        {detail && <span className="muted">{detail}</span>}
      </span>
      <span className="expense-amount">
        {amount}
        {note && <span className="muted">{note}</span>}
      </span>
    </>
  )
  return (
    <li>
      {onClick ? (
        <button type="button" className="expense" onClick={onClick}>
          {content}
        </button>
      ) : (
        <div className="expense">{content}</div>
      )}
    </li>
  )
}
