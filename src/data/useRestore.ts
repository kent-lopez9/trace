import type { Backup } from './backup'
import { useTrace } from './DataProvider'
import { useGroups } from './GroupsProvider'
import { readGroups, type GroupsResult } from './groupStorage'
import { readStored } from './storage'

export type RestoreProblem =
  | Exclude<GroupsResult['state'], 'ok'>
  | 'save-failed'
  /** The groups couldn't be saved, and then the old expenses couldn't be put back. */
  | 'only-expenses'

/** Why a backup can't replace the groups on this phone, or null when it can. */
export function groupsInTheWay(backup: Backup): RestoreProblem | null {
  if (!backup.groups) return null
  const { state } = readGroups()
  return state === 'ok' ? null : state
}

/** Replaces the data on this phone with a backup. Returns what went wrong, or null once done. */
export function useRestore(): (backup: Backup) => RestoreProblem | null {
  const { data, replaceAll } = useTrace()
  const { replaceGroups } = useGroups()
  return (backup) => {
    const problem = groupsInTheWay(backup)
    if (problem) return problem
    const stored = readStored()
    const before = typeof stored !== 'string' && stored.ok ? stored.data : data
    if (!replaceAll({ ...backup.data, onboarded: true })) return 'save-failed'
    // A backup without groups leaves the current ones alone.
    if (!backup.groups || replaceGroups({ version: 1, groups: backup.groups })) return null
    return replaceAll(before) ? 'save-failed' : 'only-expenses'
  }
}
