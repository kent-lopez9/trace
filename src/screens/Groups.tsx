import { Header } from '../components/Header'
import { Row } from '../components/Row'
import { StartFresh } from '../components/StartFresh'
import { GROUPS_PROBLEMS } from '../copy'
import { deliverFile } from '../data/backup'
import { useGroups } from '../data/GroupsProvider'
import { readGroups } from '../data/groupStorage'
import { unitBalances } from '../domain/balances'
import { OWNER_ID, type Group } from '../domain/groups'
import { formatPesos } from '../domain/money'
import { go } from '../route'
import { peopleCount } from './groupWords'

function GroupRow({ group }: { group: Group }) {
  const own = unitBalances(group).find((b) => b.unit.memberIds.includes(OWNER_ID))?.amount ?? 0
  return (
    <Row
      icon="groups"
      title={group.name}
      wrap
      detail={peopleCount(group.members)}
      amount={own === 0 ? undefined : formatPesos(Math.abs(own))}
      note={own === 0 ? 'settled up' : own > 0 ? 'owed to you' : 'you owe'}
      onClick={() => go(`group/${group.id}`)}
    />
  )
}

function downloadUnreadable() {
  const result = readGroups()
  if (result.state !== 'unreadable') return
  void deliverFile(new File([result.raw], 'trace-unreadable-groups.txt', { type: 'text/plain' }))
}

export function Groups() {
  const { state, groups, startFresh } = useGroups()
  if (state !== 'ok') {
    const { title, text } = GROUPS_PROBLEMS[state]
    return (
      <>
        <Header title="Groups" />
        <h2 className="section">{title}</h2>
        <p>{text}</p>
        {state === 'unreadable' && (
          <StartFresh
            warning="This erases the groups on this phone. It can't be undone. Your personal expenses stay."
            onDownload={downloadUnreadable}
            onStartFresh={startFresh}
          />
        )}
      </>
    )
  }
  return (
    <>
      <Header title="Groups" detail="Split what you spend together" />
      {groups.length > 0 ? (
        <ul className="panel group-list" aria-label="Your groups">
          {/* By age, so a group that Undo brings back returns to its place. */}
          {[...groups].sort((a, b) => a.createdAt - b.createdAt).map((group) => (
            <GroupRow key={group.id} group={group} />
          ))}
        </ul>
      ) : (
        <p className="empty">
          No groups yet. Make one for a trip, a meal or a shared home, and Trace works out who owes
          whom.
        </p>
      )}
      <button
        type="button"
        className={groups.length > 0 ? 'button quiet' : 'button'}
        onClick={() => go('group/new')}
      >
        {groups.length > 0 ? 'New group' : 'Create a group'}
      </button>
    </>
  )
}
