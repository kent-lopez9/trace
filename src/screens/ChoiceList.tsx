import { Icon, type IconName } from '../components/Icon'

interface Props<T extends string> {
  options: { id: T; label: string; icon: IconName }[]
  chosen: T | null
  onChoose: (id: T) => void
}

/** Rows to pick one thing from with a tap. */
export function ChoiceList<T extends string>({ options, chosen, onChoose }: Props<T>) {
  return (
    <div className="panel">
      {options.map(({ id, label, icon }) => (
        <button
          key={id}
          type="button"
          className="setting"
          aria-pressed={id === chosen}
          onClick={() => onChoose(id)}
        >
          <span className="badge">
            <Icon name={icon} />
          </span>
          <span>{label}</span>
          {id === chosen && <span className="muted">Chosen</span>}
        </button>
      ))}
    </div>
  )
}
