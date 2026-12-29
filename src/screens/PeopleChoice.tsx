import type { Member } from '../domain/groups'
import { nameWithStatus } from './groupWords'

interface Props {
  members: Member[]
  chosen: string[]
  onChange: (memberIds: string[]) => void
}

/** Ticks who takes part. */
export function PeopleChoice({ members, chosen, onChange }: Props) {
  return (
    <div className="panel">
      {members.map((m) => (
        <label key={m.id} className="choice">
          <span>{nameWithStatus(m)}</span>
          <input
            type="checkbox"
            checked={chosen.includes(m.id)}
            onChange={(e) =>
              onChange(e.target.checked ? [...chosen, m.id] : chosen.filter((id) => id !== m.id))
            }
          />
        </label>
      ))}
    </div>
  )
}
