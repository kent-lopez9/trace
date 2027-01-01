import { useGroups } from '../data/GroupsProvider'
import { readGroups } from '../data/groupStorage'
import type { Group } from '../domain/groups'
import { saveProblem } from './groupWords'

/** An edit of the group as it is stored now. It returns words instead when it can't be done. */
export type GroupEdit = (latest: Group) => Group | string

/** Saves edits to a group, returning what went wrong or null. */
export function useGroupEdit(groupId: string) {
  const { changeGroup } = useGroups()
  return (edit: GroupEdit): string | null => {
    let refused = null as string | null
    const done = changeGroup(groupId, (latest) => {
      const next = edit(latest)
      if (typeof next !== 'string') return next
      refused = next
      return latest
    })
    return refused ?? (done ? null : saveProblem())
  }
}

/** The group as it is stored now, or undefined once it is deleted. */
export function storedGroup(id: string): Group | undefined {
  const now = readGroups()
  return now.state === 'ok' ? now.data.groups.find((g) => g.id === id) : undefined
}

/** True when another tab deleted the group. Changing it then would bring it back. */
export const isDeleted = (id: string) => readGroups().state === 'ok' && !storedGroup(id)
