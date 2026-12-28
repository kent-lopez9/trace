import { Icon } from './Icon'
import { KEYS } from './useAmount'

export function Keypad({ onPress }: { onPress: (key: string) => void }) {
  return (
    <div className="keypad">
      {KEYS.map((key) => (
        <button
          key={key}
          type="button"
          aria-label={
            key === '.' ? 'Decimal point' : key === 'Backspace' ? 'Delete last digit' : undefined
          }
          onClick={() => onPress(key)}
        >
          {key === 'Backspace' ? <Icon name="backspace" /> : key}
        </button>
      ))}
    </div>
  )
}
