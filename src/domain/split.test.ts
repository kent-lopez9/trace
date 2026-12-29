import { expect, test } from 'vitest'
import type { GroupExpense, Member, Split } from './groups'
import { MAX_CENTAVOS } from './money'
import {
  allocate,
  amountsTotal,
  checkExpense,
  leftToAssign,
  sharersOf,
  sharesOf,
  type ExpenseProblem,
} from './split'

const people = (...ids: string[]): Member[] =>
  ids.map((id) => ({ id, name: id, unit: null, left: false }))

const members = people('me', 'ana', 'ben')

function bill(amount: number, split: Split, more: Partial<GroupExpense> = {}): GroupExpense {
  return {
    id: 'bill',
    description: 'Dinner',
    amount,
    date: '2026-12-27',
    category: 'food',
    payers: [{ memberId: 'me', amount }],
    split,
    createdAt: 1,
    ...more,
  }
}

const everyone: Split = { kind: 'equal', memberIds: ['me', 'ana', 'ben'] }

test('₱100 three ways gives the leftover centavo to the first person', () => {
  expect(allocate(10000, [1, 1, 1])).toEqual([3334, 3333, 3333])
})

test('leftover centavos go one each in list order, skipping people with no weight', () => {
  expect(allocate(5, [0, 1, 1, 0, 1])).toEqual([0, 2, 2, 0, 1])
  expect(allocate(1, [0, 1, 1])).toEqual([0, 1, 0])
})

test('the largest bill splits exactly by large weights', () => {
  // The weights add up to twice the bill, so each share is half its weight.
  expect(allocate(MAX_CENTAVOS, [MAX_CENTAVOS, MAX_CENTAVOS - 1, 1])).toEqual([
    500_000_000, 499_999_999, 0,
  ])
})

test('a share just under a whole centavo is not rounded up', () => {
  // The last share is 499,999,997.9999999955, which ordinary numbers round up to ...998.
  expect(allocate(MAX_CENTAVOS, [3, 999_999_996, 999_999_993])).toEqual([
    2, 500_000_000, 499_999_997,
  ])
})

test('large weights keep every share within a centavo of its exact value', () => {
  const weights = [999_999_937, 123_456_789, 7, 987_654_321, 1]
  const sum = weights.reduce((a, b) => a + BigInt(b), 0n)
  for (let total = MAX_CENTAVOS; total > MAX_CENTAVOS - 500; total--) {
    const shares = allocate(total, weights)
    expect(shares.reduce((a, b) => a + b, 0)).toBe(total)
    shares.forEach((share, i) => {
      const exact = BigInt(total) * BigInt(weights[i]!)
      expect(BigInt(share) * sum > exact - sum).toBe(true)
      expect(BigInt(share) * sum <= exact + sum).toBe(true)
    })
  }
})

test('nothing to split is fine, but an amount with nobody to carry it is refused', () => {
  expect(allocate(0, [0, 0])).toEqual([0, 0])
  expect(allocate(0, [])).toEqual([])
  expect(() => allocate(100, [0, 0])).toThrow(RangeError)
  expect(() => allocate(100, [])).toThrow(RangeError)
})

test('leftovers follow the group list, whatever order the split uses', () => {
  const shares = sharesOf(bill(10000, { kind: 'equal', memberIds: ['ben', 'ana', 'me'] }), members)
  expect([...shares]).toEqual([['me', 3334], ['ana', 3333], ['ben', 3333]])
})

test('only people in the split get a share', () => {
  const shares = sharesOf(bill(5001, { kind: 'equal', memberIds: ['ben', 'ana'] }), members)
  expect([...shares]).toEqual([['ana', 2501], ['ben', 2500]])
})

test('exact amounts are kept as typed', () => {
  const parts = [{ memberId: 'ben', amount: 9999 }, { memberId: 'me', amount: 1 }]
  expect([...sharesOf(bill(10000, { kind: 'exact', parts }), members)]).toEqual([
    ['me', 1],
    ['ben', 9999],
  ])
})

test('shares split in proportion', () => {
  const weights = [{ memberId: 'ben', shares: 1 }, { memberId: 'ana', shares: 2 }]
  expect([...sharesOf(bill(10000, { kind: 'shares', weights }), members)]).toEqual([
    ['ana', 6667],
    ['ben', 3333],
  ])
})

const receipt: Split = {
  kind: 'items',
  items: [
    { id: 'i1', name: 'Rice', amount: 10000, memberIds: ['ben', 'me', 'ana'] },
    { id: 'i2', name: 'Fish', amount: 20000, memberIds: ['ana'] },
  ],
}

test('items are shared by the people on each one', () => {
  expect([...sharesOf(bill(30000, receipt), members)]).toEqual([
    ['me', 3334],
    ['ana', 23333],
    ['ben', 3333],
  ])
})

test('a service charge or a discount is spread by what each person ordered', () => {
  // 33000 x 3334, 23333 and 3333 / 30000 = 3667.4, 25666.3 and 3666.3
  expect([...sharesOf(bill(33000, receipt), members).values()]).toEqual([3668, 25666, 3666])
  // 27000 x the same / 30000 = 3000.6, 20999.7 and 2999.7
  expect([...sharesOf(bill(27000, receipt), members).values()]).toEqual([3001, 21000, 2999])
})

