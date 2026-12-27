import { Icon } from './Icon'

interface Props {
  label: string
  /** What one step is, such as "month". */
  unit: string
  atLatest: boolean
  onPrevious: () => void
  onNext: () => void
}

export function Stepper({ label, unit, atLatest, onPrevious, onNext }: Props) {
  return (
    <div className="stepper">
      <button type="button" aria-label={`Previous ${unit}`} onClick={onPrevious}>
        <Icon name="previous" />
      </button>
      <span aria-live="polite">{label}</span>
      <button type="button" aria-label={`Next ${unit}`} disabled={atLatest} onClick={onNext}>
        <Icon name="next" />
      </button>
    </div>
  )
}
