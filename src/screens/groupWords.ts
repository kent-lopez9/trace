import { GROUPS_PROBLEMS, SAVE_FAILED } from '../copy'
import { readGroups } from '../data/groupStorage'
import type { Unit } from '../domain/balances'
import { OWNER_ID, type Group, type GroupExpense, type Member, type Part, type Split } from '../domain/groups'
import { formatPesos } from '../domain/money'
import type { ExpenseProblem } from '../domain/split'
import type { CategoryId } from '../domain/types'

/** What to say after a change to a group couldn't be saved. */
export function saveProblem(): string {
  const { state } = readGroups()
  return state === 'ok' ? SAVE_FAILED : `${GROUPS_PROBLEMS[state].title}, so this wasn't saved.`
}

export const cleanName = (text: string) => text.trim().replace(/\s+/g, ' ')

const sameName = (a: string, b: string) => {
  const plain = (name: string) => cleanName(name).normalize('NFC').toLocaleLowerCase()
  return plain(a) === plain(b)
}

/** Why someone can't be added under this name, or null. */
export function nameProblem(text: string, taken: string[]): string | null {
  if (cleanName(text) === '') return 'Type a name first.'
  if (sameName(text, 'You')) return 'You are already in the group. Use another name for someone else.'
  const other = taken.find((name) => sameName(name, text))
  if (other === undefined) return null
  return `There is already someone called ${other}. Add a last name or initial to tell them apart.`
}

const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`

const present = (members: Member[]) => members.filter((m) => !m.left)

export const peopleCount = (members: Member[]) => people(present(members).length)

export const memberName = ({ id, name }: Member) => (id === OWNER_ID ? 'You' : name)

const namesOf = (ids: string[], members: Member[]) =>
  members.filter((m) => ids.includes(m.id)).map(memberName)

/** "Ben", or "You & Ben" for people who settle together. */
export function unitName(unit: Unit, members: Member[]): string {
  const names = namesOf(unit.memberIds, members)
  const last = names.pop() ?? ''
  return names.length > 0 ? `${names.join(', ')} & ${last}` : last
}

/** The words after a name, such as "Ben owes". */
export function balanceWords(unit: Unit, amount: number): string {
  if (amount === 0) return 'settled up'
  const plural = unit.memberIds.length > 1 || unit.memberIds.includes(OWNER_ID)
  if (amount > 0) return plural ? 'are owed' : 'is owed'
  return plural ? 'owe' : 'owes'
}

export function payerWords(payers: Part[], members: Member[]): string {
  const names = namesOf(payers.map((p) => p.memberId), members)
  return names.length > 2 ? people(names.length) : names.join(' and ')
}

const SPLITS = { exact: 'By exact amounts', shares: 'By shares', items: 'Item by item' }

export function splitWords(split: Split, members: Member[]): string {
  if (split.kind !== 'equal') return SPLITS[split.kind]
  const ids = split.memberIds
  if (ids.length === 1) return `Only ${ids[0] === OWNER_ID ? 'you' : namesOf(ids, members)[0]}`
  const here = present(members).map((m) => m.id)
  if (!ids.every((id) => here.includes(id))) return `Equally, ${people(ids.length)}`
  if (ids.length < here.length) return `Equally, ${ids.length} of ${here.length}`
  return here.length === 2 ? 'Equally, both' : `Equally, all ${here.length}`
}

/** What each person's share is, saying so when they differ. */
export function shareWords(shares: Map<string, number>): string {
  const amounts = [...shares.values()].sort((a, b) => b - a)
  const most = amounts[0] ?? 0
  const least = amounts.at(-1) ?? 0
  const how = (amount: number) =>
    `${formatPesos(amount)} for ${people(amounts.filter((a) => a === amount).length)}`
  if (amounts.length === 1) return `${how(most)}.`
  if (most === least) return `${formatPesos(most)} each.`
  if (amounts.every((a) => a === most || a === least)) return `${how(most)}, ${how(least)}.`
  return `Shares run from ${formatPesos(least)} to ${formatPesos(most)}.`
}

/** What the owner's own share does to their spending. */
export function spendingWords(shares: Map<string, number>, isNew: boolean): string {
  const own = shares.get(OWNER_ID) ?? 0
  if (own === 0) return isNew ? 'Nothing is added to your spending.' : 'None of it is your spending.'
  return isNew
    ? `Your spending goes up by ${formatPesos(own)}.`
    : `${formatPesos(own)} of it is your spending.`
}

/** `saved` is the amount before editing, which the payers and exact amounts still add up to. */
export function problemWords(problem: ExpenseProblem, saved: number): string {
  const keep = `add up to ${formatPesos(saved)}. Keep that amount, or choose`
  switch (problem.code) {
    case 'bad-amount':
      return 'Enter an amount.'
    case 'payers-missing':
    case 'payers-over':
      return `The payers ${keep} one person under Paid by.`
    case 'parts-missing':
    case 'parts-over':
      return `The exact amounts ${keep} an equal split under Split.`
    default:
      return 'Someone in this expense is no longer in the group. Check Paid by and Split.'
  }
}

/** The category of the expense added last, because the next one is often the same. */
export function lastCategory(group: Group): CategoryId {
  const last = group.expenses.reduce<GroupExpense | null>(
    (latest, e) => (latest && latest.createdAt > e.createdAt ? latest : e),
    null,
  )
  return last?.category ?? 'food'
}

export function newestExpenses(expenses: GroupExpense[]): GroupExpense[] {
  return [...expenses].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
}
