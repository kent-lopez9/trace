import { GROUPS_PROBLEMS, SAVE_FAILED } from '../copy'
import { readGroups } from '../data/groupStorage'
import type { Unit } from '../domain/balances'
import { OWNER_ID, type Group, type GroupExpense, type Member, type Part, type Split } from '../domain/groups'
import { formatPesos } from '../domain/money'
import { amountsTotal, leftToAssign, type ExpenseProblem } from '../domain/split'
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

/** For lists where someone who left can still appear. */
export const nameWithStatus = (m: Member) =>
  m.left ? `${memberName(m)} (left the group)` : memberName(m)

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

/** Names one or two people, and counts more. */
function peopleNames(ids: string[], members: Member[]): string {
  const names = namesOf(ids, members)
  return names.length > 2 ? people(names.length) : names.join(' and ')
}

export const payerWords = (payers: Part[], members: Member[]) =>
  peopleNames(payers.map((p) => p.memberId), members)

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

/** Why an expense can't be saved. Says by how much when amounts don't match the bill. */
export function problemWords(problem: ExpenseProblem, { payers, split }: GroupExpense): string {
  switch (problem.code) {
    case 'bad-amount':
      return 'Enter an amount.'
    case 'payers-missing':
    case 'payers-over':
      return `The payers ${mismatch(problem, payers)} Change Paid by or the amount.`
    case 'parts-missing':
    case 'parts-over': {
      const parts = split.kind === 'exact' ? split.parts : []
      return `The exact amounts ${mismatch(problem, parts)} Change Split or the amount.`
    }
    default:
      return 'Someone in this expense is no longer in the group. Check Paid by and Split.'
  }
}

function mismatch({ code, by }: { code: string; by: number }, parts: Part[]): string {
  const how = code.endsWith('missing')
    ? `so ${formatPesos(by)} is missing`
    : `which is ${formatPesos(by)} over`
  return `add up to ${formatPesos(amountsTotal(parts))}, ${how}.`
}

type Amounts = { amount: number }[]

/** How amounts typed for each person compare with the bill, which is 0 until it is typed. */
export function assignedWords(bill: number, parts: Amounts): string {
  if (bill === 0) {
    const typed = amountsTotal(parts)
    return typed === 0
      ? 'Nothing typed yet.'
      : `Adds up to ${formatPesos(typed)}. The bill amount isn't typed yet.`
  }
  const left = leftToAssign(bill, parts)
  const whole = `the ${formatPesos(bill)} bill`
  if (left === 0) return `Adds up to ${whole}.`
  return left > 0
    ? `${formatPesos(left)} of ${whole} is still missing.`
    : `${formatPesos(-left)} over ${whole}.`
}

/** What a bill that differs from its items means. The bill is 0 until it is typed. */
export function billWords(bill: number, items: Amounts): string {
  const total = `The items add up to ${formatPesos(amountsTotal(items))}`
  if (bill === 0) return `${total}.`
  const extra = leftToAssign(bill, items)
  if (extra === 0) return `${total}, the same as the bill.`
  const [how, what] = extra > 0 ? ['more', 'service charge'] : ['less', 'discount']
  return `${total}. The bill is ${formatPesos(Math.abs(extra))} ${how}, which counts as a ${what} and is spread by what each person ordered.`
}

/** Follows the shares line, so a mistyped bill doesn't pass as a service charge unseen. */
export function extraWords(bill: number, items: Amounts): string {
  const extra = leftToAssign(bill, items)
  if (extra === 0) return ''
  return ` Includes a ${formatPesos(Math.abs(extra))} ${extra > 0 ? 'service charge' : 'discount'}.`
}

export function itemPeople(ids: string[], members: Member[]): string {
  const here = present(members)
  if (ids.length > 2 && ids.length === here.length && here.every((m) => ids.includes(m.id))) {
    return 'Everyone'
  }
  return peopleNames(ids, members)
}

/** The category of the expense added last, because the next one is often the same. */
export function lastCategory(group: Group): CategoryId {
  const last = group.expenses.reduce<GroupExpense | null>(
    (latest, e) => (latest && latest.createdAt > e.createdAt ? latest : e),
    null,
  )
  return last?.category ?? 'food'
}
