import { go } from '../route'
import { Icon } from './Icon'
import { Logo } from './Logo'

interface Props {
  title: string
  detail?: string
  /** Settings itself leaves this out, because the button would do nothing there. */
  settings?: boolean
}

export function Header({ title, detail, settings = true }: Props) {
  return (
    <header className="header between">
      <div>
        <h1 className="title">{title}</h1>
        {detail && <p className="muted">{detail}</p>}
      </div>
      <div className="header-end">
        {settings && (
          <button
            type="button"
            className="icon-button"
            aria-label="Settings"
            onClick={() => go('settings')}
          >
            <Icon name="settings" />
          </button>
        )}
        <Logo size={40} />
      </div>
    </header>
  )
}
