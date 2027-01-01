import { useEffect, useRef, useState } from 'react'
import { Dialog } from '../components/Dialog'
import { SettingText } from '../components/SettingText'
import { newId } from '../data/DataProvider'
import { unitBalances } from '../domain/balances'
import type { Group, Member } from '../domain/groups'
import { unitWith } from '../domain/people'
import { DeleteGroup } from './DeleteGroup'
import { EditForm } from './EditForm'
import { GroupHeader } from './GroupHeader'
import {
  cleanName,
  groupNameProblem,
  leftDetail,
  memberName,
  memberNameProblem,
  partnerWords,
} from './groupWords'
import { PersonDialog, type Notify } from './PersonDialog'
import { PersonInput } from './PersonInput'
import { useGroupEdit } from './useGroupEdit'

interface PeopleProps {
  label: string
  people: Member[]
  detailOf: (member: Member) => string | undefined
  onOpen: (id: string) => void
}

function People({ label, people, detailOf, onOpen }: PeopleProps) {
  return (
    <ul className="panel" aria-label={label}>
      {people.map((m) => (
        <li key={m.id}>
          <button type="button" className="setting" onClick={() => onOpen(m.id)}>
            <SettingText icon="user" label={memberName(m)} detail={detailOf(m)} />
          </button>
        </li>
      ))}
    </ul>
  )
}

interface Props {
  group: Group
  onDone: Notify
  /** Like `onDone`, once the group is gone. */
  onDeleted: Notify
}

/** A group's name and people, and deleting it. */
export function EditGroup({ group, onDone, onDeleted }: Props) {
  const edit = useGroupEdit(group.id)
  const [open, setOpen] = useState<'name' | 'delete' | { person: string } | null>(null)
  const [person, setPerson] = useState('')
  const [error, setError] = useState('')
  const personInput = useRef<HTMLInputElement>(null)
  const peopleHeading = useRef<HTMLHeadingElement>(null)
  const added = useRef(false)
  const wasOpen = useRef(false)

  // Someone removed or moved to the other list takes along the row that had the focus.
  useEffect(() => {
    if (open === null && wasOpen.current && document.activeElement === document.body) {
      peopleHeading.current?.focus({ preventScroll: true })
    }
    wasOpen.current = open !== null
  }, [open])

  const { members } = group
  const left = members.filter((m) => m.left)
  const partners = (m: Member) => partnerWords(unitWith(group, m.id)!, m.id, members) ?? undefined
  const balances = unitBalances(group)
  const balanceNow = (m: Member) => {
    const { unit, amount } = balances.find((b) => b.unit.memberIds.includes(m.id))!
    return leftDetail(unit, amount, members)
  }
  const close = () => setOpen(null)

  const addPerson = () => {
    personInput.current?.focus()
    // The second tap of a double tap finds the box already empty.
    if (person === '' && added.current) return
    const id = newId()
    const problem = edit(
      (latest) =>
        memberNameProblem(person, latest.members) ?? {
          ...latest,
          members: [...latest.members, { id, name: cleanName(person), unit: null, left: false }],
        },
    )
    setError(problem ?? '')
    if (problem !== null) return
    added.current = true
    setPerson('')
  }

  return (
    <>
      <GroupHeader title="Edit group" detail={group.name} parent={`group/${group.id}`} />
      <div className="panel">
        <button type="button" className="setting" onClick={() => setOpen('name')}>
          <SettingText icon="groups" label="Group name" detail={group.name} />
        </button>
      </div>

      <h2 className="section" ref={peopleHeading} tabIndex={-1}>
        People
      </h2>
      <People
        label="People"
        people={members.filter((m) => !m.left)}
        detailOf={partners}
        onOpen={(id) => setOpen({ person: id })}
      />
      <PersonInput
        ref={personInput}
        value={person}
        error={error}
        onChange={(text) => {
          added.current = false
          setError('')
          setPerson(text)
        }}
        onAdd={addPerson}
      />
      <p className="muted tip">
        New people share new expenses, never past ones. Tap a person to rename them, choose who they
        settle with or remove them.
      </p>

      {left.length > 0 && (
        <>
          <h2 className="section">Left the group</h2>
          <People
            label="Left the group"
            people={left}
            detailOf={balanceNow}
            onOpen={(id) => setOpen({ person: id })}
          />
          <p className="muted tip">They aren't in new expenses. Tap a person to bring them back.</p>
        </>
      )}

      <button type="button" className="button danger section" onClick={() => setOpen('delete')}>
        Delete group
      </button>

      {open === 'name' && (
        <Dialog title="Group name" onClose={close}>
          <EditForm
            label="Group name"
            button="Save name"
            initial={group.name}
            onSave={(text) =>
              groupNameProblem(text) ?? edit((latest) => ({ ...latest, name: cleanName(text) }))
            }
            onClose={close}
          />
        </Dialog>
      )}
      {open === 'delete' && <DeleteGroup group={group} onDone={onDeleted} onClose={close} />}
      {open !== null && typeof open === 'object' && (
        <PersonDialog group={group} memberId={open.person} onDone={onDone} onClose={close} />
      )}
    </>
  )
}
