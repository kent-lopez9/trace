import { GROUPS_PROBLEMS, SAVE_FAILED } from '../copy'
import { readGroups } from '../data/groupStorage'
import { unitsOf, type Explanation, type Unit } from '../domain/balances'
import {
  OWNER_ID,
  type Group,
  type GroupExpense,
  type Member,
  type Part,
  type Payment,
  type Split,
} from '../domain/groups'
import { formatPesos } from '../domain/money'
import type { Contents, History } from '../domain/people'
import type { Suggestion } from '../domain/payments'
import { amountsTotal, leftToAssign, sharersOf, type ExpenseProblem } from '../domain/split'
import type { CategoryId } from '../domain/types'
import { count } from '../format'

/** What to say after a change to a group couldn't be saved. */
export function saveProblem(): string {
  const { state } = readGroups()
  return state === 'ok' ? SAVE_FAILED : `${GROUPS_PROBLEMS[state].title}, so this wasn't saved.`
}

export const cleanName = (text: string) => text.trim().replace(/\s+/g, ' ')

export const sameName = (a: string, b: string) => {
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

/** The same for someone in a group that exists. `self` is the person being renamed. */
export function memberNameProblem(text: string, members: Member[], self?: string): string | null {
  const others = members.filter((m) => m.id !== self && m.id !== OWNER_ID)
  const problem = nameProblem(text, others.map((m) => m.name))
  const gone = others.find((m) => m.left && sameName(m.name, text))
  if (!problem || !gone) return problem
  return `${gone.name} left the group. Bring them back, or add a last name or initial to tell them apart.`
}

export const groupNameProblem = (text: string) =>
  cleanName(text) === '' ? 'Give the group a name.' : null

const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`

const present = (members: Member[]) => members.filter((m) => !m.left)

export const peopleCount = (members: Member[]) => people(present(members).length)

/** For lists where someone who left can still appear. */
export const nameWithStatus = (m: Member) =>
  m.left ? `${memberName(m)} (left the group)` : memberName(m)

/** Points out people who left but still count in a split, or '' when there are none. */
export function stillInWords(ids: string[], members: Member[]): string {
  const gone = members.filter((m) => m.left && ids.includes(m.id))
  if (gone.length === 0) return ''
  const names = unitName({ id: '', memberIds: gone.map((m) => m.id) }, members)
  return `${names} left the group but still ${gone.length > 1 ? 'share' : 'shares'} some items.`
}

export const memberName = ({ id, name }: Member) => (id === OWNER_ID ? 'You' : name)

const namesOf = (ids: string[], members: Member[], nameOf = memberName) =>
  members.filter((m) => ids.includes(m.id)).map(nameOf)

/** "Ben", or "You & Ben" for people who settle together. */
export function unitName(unit: Unit, members: Member[], nameOf = memberName): string {
  const names = namesOf(unit.memberIds, members, nameOf)
  const last = names.pop() ?? ''
  return names.length > 0 ? `${names.join(', ')} & ${last}` : last
}

/** "you" in the middle of a sentence, such as "Carla pays you". */
export const unitInside = (unit: Unit, members: Member[]) =>
  unitName(unit, members, (m) => (m.id === OWNER_ID ? 'you' : m.name))

export const isOwn = (unit: Unit) => unit.memberIds.includes(OWNER_ID)
export const isTogether = (unit: Unit) => unit.memberIds.length > 1
const isPlural = (unit: Unit) => isTogether(unit) || isOwn(unit)

/** The words after a name, such as "Ben owes". */
export function balanceWords(unit: Unit, amount: number): string {
  if (amount === 0) return 'settled up'
  const plural = isPlural(unit)
  if (amount > 0) return plural ? 'are owed' : 'is owed'
  return plural ? 'owe' : 'owes'
}

/** A whole sentence, such as "Carla still owes ₱200." or "Dana & Eli are owed ₱50 together." */
export function balanceSentence(unit: Unit, amount: number, members: Member[], still = false): string {
  const name = unitName(unit, members)
  const together = isTogether(unit) ? ' together' : ''
  if (amount === 0) return `${name} ${isPlural(unit) ? 'are' : 'is'} settled up${together}.`
  const words = balanceWords(unit, amount)
  const how = still ? words.replace(/^(is |are )?/, '$1still ') : words
  return `${name} ${how} ${formatPesos(Math.abs(amount))}${together}.`
}

/** The line under the name of someone who left. A couple is named, because it isn't all theirs. */
export function leftDetail(unit: Unit, amount: number, members: Member[]): string {
  if (isTogether(unit)) return balanceSentence(unit, amount, members, true)
  if (amount === 0) return 'Settled up'
  return `${amount > 0 ? 'Is still owed' : 'Still owes'} ${formatPesos(Math.abs(amount))}`
}

/** Someone's partners, such as "Settles with Eli", or null for someone who settles alone. */
export function partnerWords(unit: Unit, memberId: string, members: Member[]): string | null {
  const others = unit.memberIds.filter((id) => id !== memberId)
  if (others.length === 0) return null
  return `${memberId === OWNER_ID ? 'You settle' : 'Settles'} with ${unitInside({ id: '', memberIds: others }, members)}`
}

/** Who would settle together, and what they would owe or be owed. */
export function togetherWords(unit: Unit, amount: number, members: Member[]): string {
  // The full list is above, and 15 long names would hide the buttons of a small phone.
  const who = unit.memberIds.length > 4 ? people(unit.memberIds.length) : unitName(unit, members)
  const pesos = amount === 0 ? '' : ` ${formatPesos(Math.abs(amount))}`
  return `${who} will settle together, and ${amount === 0 ? 'are ' : ''}${balanceWords(unit, amount)}${pesos}.`
}

/** "3 expenses and 1 payment", leaving out what there is none of. */
export function historyWords({ expenses, payments }: History): string {
  const parts = [
    ...(expenses > 0 ? [count(expenses, 'expense')] : []),
    ...(payments > 0 ? [count(payments, 'payment')] : []),
  ]
  return parts.join(' and ') || 'no expenses or payments'
}

/** What deleting a group takes away, and what nobody will be reminded of any more. */
export function deleteWords(contents: Contents): string[] {
  const { expenses, payments, unpaid } = contents
  if (expenses + payments === 0) return ['This group has no expenses or payments.']
  return [
    `This deletes ${historyWords(contents)} from your phone.`,
    unpaid > 0
      ? `${formatPesos(unpaid)} is still unpaid. Trace will no longer show who owes whom.`
      : 'Everyone is settled up.',
  ]
}

/** The heading of a unit's balance, such as "Carla owes" above the amount. */
export function balanceTitle(unit: Unit, amount: number, members: Member[]): string {
  if (amount === 0 && isOwn(unit) && !isTogether(unit)) return "You're settled up"
  const name = unitName(unit, members)
  if (amount !== 0) return `${name} ${balanceWords(unit, amount)}`
  return `${name} ${isPlural(unit) ? 'are' : 'is'} settled up`
}

/** What a unit paid and what its share is, in one or two sentences. */
export function paidWords(unit: Unit, paid: number, share: number): string {
  const [whoPaid, whose] = isOwn(unit) ? ['You paid', 'Your share'] : ['Paid', 'Share']
  return isTogether(unit)
    ? `${whoPaid} ${formatPesos(paid)} together. ${whose}s come to ${formatPesos(share)}.`
    : `${whoPaid} ${formatPesos(paid)}. ${whose} is ${formatPesos(share)}.`
}

/** Whose shares a list holds, such as "Carla's share". */
export function shareTitle(unit: Unit, members: Member[]): string {
  if (isOwn(unit)) return isTogether(unit) ? 'Your shares together' : 'Your share'
  return `${unitName(unit, members)}'s ${isTogether(unit) ? 'shares' : 'share'}`
}

