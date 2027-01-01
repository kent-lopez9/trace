import { unitBalances, unitsOf, type Unit } from './balances'
import { OWNER_ID, type Group, type Member } from './groups'
import { fromGroups, spendingOf } from './spending'
import { sharersOf } from './split'

/** How many of a group's expenses and payments there are, for a person or for everyone. */
export interface History {
  expenses: number
  payments: number
}

export function historyOf(group: Group, memberId: string): History {
  return {
    expenses: group.expenses.filter(
      (e) => e.payers.some((p) => p.memberId === memberId) || sharersOf(e.split).includes(memberId),
    ).length,
    payments: group.payments.filter((p) => p.from === memberId || p.to === memberId).length,
  }
}

export function hasHistory(group: Group, memberId: string): boolean {
  const { expenses, payments } = historyOf(group, memberId)
  return expenses + payments > 0
}

/** The people someone settles with, themselves included. */
export const unitWith = (group: Group, memberId: string): Unit | undefined =>
  unitsOf(group).find((u) => u.memberIds.includes(memberId))

const change = (group: Group, id: string, changes: Partial<Member>): Group => ({
  ...group,
  members: group.members.map((m) => (m.id === id ? { ...m, ...changes } : m)),
})

/** One person can't settle together, so a value nobody else has is cleared. */
function clearLoneUnits(group: Group): Group {
  const alone = (m: Member) =>
    m.unit !== null && !group.members.some((other) => other.id !== m.id && other.unit === m.unit)
  return { ...group, members: group.members.map((m) => (alone(m) ? { ...m, unit: null } : m)) }
}

export const renameMember = (group: Group, id: string, name: string) => change(group, id, { name })

/** Takes someone out, or marks them as having left when the group's past needs them. */
export function removeMember(group: Group, id: string): Group {
  if (id === OWNER_ID) return group
  if (hasHistory(group, id)) return change(group, id, { left: true })
  return clearLoneUnits({ ...group, members: group.members.filter((m) => m.id !== id) })
}

export const bringBack = (group: Group, id: string) => change(group, id, { left: false })

/** Undoes taking someone out of `before`, without undoing what happened in the group since. */
export function restoreMember(group: Group, before: Group, id: string): Group {
  const index = before.members.findIndex((m) => m.id === id)
  const member = before.members[index]
  if (!member || group.members.some((m) => m.id === id)) return group

  // The same place in the list, which decides who gets leftover centavos.
  const here = (m: Member) => group.members.some((other) => other.id === m.id)
  const previous = before.members.slice(0, index).findLast(here)
  const place = previous ? group.members.findIndex((m) => m.id === previous.id) + 1 : 0

  const partners = before.members.filter(
    (m) => m.id !== id && m.unit !== null && m.unit === member.unit,
  )
  // Taking out one of two also cleared the other's unit. It comes back unless they settle with
  // someone else by now.
  const only = partners.length === 1 ? partners[0]!.id : null
  const members = group.members.map((m) =>
    m.id === only && m.unit === null ? { ...m, unit: member.unit } : m,
  )
  return clearLoneUnits({
    ...group,
    members: [...members.slice(0, place), member, ...members.slice(place)],
  })
}

/** Joins these people, and everyone they already settle with. `key` must be new to the group. */
export function settleTogether(group: Group, memberIds: string[], key: string): Group {
  const joined = new Set(
    unitsOf(group)
      .filter((u) => u.memberIds.some((id) => memberIds.includes(id)))
      .flatMap((u) => u.memberIds),
  )
  return clearLoneUnits({
    ...group,
    members: group.members.map((m) => (joined.has(m.id) ? { ...m, unit: key } : m)),
  })
}

/** Takes one person out of a couple or family. The others still settle together. */
export const settleAlone = (group: Group, id: string) =>
  clearLoneUnits(change(group, id, { unit: null }))

/** What deleting a group takes away. */
export interface Contents extends History {
  /** What people still owe each other, in centavos. */
  unpaid: number
  /** The owner's part of the expenses, which counts as their spending. */
  ownShare: number
}

export function contentsOf(group: Group): Contents {
  return {
    expenses: group.expenses.length,
    payments: group.payments.length,
    unpaid: unitBalances(group).reduce((total, b) => total + Math.max(0, b.amount), 0),
    ownShare: fromGroups(spendingOf([], [group])),
  }
}
