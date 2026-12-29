import { unitBalances, type Unit } from './balances'
import type { Group, Payment } from './groups'
import { settle } from './settle'

/** A payment that would help settle the group. */
export interface Suggestion {
  from: Unit
  to: Unit
  amount: number
}

/** The payments that settle a group as it is now, or null when they can't be worked out. */
export function suggestPayments(group: Group): Suggestion[] | null {
  const balances = unitBalances(group)
  const units = new Map(balances.map((b) => [b.unit.id, b.unit]))
  try {
    return settle(balances.map((b) => ({ id: b.unit.id, amount: b.amount }))).map((t) => ({
      from: units.get(t.from)!,
      to: units.get(t.to)!,
      amount: t.amount,
    }))
  } catch {
    // Saved groups always add up. If one ever doesn't, its page should still open.
    return null
  }
}

/** The most one member can pay another: what is suggested between the people they settle with. */
export function leftToPay(group: Group, from: string, to: string): number {
  const suggested = suggestPayments(group)?.find(
    (s) => s.from.memberIds.includes(from) && s.to.memberIds.includes(to),
  )
  return suggested?.amount ?? 0
}

/** The group with this payment, or null when it is more than what is left to pay. */
export function addPayment(group: Group, payment: Payment): Group | null {
  // By id, so a double tap can't record it twice.
  if (group.payments.some((p) => p.id === payment.id)) return group
  if (payment.amount > leftToPay(group, payment.from, payment.to)) return null
  return { ...group, payments: [...group.payments, payment] }
}