/** How a balance adds up. What makes it larger comes first, so it reads as one sum. */
export function sumWords(unit: Unit, { paid, shares, sent, received, balance }: Explanation): string {
  const add = (amount: number, what: string) => (amount > 0 ? [`plus ${formatPesos(amount)} ${what}`] : [])
  const less = (amount: number, what: string) => (amount > 0 ? [`less ${formatPesos(amount)} ${what}`] : [])
  const share = isTogether(unit) ? 'in shares' : 'share'
  const terms =
    balance < 0
      ? [
          `${formatPesos(shares.total)} ${share}`,
          ...add(received.total, 'received'),
          `less ${formatPesos(paid.total)} paid`,
          ...less(sent.total, 'sent'),
        ]
      : [
          `${formatPesos(paid.total)} paid`,
          ...add(sent.total, 'sent'),
          `less ${formatPesos(shares.total)} ${share}`,
          ...less(received.total, 'received'),
        ]
  return `${terms.join(', ')}, is ${formatPesos(Math.abs(balance))}.`
}

/** "3 payments settle everything", or that there is nothing left to pay. */
export function settleTitle(count: number): string {
  if (count === 0) return 'Everyone is settled up'
  return count === 1 ? '1 payment settles everything' : `${count} payments settle everything`
}

export type Pair = Pick<Suggestion, 'from' | 'to'>

/** "Carla pays Ben", "Dana & Eli pay you". */
export const payWords = ({ from, to }: Pair, members: Member[]) =>
  `${unitName(from, members)} ${isPlural(from) ? 'pay' : 'pays'} ${unitInside(to, members)}`

/** What is left of a suggested payment, which another tab can change at any time. */
export function leftWords({ from, to }: Pair, left: number, members: Member[]): string {
  const name = unitName(from, members)
  const other = unitInside(to, members)
  if (left > 0) return `${name} ${isPlural(from) ? 'have' : 'has'} ${formatPesos(left)} left to pay ${other}.`
  return `The group has changed, and ${unitInside(from, members)} no longer ${isPlural(from) ? 'need' : 'needs'} to pay ${other}.`
}

/** The two sides of a payment as people settle now. Two halves of a couple are named apart. */
export function sidesOf({ from, to }: Pick<Payment, 'from' | 'to'>, group: Group): Pair {
  const units = unitsOf(group)
  const unitOf = (id: string) => units.find((u) => u.memberIds.includes(id))!
  if (unitOf(from) !== unitOf(to)) return { from: unitOf(from), to: unitOf(to) }
  return { from: { id: from, memberIds: [from] }, to: { id: to, memberIds: [to] } }
}

/** "Carla paid Ben". */
export function paymentWords(payment: Payment, group: Group): string {
  const { from, to } = sidesOf(payment, group)
  return `${unitName(from, group.members)} paid ${unitInside(to, group.members)}`
}

/** Who a payment went to or came from. */
export const otherSide = (payment: Payment, side: 'from' | 'to', group: Group) =>
  unitInside(sidesOf(payment, group)[side], group.members)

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

/** How a bill was split, for lists that show one person's part, such as "5 people, equally". */
export function splitDetail({ split }: GroupExpense, members: Member[]): string {
  const count = sharersOf(split).length
  if (split.kind === 'equal') return count === 1 ? splitWords(split, members) : `${people(count)}, equally`
  return `${people(count)}, ${SPLITS[split.kind].toLowerCase()}`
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
  if (ids.length === 0) return 'Nobody'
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
