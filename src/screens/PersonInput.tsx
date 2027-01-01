import type { Ref } from 'react'
import { NAME_LIMIT } from './Welcome'

interface Props {
  ref: Ref<HTMLInputElement>
  value: string
  error?: string
  onChange: (text: string) => void
  onAdd: () => void
}

/** Adds someone to a group by name. */
export function PersonInput({ ref, value, error, onChange, onAdd }: Props) {
  return (
    <>
      <div className="add-person">
        <input
          ref={ref}
          className="text-input"
          aria-label="Person's name"
          aria-describedby="person-error"
          placeholder="Add someone by name"
          autoComplete="off"
          enterKeyHint="next"
          maxLength={NAME_LIMIT}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            // Enter picks a suggestion while a name is still being composed.
            if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
            e.preventDefault()
            onAdd()
          }}
        />
        <button type="button" className="mini" onClick={onAdd}>
          Add
        </button>
      </div>
      <p className="error" id="person-error" role="alert">
        {error}
      </p>
    </>
  )
}
