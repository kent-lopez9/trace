import type { Group, GroupExpense, Payment } from './groups'
import { sharesOf } from './split'

/** People who settle together. The id is the first member's. */
export interface Unit {
  id: string
  memberIds: string[]
}

export interface ExpenseLine {
  expense: GroupExpense
  amount: number
}

export interface PaymentLine {
  payment: Payment
  amount: number
}

export interface Lines<T> {
  total: number
  lines: T[]
}

/** Everything behind a balance: paid - shares + sent - received. */
export interface Explanation {
  shares: Lines<ExpenseLine>
  paid: Lines<ExpenseLine>
  sent: Lines<PaymentLine>
  received: Lines<PaymentLine>
  balance: number
}

const sum = (list: number[]) => list.reduce((total, n) => total + n, 0)

export function unitsOf(group: Group): Unit[] {
  const units: Unit[] = []
  const shared = new Map<string, Unit>()
  for (const { id, unit: key } of group.members) {
    const existing = key === null ? undefined : shared.get(key)
    if (existing) {
      existing.memberIds.push(id)
      continue
    }
    const unit = { id, memberIds: [id] }
    units.push(unit)
    if (key !== null) shared.set(key, unit)
  }
  return units
}

/** Above zero is owed money, below zero owes. Everyone is listed, including people who left. */
export function memberBalances(group: Group): Map<string, number> {
  const balances = new Map(group.members.map((m) => [m.id, 0]))
  const add = (id: string, amount: number) => balances.set(id, (balances.get(id) ?? 0) + amount)
  for (const expense of group.expenses) {
    for (const payer of expense.payers) add(payer.memberId, payer.amount)
    for (const [id, share] of sharesOf(expense, group.members)) add(id, -share)
  }
  for (const payment of group.payments) {
    add(payment.from, payment.amount)
    add(payment.to, -payment.amount)
  }
  return balances
}

export function unitBalances(group: Group): { unit: Unit; amount: number }[] {
  const balances = memberBalances(group)
  return unitsOf(group).map((unit) => ({
    unit,
    amount: sum(unit.memberIds.map((id) => balances.get(id)!)),
  }))
}

function linesOf<T extends { amount: number }>(lines: T[]): Lines<T> {
  return { total: sum(lines.map((l) => l.amount)), lines }
}

export function explain(group: Group, unitId: string): Explanation {
  const ids = unitsOf(group).find((u) => u.id === unitId)?.memberIds ?? []

  const shares = linesOf(
    group.expenses.flatMap((expense) => {
      const all = sharesOf(expense, group.members)
      const mine = ids.filter((id) => all.has(id))
      return mine.length > 0 ? [{ expense, amount: sum(mine.map((id) => all.get(id)!)) }] : []
    }),
  )
  const paid = linesOf(
    group.expenses.flatMap((expense) => {
      const mine = expense.payers.filter((p) => ids.includes(p.memberId))
      return mine.length > 0 ? [{ expense, amount: sum(mine.map((p) => p.amount)) }] : []
    }),
  )
  const paymentLines = (side: 'from' | 'to') =>
    linesOf(
      group.payments
        .filter((payment) => ids.includes(payment[side]))
        .map((payment) => ({ payment, amount: payment.amount })),
    )
  const sent = paymentLines('from')
  const received = paymentLines('to')

  return {
    shares,
    paid,
    sent,
    received,
    balance: paid.total - shares.total + sent.total - received.total,
  }
}
