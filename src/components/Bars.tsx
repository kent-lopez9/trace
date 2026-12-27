export interface Bar {
  key: string
  label: string
  /** Read out by screen readers, including the amount. */
  description: string
  total: number
  highlighted?: boolean
  disabled?: boolean
}

export function Bars({ bars, onSelect }: { bars: Bar[]; onSelect: (key: string) => void }) {
  const largest = Math.max(1, ...bars.map((b) => b.total))
  return (
    <div className="bars">
      {bars.map((bar) => (
        <button
          key={bar.key}
          type="button"
          className={bar.highlighted ? 'bar on' : 'bar'}
          aria-label={bar.description}
          disabled={bar.disabled}
          onClick={() => onSelect(bar.key)}
        >
          <span className="bar-space">
            <span className="bar-fill" style={{ height: `${(bar.total / largest) * 100}%` }} />
          </span>
          {bar.label}
        </button>
      ))}
    </div>
  )
}
