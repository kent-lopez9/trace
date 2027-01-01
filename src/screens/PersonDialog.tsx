import { useState } from 'react'
import { Dialog } from '../components/Dialog'
import { SettingText } from '../components/SettingText'
import { unitBalances } from '../domain/balances'
import { OWNER_ID, type Group } from '../domain/groups'
import {
  bringBack,
  hasHistory,
  historyOf,
  removeMember,
  renameMember,
  restoreMember,
  unitWith,
} from '../domain/people'
import { DialogEnd } from './DialogEnd'
import { EditForm } from './EditForm'
import {
  balanceSentence,
  cleanName,
  historyWords,
  memberName,
  memberNameProblem,
  partnerWords,
} from './groupWords'
import { SettleSeparately, SettleWith } from './SettleWith'
import { isDeleted, useGroupEdit } from './useGroupEdit'

/** Shows what was done. `undo` returns true, false when it can't be saved, or why it can't be done. */
export type Notify = (message: string, undo?: () => boolean | string) => void

interface Props {
  group: Group
  memberId: string
  onDone: Notify
  onClose: () => void
}

type Step = 'menu' | 'name' | 'settle' | 'alone' | 'remove'

/** Everything that can be changed about one person in a group. */
export function PersonDialog({ group, memberId, onDone, onClose }: Props) {
  const edit = useGroupEdit(group.id)
  const [step, setStep] = useState<Step>('menu')
  const [error, setError] = useState('')
  const found = group.members.find((m) => m.id === memberId)
  const [opened] = useState(found)
  const member = found ?? opened
  if (!member) return null
  const name = memberName(member)
  const own = memberId === OWNER_ID

  if (!found) {
    return (
      <Dialog title={`${name} was removed`} onClose={onClose}>
        <p>The group has changed. {name} is no longer in it.</p>
        <button type="button" className="button" onClick={onClose}>
          Close
        </button>
      </Dialog>
    )
  }

  const go = (next: Step) => {
    setError('')
    setStep(next)
  }
  const back = () => go('menu')
  const finish = (problem: string | null) => {
    if (problem === null) onClose()
    else setError(problem)
  }

  const undoEdit = (change: (latest: Group) => Group | string) => () => {
    // Changing a group that another tab deleted would bring it back.
    if (isDeleted(group.id)) return true
    return edit(change) ?? true
  }

  const remove = () => {
    let before = group
    let after = group
    // Decided on the group as stored now: another tab may have just added an expense with them.
    const problem = edit((latest) => {
      before = latest
      after = removeMember(latest, memberId)
      return after
    })
    if (problem === null) {
      if (after.members.some((m) => m.id === memberId)) {
        onDone(
          // Whoever saw no warning is told why the person is still listed.
          past ? `${name} left the group` : `${name} is in an expense or payment now, so was marked as left`,
          undoEdit((latest) => bringBack(latest, memberId)),
        )
      } else {
        onDone(
          `${name} removed`,
          undoEdit((latest) => {
            const taken = memberNameProblem(name, latest.members, memberId)
            return taken
              ? `${name} can't come back while someone else has the same name.`
              : restoreMember(latest, before, memberId)
          }),
        )
      }
    }
    finish(problem)
  }

  const unit = unitWith(group, memberId)!
  const balance = unitBalances(group).find((b) => b.unit.id === unit.id)!.amount
  const still = balanceSentence(unit, balance, group.members, true)
  const past = hasHistory(group, memberId)

  const titles: Record<Step, string> = {
    menu: name,
    name: `Rename ${name}`,
    settle: own ? 'Who do you settle with?' : `Who does ${name} settle with?`,
    alone: 'Settle separately?',
    remove: `Remove ${name}?`,
  }

  return (
    <Dialog
      title={titles[step]}
      onClose={onClose}
      onBack={step === 'menu' ? undefined : step === 'alone' ? () => go('settle') : back}
      keepOpen={step === 'name' || step === 'settle'}
    >
      {step === 'menu' && (
        <>
          {member.left && <p>{`${name} left the group and isn't in new expenses. ${still}`}</p>}
          <div className="panel">
            {!own && (
              <button type="button" className="setting" onClick={() => go('name')}>
                <SettingText icon="user" label="Name" detail={name} />
              </button>
            )}
            <button type="button" className="setting" onClick={() => go('settle')}>
              <SettingText
                icon="groups"
                label="Settling together"
                detail={partnerWords(unit, memberId, group.members) ?? (own ? 'You settle alone' : 'Settles alone')}
              />
            </button>
          </div>
          {own && (
            <p className="muted">
              You can't be removed, because this group is kept on your phone. If you no longer need it, delete the group.
            </p>
          )}
          <p className="error" role="alert">
            {error}
          </p>
          {member.left && (
            <button
              type="button"
              className="button"
              onClick={() => {
                const problem = edit((latest) => bringBack(latest, memberId))
                if (problem === null) onDone(`${name} is back in the group`)
                finish(problem)
              }}
            >
              Bring back
            </button>
          )}
          {!own && (!member.left || !past) && (
            <button type="button" className="button danger" onClick={past ? () => go('remove') : remove}>
              Remove from group
            </button>
          )}
          <button type="button" className="button quiet" onClick={onClose}>
            Close
          </button>
        </>
      )}
      {step === 'name' && (
        <EditForm
          label="Name"
          button="Save name"
          initial={member.name}
          onSave={(text) =>
            edit((latest) =>
              latest.members.some((m) => m.id === memberId)
                ? (memberNameProblem(text, latest.members, memberId) ??
                  renameMember(latest, memberId, cleanName(text)))
                : `${name} is no longer in the group.`,
            )
          }
          onClose={onClose}
          onCancel={back}
        />
      )}
      {step === 'settle' && (
        <SettleWith group={group} member={member} onSaved={onClose} onBack={back} onAlone={() => go('alone')} />
      )}
      {step === 'alone' && (
        <SettleSeparately group={group} member={member} onSaved={onClose} onBack={() => go('settle')} />
      )}
      {step === 'remove' && (
        <>
          <p>{`${name} is in ${historyWords(historyOf(group, memberId))}. ${still}`}</p>
          <p>
            {past
              ? `${name} will be marked as having left and won't be in new expenses. Past expenses and the balance stay, and anything unpaid must still be settled. You can bring ${name} back here.`
              : 'Nothing in the group depends on them any more.'}
          </p>
          <DialogEnd
            error={error}
            doneLabel={past ? 'Mark as left' : 'Remove'}
            onDone={remove}
            onCancel={back}
          />
        </>
      )}
    </Dialog>
  )
}
