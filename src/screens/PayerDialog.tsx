import { useState } from 'react'
import { Dialog } from '../components/Dialog'
import type { Member, Part } from '../domain/groups'
import { formatPesos } from '../domain/money'
import { ChoiceList } from './ChoiceList'
import { DialogEnd, focusFirstProblem } from './DialogEnd'
import { assignedWords, nameWithStatus, payerWords } from './groupWords'
import { PersonAmounts } from './PersonAmounts'
import { isProblem, readParts, same, textsOf, type Texts } from './splitFields'
import { useListed } from './useListed'

/** Not a member id, because those are 'me' or made by newId. */
const SEVERAL = 'several'

interface Props {
  /** Everyone in the group, including people who left. */
  members: Member[]
  /** People to list even if they left. */
  involved: string[]
  /** The bill in centavos, or 0 until it is typed. */
  bill: number
  payers: Part[]
  /** Who paid it all, or null when several people paid. */
  onlyPayer: string | null
  onOne: (memberId: string) => void
  onSeveral: (payers: Part[]) => void
  onClose: () => void
}

export function PayerDialog(props: Props) {
  const { bill, payers, onlyPayer, onOne, onSeveral, onClose } = props
  const [initial] = useState<Texts>(() => (onlyPayer === null ? textsOf(payers) : {}))
  const [texts, setTexts] = useState(initial)
  const members = useListed(
    props.members,
    props.involved,
    Object.keys(texts).filter((id) => texts[id] !== ''),
  )
  const [typing, setTyping] = useState(false)
  const [error, setError] = useState('')

  if (!typing) {
    return (
      <Dialog title="Who paid?" onClose={onClose}>
        {onlyPayer === null && (
          <p>
            {`Now: ${payers
              .map((p) => `${payerWords([p], members)} ${formatPesos(p.amount)}`)
              .join(', ')}. Choosing one person replaces this.`}
          </p>
        )}
        <ChoiceList
          options={[
            ...members.map((m) => ({ id: m.id, label: nameWithStatus(m), icon: 'user' as const })),
            { id: SEVERAL, label: 'Several people', icon: 'groups' },
          ]}
          chosen={onlyPayer ?? SEVERAL}
          onChoose={(id) => {
            if (id === SEVERAL) return setTyping(true)
            onOne(id)
            onClose()
          }}
        />
        <button type="button" className="button quiet" onClick={onClose}>
          Cancel
        </button>
      </Dialog>
    )
  }

  const parts = readParts(texts, members)
  const done = () => {
    if (isProblem(parts)) {
      focusFirstProblem()
      return setError(parts.problem)
    }
    if (parts.length === 0) return setError('Type an amount for at least one person.')
    // Left alone, so what is saved keeps its order and another tab's change to it.
    const gone = payers.some((p) => !props.members.some((m) => m.id === p.memberId))
    if (gone || !same(parts, readParts(initial, members))) onSeveral(parts)
    onClose()
  }
  return (
    <Dialog title="How much did each pay?" keepOpen={!same(texts, initial)} onClose={onClose}>
      <p>Leave it blank for anyone who didn't pay.</p>
      <PersonAmounts
        members={members}
        texts={texts}
        onChange={(next) => {
          setError('')
          setTexts(next)
        }}
      />
      <DialogEnd
        status={isProblem(parts) ? 'Fix the amount marked above.' : assignedWords(bill, parts)}
        error={error}
        doneLabel="Done"
        onDone={done}
        onCancel={onClose}
      />
    </Dialog>
  )
}
