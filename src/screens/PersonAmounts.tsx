import { useId } from 'react'
import type { Member } from '../domain/groups'
import { nameWithStatus } from './groupWords'
import { amountProblem, type Texts } from './splitFields'

interface Props {
  members: Member[]
  texts: Texts
  onChange: (texts: Texts) => void
}

/** An amount to type for each person. */
export function PersonAmounts({ members, texts, onChange }: Props) {
  const id = useId()
  return (
    <div className="panel">
      {members.map((m) => {
        const text = texts[m.id] ?? ''
        const problem = amountProblem(text)
        const errorId = `${id}-${m.id}`
        return (
          <div key={m.id} className="person-field">
            <label className="choice">
              <span>{nameWithStatus(m)}</span>
              <input
                className="mini-input"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                placeholder="₱0"
                aria-label={`Amount for ${nameWithStatus(m)}`}
                aria-invalid={problem !== null}
                aria-describedby={problem ? errorId : undefined}
                value={text}
                onChange={(e) => onChange({ ...texts, [m.id]: e.target.value })}
              />
            </label>
            {problem && (
              <p className="error" id={errorId}>
                {problem}
              </p>
            )}
          </div>
        )
      })}
    </div>
  )
}
