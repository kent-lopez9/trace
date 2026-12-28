import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Group, GroupExpense, GroupsData } from '../domain/groups'
import { shareId, spendingOf, type SpendingEntry } from '../domain/spending'
import type { Expense } from '../domain/types'
import { askToPersist, useTrace } from './DataProvider'
import { GROUPS_KEY, readGroups, readStoredGroups, saveGroups, type GroupsResult } from './groupStorage'

/** Every action returns false when the change could not be saved. */
interface Actions {
  /** Adds a new group. Never replaces one that is already there. */
  addGroup(group: Group): boolean
  /**
   * Runs `edit` on the group as it is stored now. Change only what the person changed: returning
   * a copy held since a form opened would undo what another tab did.
   */
  changeGroup(id: string, edit: (group: Group) => Group): boolean
  /** `keepShare` turns the owner's shares into personal expenses first. */
  removeGroup(id: string, keepShare: boolean): boolean
  /** Erases unreadable groups, so ask first. Does nothing to newer or blocked ones. */
  startFresh(): boolean
  /** Refuses while the current groups are unreadable, newer or blocked. */
  replaceGroups(data: GroupsData): boolean
}

interface Groups extends Actions {
  state: GroupsResult['state']
  /** Empty unless the state is 'ok'. */
  groups: Group[]
}

const GroupsContext = createContext<Groups | null>(null)
const NONE: Group[] = []

export function useGroups(): Groups {
  const groups = useContext(GroupsContext)
  if (!groups) throw new Error('useGroups needs a GroupsProvider')
  return groups
}

/** Everything the owner spent: personal expenses and their share of group expenses. */
export function useSpending(): SpendingEntry[] {
  const { data } = useTrace()
  const { groups } = useGroups()
  return useMemo(() => spendingOf(data.expenses, groups), [data.expenses, groups])
}

export function GroupsProvider({ children }: { children: ReactNode }) {
  const { replaceExpenses } = useTrace()
  const [loaded, setLoaded] = useState(readGroups)
  // The same as `loaded`, readable by actions without waiting for a render.
  const shown = useRef(loaded)
  // Groups another tab deleted, so a form still open here can bring its group back.
  const lastSeen = useRef(new Map<string, Group>())

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== GROUPS_KEY && event.key !== null) return
      const stored = readStoredGroups()
      // If storage was emptied, what is on screen is the only copy left, so keep it.
      if (stored === 'nothing') return
      if (shown.current.state === 'ok') {
        for (const group of shown.current.data.groups) lastSeen.current.set(group.id, group)
      }
      shown.current = stored
      setLoaded(stored)
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const actions = useMemo<Actions>(() => {
    const show = (result: GroupsResult) => {
      shown.current = result
      setLoaded(result)
    }
    const store = (groups: Group[]) => {
      const data: GroupsData = { version: 1, groups }
      if (!saveGroups(data)) return false
      askToPersist()
      show({ state: 'ok', data })
      return true
    }
    // Every action starts from what is stored now, so a save made in another tab isn't lost.
    const latest = () => {
      const stored = readStoredGroups()
      return stored === 'nothing' ? shown.current : stored
    }
    const onScreen = (id: string) =>
      (shown.current.state === 'ok' && shown.current.data.groups.find((g) => g.id === id)) ||
      lastSeen.current.get(id)
    /**
     * Saves groups after swapping the personal copies of some shares for others. Copies go first:
     * they aren't counted while their group expense is stored, so stopping halfway changes no
     * totals. The group must therefore already be in storage.
     */
    const storeWithCopies = (groups: Group[], expenses: GroupExpense[], copies: Expense[]) => {
      const ids = expenses.map((e) => shareId(e.id))
      const removed = replaceExpenses(ids, copies)
      if (!removed) return false
      if (store(groups)) return true
      replaceExpenses(ids, removed)
      return false
    }
    return {
      // Saving refuses repeated ids, so this can't replace a group.
      addGroup: (group) => {
        const now = latest()
        return now.state === 'ok' && store([...now.data.groups, group])
      },
      changeGroup: (id, edit) => {
        const now = latest()
        if (now.state !== 'ok') return false
        const { groups } = now.data
        const stored = groups.find((g) => g.id === id)
        const before = stored ?? onScreen(id)
        if (!before) return false
        const after = edit(before)
        const kept = new Set(after.expenses.map((e) => e.id))
        const dropped = before.expenses.filter((e) => !kept.has(e.id))
        // Deleted elsewhere: bring it back as it was first, so its live shares count if a later
        // step fails.
        const current = stored ? groups : [...groups, before]
        if (!stored && !store(current)) return false
        return storeWithCopies(
          current.map((g) => (g.id === id ? after : g)),
          dropped,
          [],
        )
      },
      removeGroup: (id, keepShare) => {
        const now = latest()
        if (now.state !== 'ok') return false
        const { groups } = now.data
        const group = groups.find((g) => g.id === id)
        if (!group) {
          show(now)
        } else if (
          !storeWithCopies(
            groups.filter((g) => g.id !== id),
            group.expenses,
            keepShare ? ownShares(group) : [],
          )
        ) {
          return false
        }
        lastSeen.current.delete(id)
        return true
      },
      startFresh: () => {
        const now = latest()
        // Another tab may have fixed them since the person was asked.
        if (now.state === 'ok') {
          show(now)
          return true
        }
        return now.state === 'unreadable' && store([])
      },
      replaceGroups: (data) => {
        if (latest().state !== 'ok' || !store(data.groups)) return false
        lastSeen.current.clear()
        return true
      },
    }
  }, [replaceExpenses])

  const value = useMemo(
    () => ({
      state: loaded.state,
      groups: loaded.state === 'ok' ? loaded.data.groups : NONE,
      ...actions,
    }),
    [loaded, actions],
  )
  return <GroupsContext value={value}>{children}</GroupsContext>
}

function ownShares(group: Group): Expense[] {
  return spendingOf([], [group]).map(({ share: _, ...expense }) => expense)
}
