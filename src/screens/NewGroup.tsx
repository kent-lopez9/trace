import { useRef, useState, type FormEvent } from 'react'
import { Icon } from '../components/Icon'
import { useDoubleTap } from '../components/useDoubleTap'
import { newId } from '../data/DataProvider'
import { useGroups } from '../data/GroupsProvider'
import { OWNER_ID } from '../domain/groups'
import { leave, redirect } from '../route'
import { cleanName, groupNameProblem, nameProblem, saveProblem } from './groupWords'
import { PersonInput } from './PersonInput'
import { NAME_LIMIT } from './Welcome'

interface Errors {
  name?: string
  person?: string
  save?: string
}

export function NewGroup() {
  const { addGroup } = useGroups()
  const [name, setName] = useState('')
  const [people, setPeople] = useState<string[]>([])
  const [person, setPerson] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const personInput = useRef<HTMLInputElement>(null)
  const finished = useRef(false)
  const doubleTap = useDoubleTap()

  const addPerson = () => {
    const problem = nameProblem(person, people)
    setErrors({ ...errors, person: problem ?? undefined })
    if (!problem) {
      setPeople([...people, cleanName(person)])
      setPerson('')
    }
    personInput.current?.focus()
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (finished.current) return
    // A name still in the box counts, so it isn't lost when Add wasn't tapped.
    const typing = cleanName(person) !== ''
    const everyone = typing ? [...people, cleanName(person)] : people
    const problems: Errors = {
      name: groupNameProblem(name) ?? undefined,
      person:
        (typing && nameProblem(person, people)) ||
        (everyone.length === 0 ? 'Add at least one other person.' : undefined),
    }
    if (problems.name || problems.person) return setErrors(problems)
    const id = newId()
    const saved = addGroup({
      id,
      name: cleanName(name),
      members: [
        { id: OWNER_ID, name: '', unit: null, left: false },
        ...everyone.map((each) => ({ id: newId(), name: each, unit: null, left: false })),
      ],
      expenses: [],
      payments: [],
      createdAt: Date.now(),
    })
    if (!saved) return setErrors({ save: saveProblem() })
    finished.current = true
    // Replaces this form, so Back from the group goes to the list.
    redirect(`group/${id}`)
  }

  const close = () => {
    if (finished.current) return
    finished.current = true
    leave('groups')
  }

  return (
    <main className="app" {...doubleTap}>
      <form className="screen form" onSubmit={submit} noValidate>
        <div className="between">
          <h1 className="title">New group</h1>
          <button type="button" className="icon-button" aria-label="Close" onClick={close}>
            <Icon name="close" />
          </button>
        </div>
        <label className="section" htmlFor="group-name">
          Group name
        </label>
        <input
          id="group-name"
          className="text-input"
          aria-describedby="group-name-error"
          autoComplete="off"
          maxLength={NAME_LIMIT}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <p className="error" id="group-name-error" role="alert">
          {errors.name}
        </p>
        <h2 className="section">People</h2>
        <ul className="panel">
          <li className="between person">
            <span>You</span>
            <span className="muted">Always included</span>
          </li>
          {people.map((each) => (
            <li key={each} className="between person">
              <span>{each}</span>
              <button
                type="button"
                className="icon-button"
                aria-label={`Remove ${each}`}
                onClick={() => setPeople(people.filter((p) => p !== each))}
              >
                <Icon name="close" />
              </button>
            </li>
          ))}
        </ul>
        <PersonInput
          ref={personInput}
          value={person}
          error={errors.person}
          onChange={setPerson}
          onAdd={addPerson}
        />
        <div className="form-end push">
          <p className="error" role="alert">
            {errors.save}
          </p>
          <button type="submit" className="button">
            Create group
          </button>
        </div>
      </form>
    </main>
  )
}
