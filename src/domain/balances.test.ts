import { expect, test } from 'vitest'
import { explain, memberBalances, unitBalances, unitsOf } from './balances'
import type { Group, GroupExpense, Member, Part, Payment, Split } from './groups'
import { allocate, checkExpense, sharesOf } from './split'

const member = (id: string, unit: string | null = null): Member => ({
  id,
  name: id === 'me' ? '' : id,
  unit,
  left: false,
})

function bill(id: string, amount: number, payer: string, memberIds: string[]): GroupExpense {
  return {
    id,
    description: id,
    amount,
    date: '2026-12-27',
    category: 'food',
    payers: [{ memberId: payer, amount }],
    split: { kind: 'equal', memberIds },
    createdAt: 1,
  }
}

const payment = (id: string, from: string, to: string, amount: number): Payment => ({
  id,
  from,
  to,
  amount,
  date: '2026-12-28',
  createdAt: 2,
})

const all = ['me', 'ben', 'carla', 'dana', 'eli']
const trip: Group = {
  id: 'trip',
  name: 'Baguio trip',
  members: [
    member('me'),
    member('ben'),
    member('carla'),
    member('dana', 'pair'),
    member('eli', 'pair'),
  ],
  expenses: [
    bill('dinner', 100000, 'me', all),
    bill('bus', 250000, 'ben', all),
    bill('berries', 10000, 'carla', ['me', 'ben', 'carla']),
  ],
  payments: [],
  createdAt: 1,
}

test('people with the same unit settle together, named after the first of them', () => {
  expect(unitsOf(trip)).toEqual([
    { id: 'me', memberIds: ['me'] },
    { id: 'ben', memberIds: ['ben'] },
    { id: 'carla', memberIds: ['carla'] },
    { id: 'dana', memberIds: ['dana', 'eli'] },
  ])
})

test('a couple keeps its first place in the list when others sit between them', () => {
  const members = [member('me', 'x'), member('ben'), member('carla', 'x')]
  expect(unitsOf({ ...trip, members })).toEqual([
    { id: 'me', memberIds: ['me', 'carla'] },
    { id: 'ben', memberIds: ['ben'] },
  ])
})

test('balances are what was paid less the share', () => {
  expect([...memberBalances(trip)]).toEqual([
    ['me', 26666],
    ['ben', 176667],
    ['carla', -63333],
    ['dana', -70000],
    ['eli', -70000],
  ])
  expect(unitBalances(trip).map((b) => [b.unit.id, b.amount])).toEqual([
    ['me', 26666],
    ['ben', 176667],
    ['carla', -63333],
    ['dana', -140000],
  ])
})

test('a payment moves both balances toward zero', () => {
  const paid = { ...trip, payments: [payment('p1', 'carla', 'me', 26666)] }
  const balances = memberBalances(paid)
  expect(balances.get('me')).toBe(0)
  expect(balances.get('carla')).toBe(-36667)
})

test('someone who left still counts, so the group adds up to zero', () => {
  const members = trip.members.map((m) => ({ ...m, left: m.id === 'ben' }))
  expect(memberBalances({ ...trip, members }).get('ben')).toBe(176667)
})

test('a new group has everyone at zero', () => {
  const empty = { ...trip, expenses: [], payments: [] }
  expect([...memberBalances(empty).values()]).toEqual([0, 0, 0, 0, 0])
})

test('a balance is explained by the expenses and payments behind it', () => {
  const p1 = payment('p1', 'carla', 'me', 20000)
  const p2 = payment('p2', 'ben', 'carla', 500)
  const [dinner, bus, berries] = trip.expenses
  expect(explain({ ...trip, payments: [p1, p2] }, 'carla')).toEqual({
    shares: {
      total: 73333,
      lines: [
        { expense: dinner, amount: 20000 },
        { expense: bus, amount: 50000 },
        { expense: berries, amount: 3333 },
      ],
    },
    paid: { total: 10000, lines: [{ expense: berries, amount: 10000 }] },
    sent: { total: 20000, lines: [{ payment: p1, amount: 20000 }] },
    received: { total: 500, lines: [{ payment: p2, amount: 500 }] },
    balance: -43833,
  })
})

