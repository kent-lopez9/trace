import { Icon } from './Icon'

export type Tab = 'home' | 'history' | 'insights' | 'settings'

interface Props {
  tab: Tab
  onTab: (tab: Tab) => void
  onAdd: () => void
}

export function NavBar({ tab, onTab, onAdd }: Props) {
  const item = (id: Tab, label: string) => (
    <button
      type="button"
      className="nav-item"
      aria-current={tab === id ? 'page' : undefined}
      onClick={() => onTab(id)}
    >
      <Icon name={id} />
      {label}
    </button>
  )
  return (
    <nav className="nav" aria-label="Main">
      <div className="nav-inner">
        {item('home', 'Home')}
        {item('history', 'History')}
        <button type="button" className="nav-add" aria-label="Add expense" onClick={onAdd}>
          <Icon name="plus" />
        </button>
        {item('insights', 'Insights')}
        {item('settings', 'Settings')}
      </div>
    </nav>
  )
}
