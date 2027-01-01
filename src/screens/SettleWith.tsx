import { useState } from 'react'
import { newId } from '../data/DataProvider'
import { unitBalances, unitsOf, type Unit } from '../domain/balances'
import { OWNER_ID, type Group, type Member } from '../domain/groups'
import { settleAlone, settleTogether, unitWith } from '../domain/people'
import { DialogEnd } from './DialogEnd'
import { balanceSentence, isTogether, memberName, nameWithStatus, togetherWords, unitName } from './groupWords'
import { same } from './splitFields'
import { useGroupEdit } from './useGroupEdit'

const CHANGED = 'The group has just changed. Check this again, then save.'

const balanceOf = (group: Group, unit: Unit) =>
  unitBalances(group).find((b) => b.unit.id === unit.id)?.amount ?? 0

interface Props {
  group: Group
  member: Member
  onSaved: () => void
  onBack: () => void
}

/** Chooses who someone settles with. Couples and families are joined whole. */
export function SettleWith({ group, member, onSaved, onBack, onAlone }: Props & { onAlone: () => void }) {
  const edit = useGroupEdit(group.id)
  // People, not couples, because another tab can change who settles together.
  const [picked, setPicked] = useState<string[]>([])
  const [error, setError] = useState('')
  const { members } = group
  const own = unitWith(group, member.id)!
  const others = unitsOf(group).filter((u) => u.id !== own.id)
  const isPicked = (unit: Unit) => unit.memberIds.some((id) => picked.includes(id))

  const joinIn = (to: Group) => {
    const joined = settleTogether(to, [member.id, ...picked], newId())
    return { joined, unit: unitWith(joined, member.id) }
  }
  const { joined, unit } = joinIn(group)
  const chosen = others.some(isPicked)

  const save = () => {
    if (!chosen) return setError('Choose at least one person.')
    const problem = edit((latest) => {
      const now = joinIn(latest)
      // Saves only the people named here, not someone another tab has just paired with them.
      return same(now.unit?.memberIds, unit?.memberIds) ? now.joined : CHANGED
    })
    if (problem === null) onSaved()
    else setError(problem)
  }

  return (
    <>
      <p>
        Their balances are added together, so they pay or get paid as one. In an equal split, each
        person still counts.
      </p>
      {isTogether(own) && (
        <>
          <p>{`${unitName(own, members)} settle together now.`}</p>
          <button type="button" className="button quiet" onClick={onAlone}>
            Settle separately
          </button>
        </>
      )}
      {others.length > 0 ? (
        <div className="panel" role="group" aria-label={isTogether(own) ? 'Add to them' : 'Settle with'}>
          {others.map((u) => (
            <label key={u.id} className="choice">
              <span>
                {unitName(u, members, nameWithStatus)}
                {isTogether(u) && <span className="muted">Settle together</span>}
              </span>
              <input
                type="checkbox"
                checked={isPicked(u)}
                onChange={(e) => {
                  setError('')
                  setPicked(
                    e.target.checked
                      ? [...picked, ...u.memberIds]
                      : picked.filter((id) => !u.memberIds.includes(id)),
                  )
                }}
              />
            </label>
          ))}
        </div>
      ) : (
        <p className="panel empty">{isTogether(own) ? 'That is everyone in the group.' : 'Add someone to the group first.'}</p>
      )}
      {others.length > 0 ? (
        <DialogEnd
          status={unit && chosen && togetherWords(unit, balanceOf(joined, unit), members)}
          error={error}
          doneLabel="Save"
          onDone={save}
          onCancel={onBack}
        />
      ) : (
        <button type="button" className="button quiet" onClick={onBack}>
          Back
        </button>
      )}
    </>
  )
}

/** Takes someone out of a couple or family, showing each balance that leaves behind. */
export function SettleSeparately({ group, member, onSaved, onBack }: Props) {
  const edit = useGroupEdit(group.id)
  const [error, setError] = useState('')
  const { members } = group
  const unit = unitWith(group, member.id)!
  const after = settleAlone(group, member.id)
  const results = unitBalances(after).filter((b) => b.unit.memberIds.some((id) => unit.memberIds.includes(id)))
  const name = member.id === OWNER_ID ? 'You' : memberName(member)

  const save = () => {
    const problem = edit((latest) =>
      same(unitWith(latest, member.id)?.memberIds, unit.memberIds) ? settleAlone(latest, member.id) : CHANGED,
    )
    if (problem === null) onSaved()
    else setError(problem)
  }
  return (
    <>
      <p>
        {isTogether(unit)
          ? `${name} will have ${member.id === OWNER_ID ? 'your' : 'a'} balance of ${member.id === OWNER_ID ? 'your' : 'their'} own again. Each payment stays with the person it was saved for, so the balances will be:`
          : `${name} already ${member.id === OWNER_ID ? 'settle' : 'settles'} separately.`}
      </p>
      <ul className="panel roomy dialog-body">
        {results.map((b) => (
          <li key={b.unit.id}>{balanceSentence(b.unit, b.amount, members)}</li>
        ))}
      </ul>
      <DialogEnd error={error} doneLabel="Separate" onDone={save} onCancel={onBack} />
    </>
  )
}