test('a couple is explained as one, leaving out expenses they had no part in', () => {
  const couple = explain(trip, 'dana')
  expect(couple.shares.lines.map((l) => [l.expense.id, l.amount])).toEqual([
    ['dinner', 40000],
    ['bus', 100000],
  ])
  expect(couple.paid).toEqual({ total: 0, lines: [] })
  expect(couple.balance).toBe(-140000)
})

test('an unknown unit has nothing behind it', () => {
  const nothing = { total: 0, lines: [] }
  expect(explain(trip, 'zed')).toEqual({
    shares: nothing,
    paid: nothing,
    sent: nothing,
    received: nothing,
    balance: 0,
  })
})

/** Repeatable random numbers (mulberry32), so a failure can be run again. */
function randomFrom(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const sum = (list: Iterable<number>) => [...list].reduce((a, b) => a + b, 0)

test('4,000 random expenses share out exactly and every group adds up to zero', () => {
  const random = randomFrom(20261229)
  const int = (min: number, max: number) => min + Math.floor(random() * (max - min + 1))
  const shuffle = <T>(list: T[]) =>
    list
      .map((value) => ({ value, key: random() }))
      .sort((a, b) => a.key - b.key)
      .map(({ value }) => value)
  const some = (ids: string[]) => shuffle(ids).slice(0, int(1, ids.length))
  /** Splits an amount into random parts above zero, dropping people who would get nothing. */
  const parts = (amount: number, ids: string[]): Part[] =>
    allocate(amount, ids.map(() => int(1, 1000)))
      .map((part, i) => ({ memberId: ids[i]!, amount: part }))
      .filter((p) => p.amount > 0)

  const kinds = { equal: 0, exact: 0, shares: 0, items: 0 }
  for (let g = 0; g < 400; g++) {
    const ids = ['me', ...Array.from({ length: int(1, 11) }, (_, i) => `p${i}`)]
    const members = ids.map((id) => member(id, random() < 0.4 ? `u${int(1, 3)}` : null))
    const expenses = Array.from({ length: 10 }, (_, n): GroupExpense => {
      const amount = random() < 0.2 ? int(1, 20) : int(1, random() < 0.2 ? 999_999_999 : 500_000)
      const kind = (['equal', 'exact', 'shares', 'items'] as const)[n % 4]!
      kinds[kind]++
      const split: Split =
        kind === 'equal'
          ? { kind, memberIds: some(ids) }
          : kind === 'exact'
            ? { kind, parts: parts(amount, some(ids)) }
            : kind === 'shares'
              ? { kind, weights: some(ids).map((memberId) => ({ memberId, shares: int(1, 99) })) }
              : {
                  kind,
                  items: Array.from({ length: int(1, 6) }, (_, i) => ({
                    id: `i${i}`,
                    name: '',
                    amount: int(1, 200_000),
                    memberIds: some(ids),
                  })),
                }
      return { ...bill(`e${n}`, amount, 'me', []), payers: parts(amount, some(ids)), split }
    })

    for (const expense of expenses) {
      expect(checkExpense(expense, members)).toBeNull()
      const shares = sharesOf(expense, members)
      expect(sum(shares.values())).toBe(expense.amount)
      expect([...shares.values()].every((s) => Number.isInteger(s) && s >= 0)).toBe(true)
      if (expense.split.kind === 'equal') {
        expect(shares.size).toBe(expense.split.memberIds.length)
        expect(Math.max(...shares.values()) - Math.min(...shares.values())).toBeLessThanOrEqual(1)
      }
    }

    const payments = Array.from({ length: int(0, 5) }, (_, n) => {
      const [from, to] = shuffle(ids)
      return payment(`p${n}`, from!, to!, int(1, 100_000))
    })
    const group: Group = { ...trip, members, expenses, payments }
    expect(sum(memberBalances(group).values())).toBe(0)
    const balances = unitBalances(group)
    expect(sum(balances.map((b) => b.amount))).toBe(0)
    for (const { unit, amount } of balances) {
      const why = explain(group, unit.id)
      expect(why.balance).toBe(amount)
      expect(why.paid.total - why.shares.total + why.sent.total - why.received.total).toBe(amount)
      for (const { total, lines } of [why.shares, why.paid, why.sent, why.received]) {
        expect(sum(lines.map((l) => l.amount))).toBe(total)
      }
    }
  }
  expect(kinds).toEqual({ equal: 1200, exact: 1200, shares: 800, items: 800 })
})