test('a complete expense has no problem, for every kind of split', () => {
  const splits: Split[] = [
    everyone,
    { kind: 'exact', parts: [{ memberId: 'ana', amount: 10000 }] },
    { kind: 'shares', weights: [{ memberId: 'ana', shares: 99 }, { memberId: 'ben', shares: 1 }] },
    receipt,
  ]
  for (const split of splits) expect(checkExpense(bill(10000, split), members)).toBeNull()
})

test('someone who has left can stay on an expense', () => {
  const left = members.map((m) => ({ ...m, left: m.id === 'ben' }))
  expect(checkExpense(bill(10000, everyone), left)).toBeNull()
})

const paidBy = (...payers: [string, number][]) =>
  bill(10000, everyone, { payers: payers.map(([memberId, amount]) => ({ memberId, amount })) })
const exactly = (...parts: [string, number][]) =>
  bill(10000, { kind: 'exact', parts: parts.map(([memberId, amount]) => ({ memberId, amount })) })
const weighted = (...weights: [string, number][]) =>
  bill(10000, { kind: 'shares', weights: weights.map(([memberId, shares]) => ({ memberId, shares })) })
const ordered = (amount: number, ...memberIds: string[]) =>
  bill(10000, { kind: 'items', items: [{ id: 'i1', name: 'Rice', amount, memberIds }] })

const problems: [string, GroupExpense, ExpenseProblem][] = [
  ['no amount', bill(0, everyone), { code: 'bad-amount' }],
  ['part of a centavo', bill(100.5, everyone), { code: 'bad-amount' }],
  ['an amount that is too large', bill(MAX_CENTAVOS + 1, everyone), { code: 'bad-amount' }],
  ['no payers', paidBy(), { code: 'no-payers' }],
  ['payers missing some', paidBy(['me', 4000], ['ana', 5999]), { code: 'payers-missing', by: 1 }],
  ['payers over', paidBy(['me', 4000], ['ana', 6500]), { code: 'payers-over', by: 500 }],
  ['a payer with nothing', paidBy(['me', 10000], ['ana', 0]), { code: 'bad-payer', memberId: 'ana' }],
  ['a payer below zero', paidBy(['me', 10001], ['ana', -1]), { code: 'bad-payer', memberId: 'ana' }],
  ['an unknown payer', paidBy(['zed', 10000]), { code: 'unknown-member', memberId: 'zed' }],
  ['a repeated payer', paidBy(['me', 1], ['me', 9999]), { code: 'repeated-member', memberId: 'me' }],
  ['nobody sharing equally', bill(10000, { kind: 'equal', memberIds: [] }), { code: 'nobody-sharing' }],
  ['nobody sharing exactly', exactly(), { code: 'nobody-sharing' }],
  ['nobody sharing by shares', weighted(), { code: 'nobody-sharing' }],
  ['an unknown sharer', bill(10000, { kind: 'equal', memberIds: ['zed'] }), { code: 'unknown-member', memberId: 'zed' }],
  ['a repeated sharer', bill(10000, { kind: 'equal', memberIds: ['me', 'me'] }), { code: 'repeated-member', memberId: 'me' }],
  ['parts missing some', exactly(['me', 5000], ['ana', 4000]), { code: 'parts-missing', by: 1000 }],
  ['parts over', exactly(['me', 5000], ['ana', 5001]), { code: 'parts-over', by: 1 }],
  ['a part of nothing', exactly(['me', 10000], ['ana', 0]), { code: 'bad-part', memberId: 'ana' }],
  ['no shares', weighted(['me', 1], ['ana', 0]), { code: 'bad-shares', memberId: 'ana' }],
  ['too many shares', weighted(['me', 100]), { code: 'bad-shares', memberId: 'me' }],
  ['half a share', weighted(['me', 1.5]), { code: 'bad-shares', memberId: 'me' }],
  ['no items', bill(10000, { kind: 'items', items: [] }), { code: 'no-items' }],
  ['an item with no price', ordered(0, 'me'), { code: 'bad-item', itemId: 'i1' }],
  ['an item for nobody', ordered(10000), { code: 'nobody-on-item', itemId: 'i1' }],
  ['an item for a stranger', ordered(10000, 'zed'), { code: 'unknown-member', memberId: 'zed' }],
  ['an item listing someone twice', ordered(10000, 'me', 'me'), { code: 'repeated-member', memberId: 'me' }],
]

test.each(problems)('explains %s', (_, expense, problem) => {
  expect(checkExpense(expense, members)).toEqual(problem)
})

test('what is left to assign is above zero when missing and below zero when over', () => {
  const parts = [{ amount: 3334 }, { amount: 3333 }]
  expect(amountsTotal(parts)).toBe(6667)
  expect(amountsTotal([])).toBe(0)
  expect(leftToAssign(10000, parts)).toBe(3333)
  expect(leftToAssign(6667, parts)).toBe(0)
  expect(leftToAssign(6000, parts)).toBe(-667)
})

test('the people in a split are listed once each, whatever its kind', () => {
  expect(sharersOf(everyone)).toEqual(['me', 'ana', 'ben'])
  expect(sharersOf({ kind: 'exact', parts: [{ memberId: 'ana', amount: 1 }] })).toEqual(['ana'])
  expect(sharersOf({ kind: 'shares', weights: [{ memberId: 'ben', shares: 2 }] })).toEqual(['ben'])
  expect(sharersOf(receipt)).toEqual(['ben', 'me', 'ana'])
})
