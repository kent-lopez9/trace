import { useRef, useState, type FormEvent } from 'react'
import { Icon } from '../components/Icon'
import { newId } from '../data/DataProvider'
import { useGroups } from '../data/GroupsProvider'
import { OWNER_ID } from '../domain/groups'
import { leave, redirect } from '../route'
import { cleanName, nameProblem, saveProblem } from './groupWords'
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
      name: cleanName(name) === '' ? 'Give the group a name.' : undefined,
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
    <main className="app">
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
        <div className="add-person">
          <input
            ref={personInput}
            className="text-input"
            aria-label="Person's name"
            aria-describedby="person-error"
            placeholder="Add someone by name"
            autoComplete="off"
            enterKeyHint="next"
            maxLength={NAME_LIMIT}
            value={person}
            onChange={(e) => setPerson(e.target.value)}
            onKeyDown={(e) => {
              // Enter picks a suggestion while a name is still being composed.
              if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
              e.preventDefault()
              addPerson()
            }}
          />
          <button type="button" className="mini" onClick={addPerson}>
            Add
          </button>
        </div>
        <p className="error" id="person-error" role="alert">
          {errors.person}
        </p>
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
