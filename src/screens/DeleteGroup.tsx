import { useState } from 'react'
import { Dialog } from '../components/Dialog'
import { useTrace } from '../data/DataProvider'
import { useGroups } from '../data/GroupsProvider'
import type { Group } from '../domain/groups'
import { formatPesos } from '../domain/money'
import { contentsOf } from '../domain/people'
import { shareId } from '../domain/spending'
import { DialogEnd } from './DialogEnd'
import { deleteWords, saveProblem } from './groupWords'
import type { Notify } from './PersonDialog'
import { same } from './splitFields'
import { storedGroup } from './useGroupEdit'

interface Props {
  group: Group
  onDone: Notify
  onClose: () => void
}

/** Deletes a group once the person has seen what goes, and chosen what happens to their share. */
export function DeleteGroup({ group, onDone, onClose }: Props) {
  const { replaceExpenses } = useTrace()
  const { addGroup, changeGroup, removeGroup } = useGroups()
  const [keep, setKeep] = useState(true)
  const [error, setError] = useState('')
  const contents = contentsOf(group)
  const share = formatPesos(contents.ownShare)

  const putBack = (removed: Group) => {
    // A form open in another tab may have brought it back already.
    if (storedGroup(removed.id)) return true
    if (!addGroup(removed)) return false
    // Its live shares count again, so the kept copies are of no use. They are ignored if they stay.
    replaceExpenses(removed.expenses.map((e) => shareId(e.id)), [])
    return true
  }

  const remove = () => {
    // What is stored is what goes, and what Undo brings back. Another tab may have changed it.
    const latest = storedGroup(group.id)
    if (latest && !same(contentsOf(latest), contents)) {
      // Saving it as it is shows the new numbers.
      return setError(
        changeGroup(group.id, (g) => g)
          ? 'The group has just changed. Check this again before you delete it.'
          : saveProblem(),
      )
    }
    if (!removeGroup(group.id, keep)) return setError(saveProblem())
    if (latest) onDone('Group deleted', () => putBack(latest))
    else onDone('This group was already deleted')
  }

  return (
    <Dialog title={`Delete ${group.name}?`} onClose={onClose}>
      {deleteWords(contents).map((words) => (
        <p key={words}>{words}</p>
      ))}
      {contents.ownShare > 0 && (
        <fieldset className="panel share-choice">
          <legend>{`Your share was ${share}. What should happen to it?`}</legend>
          <label className="choice">
            <span>
              {`Keep ${share} in your spending`}
              <span className="muted">It becomes ordinary expenses, so past months don't change.</span>
            </span>
            <input type="radio" name="share" checked={keep} onChange={() => setKeep(true)} />
          </label>
          <label className="choice">
            <span>
              {`Remove ${share} from your spending`}
              <span className="muted">Past months will show that you spent less.</span>
            </span>
            <input type="radio" name="share" checked={!keep} onChange={() => setKeep(false)} />
          </label>
        </fieldset>
      )}
      <DialogEnd error={error} doneLabel="Delete group" onDone={remove} onCancel={onClose} />
    </Dialog>
  )
}
