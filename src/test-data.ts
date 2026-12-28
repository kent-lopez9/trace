import { OWNER_ID, type Group, type GroupExpense, type Member, type Payment } from './domain/groups'
import type { AppData, CategoryId, Expense } from './domain/types'

let next = 0

/** An expense for tests. The amount is in pesos. */
export function expense(
  date: string,
  pesos: number,
  category: CategoryId = 'food',
  note = '',
): Expense {
  next += 1
  return { id: `e${next}`, amount: Math.round(pesos * 100), category, date, note, createdAt: next }
}

export function appData(changes: Partial<AppData> = {}): AppData {
  return {
    version: 1,
    name: '',
    theme: 'system',
    onboarded: true,
    budgets: {},
    expenses: [],
    ...changes,
  }
}

export function member(id: string, changes: Partial<Member> = {}): Member {
  return { id, name: id === OWNER_ID ? '' : id, unit: null, left: false, ...changes }
}

/** A shared expense for tests, paid by the owner and split equally. The amount is in pesos. */
export function groupExpense(
  pesos: number,
  memberIds: string[],
  changes: Partial<GroupExpense> = {},
): GroupExpense {
  next += 1
  const amount = Math.round(pesos * 100)
  return {
    id: `g${next}`,
    description: 'Dinner',
    amount,
    date: '2026-12-27',
    category: 'food',
    payers: [{ memberId: OWNER_ID, amount }],
    split: { kind: 'equal', memberIds },
    createdAt: next,
    ...changes,
  }
}

/** A payment for tests. The amount is in pesos. */
export function payment(from: string, to: string, pesos: number): Payment {
  next += 1
  return {
    id: `p${next}`,
    from,
    to,
    amount: Math.round(pesos * 100),
    date: '2026-12-28',
    createdAt: next,
  }
}

/** A group for tests: the owner, Ben and Carla, with one ₱300 dinner. */
export function group(changes: Partial<Group> = {}): Group {
  next += 1
  return {
    id: `group${next}`,
    name: 'Baguio trip',
    members: [member(OWNER_ID), member('ben', { name: 'Ben' }), member('carla', { name: 'Carla' })],
    expenses: [groupExpense(300, [OWNER_ID, 'ben', 'carla'])],
    payments: [],
    createdAt: next,
    ...changes,
  }
}
