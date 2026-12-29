import type { GroupExpense, Member, Part, Split } from './groups'
import { MAX_CENTAVOS } from './money'

/** Why an expense can't be saved. `by` is in centavos. The wording belongs to the screens. */
export type ExpenseProblem =
  | { code: 'bad-amount' }
  | { code: 'no-payers' }
  | { code: 'bad-payer'; memberId: string }
  | { code: 'payers-missing'; by: number }
  | { code: 'payers-over'; by: number }
  | { code: 'nobody-sharing' }
  | { code: 'bad-part'; memberId: string }
  | { code: 'parts-missing'; by: number }
  | { code: 'parts-over'; by: number }
  | { code: 'bad-shares'; memberId: string }
  | { code: 'no-items' }
  | { code: 'bad-item'; itemId: string }
  | { code: 'nobody-on-item'; itemId: string }
  | { code: 'unknown-member'; memberId: string }
  | { code: 'repeated-member'; memberId: string }

export const MAX_SHARES = 99

const sum = (list: number[]) => list.reduce((total, n) => total + n, 0)

/** The total of a list of payers, exact amounts or items. */
export function amountsTotal(parts: { amount: number }[]): number {
  return sum(parts.map((p) => p.amount))
}

/** What a list still lacks to reach a total. Below zero when it is over. */
export function leftToAssign(total: number, parts: { amount: number }[]): number {
  return total - amountsTotal(parts)
}

/** The ids of everyone a split names, once each. */
export function sharersOf(split: Split): string[] {
  switch (split.kind) {
    case 'equal':
      return split.memberIds
    case 'exact':
      return split.parts.map((p) => p.memberId)
    case 'shares':
      return split.weights.map((w) => w.memberId)
    case 'items':
      return [...new Set(split.items.flatMap((item) => item.memberIds))]
  }
}

/** Splits a total by weight. Leftover centavos go one each, in list order, to those with a weight. */
export function allocate(total: number, weights: number[]): number[] {
  const all = weights.reduce((acc, w) => acc + BigInt(w), 0n)
  if (all === 0n) {
    if (total === 0) return weights.map(() => 0)
    throw new RangeError('An amount needs at least one weight above zero')
  }
  // BigInt because a large bill times a large weight is past what a number holds exactly.
  const shares = weights.map((w) => Number((BigInt(total) * BigInt(w)) / all))
  let left = total - sum(shares)
  return shares.map((share, i) => {
    if (left === 0 || weights[i] === 0) return share
    left--
    return share + 1
  })
}

/**
 * What each person in the split owes, in the group's member order.
 * Expects an expense that `checkExpense` accepts.
 */
export function sharesOf(expense: GroupExpense, members: Member[]): Map<string, number> {
  const { amount, split } = expense
  const order = members.map((m) => m.id)

  /** Splits a total among the people given a weight. */
  const byWeight = (total: number, weights: Map<string, number>): Map<string, number> => {
    const ids = order.filter((id) => weights.has(id))
    const shares = allocate(total, ids.map((id) => weights.get(id)!))
    return new Map(ids.map((id, i) => [id, shares[i]!]))
  }
  const equally = (total: number, ids: string[]) =>
    byWeight(total, new Map(ids.map((id) => [id, 1])))

  switch (split.kind) {
    case 'equal':
      return equally(amount, split.memberIds)
    case 'exact': {
      const parts = new Map(split.parts.map((p) => [p.memberId, p.amount]))
      return new Map(order.filter((id) => parts.has(id)).map((id) => [id, parts.get(id)!]))
    }
    case 'shares':
      return byWeight(amount, new Map(split.weights.map((w) => [w.memberId, w.shares])))
    case 'items': {
      const ordered = new Map<string, number>()
      for (const item of split.items) {
        for (const [id, share] of equally(item.amount, item.memberIds)) {
          ordered.set(id, (ordered.get(id) ?? 0) + share)
        }
      }
      // The receipt can differ from its items: this spreads a service charge or discount.
      return byWeight(amount, ordered)
    }
  }
}

const isAmount = (n: number) => Number.isInteger(n) && n > 0 && n <= MAX_CENTAVOS

/** The first problem that would make an expense's payers or shares wrong, or null. */
export function checkExpense(expense: GroupExpense, members: Member[]): ExpenseProblem | null {
  const { amount, payers, split } = expense
  const known = new Set(members.map((m) => m.id))

  const checkPeople = (ids: string[]): ExpenseProblem | null => {
    const stranger = ids.find((id) => !known.has(id))
    if (stranger !== undefined) return { code: 'unknown-member', memberId: stranger }
    const repeated = ids.find((id, i) => ids.indexOf(id) !== i)
    if (repeated !== undefined) return { code: 'repeated-member', memberId: repeated }
    return null
  }
  const totalOf = (parts: Part[]) => sum(parts.map((p) => p.amount))

  if (!isAmount(amount)) return { code: 'bad-amount' }

  if (payers.length === 0) return { code: 'no-payers' }
  const badPayer = payers.find((p) => !isAmount(p.amount))
  if (badPayer) return { code: 'bad-payer', memberId: badPayer.memberId }
  const payerProblem = checkPeople(payers.map((p) => p.memberId))
  if (payerProblem) return payerProblem
  const paid = totalOf(payers)
  if (paid < amount) return { code: 'payers-missing', by: amount - paid }
  if (paid > amount) return { code: 'payers-over', by: paid - amount }

  switch (split.kind) {
    case 'equal':
      if (split.memberIds.length === 0) return { code: 'nobody-sharing' }
      return checkPeople(split.memberIds)
    case 'exact': {
      if (split.parts.length === 0) return { code: 'nobody-sharing' }
      const bad = split.parts.find((p) => !isAmount(p.amount))
      if (bad) return { code: 'bad-part', memberId: bad.memberId }
      const problem = checkPeople(split.parts.map((p) => p.memberId))
      if (problem) return problem
      const shared = totalOf(split.parts)
      if (shared < amount) return { code: 'parts-missing', by: amount - shared }
      if (shared > amount) return { code: 'parts-over', by: shared - amount }
      return null
    }
    case 'shares': {
      if (split.weights.length === 0) return { code: 'nobody-sharing' }
      const bad = split.weights.find(
        (w) => !Number.isInteger(w.shares) || w.shares < 1 || w.shares > MAX_SHARES,
      )
      if (bad) return { code: 'bad-shares', memberId: bad.memberId }
      return checkPeople(split.weights.map((w) => w.memberId))
    }
    case 'items':
      if (split.items.length === 0) return { code: 'no-items' }
      for (const item of split.items) {
        if (!isAmount(item.amount)) return { code: 'bad-item', itemId: item.id }
        if (item.memberIds.length === 0) return { code: 'nobody-on-item', itemId: item.id }
        const problem = checkPeople(item.memberIds)
        if (problem) return problem
      }
      return null
  }
}
