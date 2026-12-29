import { expect, test } from 'vitest'
import { settle } from './settle'

type Balance = { id: string; amount: number }

/** Names people a, b, c... in list order. */
const people = (...amounts: number[]): Balance[] =>
  amounts.map((amount, i) => ({ id: i < 26 ? String.fromCharCode(97 + i) : `z${i}`, amount }))

const short = (balances: Balance[]) =>
  settle(balances).map((p) => `${p.from} pays ${p.to} ${p.amount}`)

/** Checks the promises every plan makes, whatever its length. Returns the plan. */
function checked(balances: Balance[]) {
  const before = JSON.stringify(balances)
  const plan = settle(balances)
  expect(JSON.stringify(balances)).toBe(before)
  expect(settle(balances)).toEqual(plan)

  // BigInt, so a rounding mistake can't hide here.
  const left = new Map(balances.map((b) => [b.id, BigInt(b.amount)]))
  const start = new Map(balances.map((b) => [b.id, b.amount]))
  const pairs = new Set<string>()
  for (const { from, to, amount } of plan) {
    expect(Number.isSafeInteger(amount) && amount > 0).toBe(true)
    expect(start.get(from)).toBeLessThan(0)
    expect(start.get(to)).toBeGreaterThan(0)
    pairs.add(`${from} ${to}`)
    left.set(from, left.get(from)! + BigInt(amount))
    left.set(to, left.get(to)! - BigInt(amount))
  }
  expect(pairs.size).toBe(plan.length)
  expect([...left.values()].every((n) => n === 0n)).toBe(true)
  return plan
}

test('the Baguio trip settles in three payments', () => {
  const trip = [
    { id: 'me', amount: 26666 },
    { id: 'ben', amount: 176667 },
    { id: 'carla', amount: -63333 },
    { id: 'dana', amount: -140000 },
  ]
  expect(checked(trip)).toEqual([
    { from: 'dana', to: 'ben', amount: 140000 },
    { from: 'carla', to: 'ben', amount: 36667 },
    { from: 'carla', to: 'me', amount: 26666 },
  ])
})

test('nothing to pay when nobody owes', () => {
  expect(settle([])).toEqual([])
  expect(settle(people(0))).toEqual([])
  expect(settle(people(0, -0, 0))).toEqual([])
})

test('one person owing another is one payment', () => {
  expect(short(people(-45000, 0, 45000))).toEqual(['a pays c 45000'])
})

test('sets that settle among themselves save payments that largest-first would miss', () => {
  // Largest first has e pay a, and then needs three more payments.
  const balances = people(6, -4, -2, 5, -5)
  expect(checked(balances)).toHaveLength(3)
  expect(short(balances)).toEqual(['b pays a 4', 'c pays a 2', 'e pays d 5'])
})

test('equally short plans are chosen by list order', () => {
  expect(short(people(100, 100, -100, -100))).toEqual(['c pays a 100', 'd pays b 100'])
  expect(short(people(-100, 100, -100, 100))).toEqual(['a pays b 100', 'c pays d 100'])
  expect(short(people(200, -100, -100))).toEqual(['b pays a 100', 'c pays a 100'])
  // The first person's set comes first, even when a set further down is found sooner.
  expect(short(people(8, -5, 4, 5, -12, 6, 2, -2, -6))).toEqual([
    'e pays a 8',
    'e pays c 4',
    'b pays d 5',
    'i pays f 6',
    'h pays g 2',
  ])
})

test('zero balances do not count toward the ten that get an exact answer', () => {
  // Largest first, used above ten, would need four payments.
  expect(checked(people(6, -4, -2, 5, -5, 0, 0, 0, 0, 0, 0))).toHaveLength(3)
})

test('balances that do not add up to zero are refused', () => {
  expect(() => settle(people(100, -99))).toThrow(/add up to zero/)
  expect(() => settle(people(100))).toThrow(/add up to zero/)
  // Adding these as plain numbers rounds the last centavo away.
  const max = Number.MAX_SAFE_INTEGER
  expect(() => settle(people(max, max, 1, -max, -max))).toThrow(/add up to zero/)
})

test('balances that are not whole centavos are refused', () => {
  for (const bad of [0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    expect(() => settle(people(bad, -bad))).toThrow(/whole centavos/)
  }
})

test('very large balances stay exact', () => {
  const max = Number.MAX_SAFE_INTEGER
  expect(checked(people(max, max, max - 1, -max, -max, 1 - max))).toHaveLength(3)
  expect(checked(people(max, max, 1, -max, -max, -1))).toHaveLength(3)
  const crowd = Array.from({ length: 6 }, () => [max, -max]).flat()
  expect(checked(people(...crowd))).toHaveLength(6)
})

/** Repeatable random numbers (mulberry32), so a failure can be run again. */
function randomFrom(seed: number) {
  const random = () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const int = (min: number, max: number) => min + Math.floor(random() * (max - min + 1))
  const amount = (max: number) => int(1, max) * (random() < 0.5 ? -1 : 1)
  /** Balances above or below zero, never zero, that add up to zero. */
  const zeroSum = (n: number, max: number): number[] => {
    for (;;) {
      const list = Array.from({ length: n - 1 }, () => amount(max))
      const last = -list.reduce((a, b) => a + b, 0)
      if (last !== 0) return [...list, last]
    }
  }
  const shuffle = <T>(list: T[]) =>
    list
      .map((value) => ({ value, key: random() }))
      .sort((a, b) => a.key - b.key)
      .map(({ value }) => value)
  /** Several sets that each add up to zero, mixed together, `n` balances in all. */
  const mixed = (n: number, max: number) => {
    const list: number[] = []
    while (list.length < n) {
      const left = n - list.length
      const size = left <= 3 ? left : int(2, Math.min(5, left - 2))
      list.push(...zeroSum(size, max))
    }
    return shuffle(list)
  }
  return { int, zeroSum, mixed }
}

/**
 * The true minimum, by trying payments instead of looking for sets: the first person not yet
 * settled hands their whole balance to each other person in turn, and the shortest way wins.
 */
function fewestByTrying(amounts: number[]): number {
  const left = [...amounts]
  let fewest = Infinity
  const next = (from: number, used: number) => {
    while (left[from] === 0) from++
    if (from >= left.length) {
      fewest = Math.min(fewest, used)
      return
    }
    if (used + 1 >= fewest) return
    for (let to = from + 1; to < left.length; to++) {
      if (left[to] === 0) continue
      left[to]! += left[from]!
      next(from + 1, used + 1)
      left[to]! -= left[from]!
    }
  }
  next(0, 0)
  return fewest
}

test('the brute-force check itself gives known answers', () => {
  expect(fewestByTrying([])).toBe(0)
  expect(fewestByTrying([5, -5])).toBe(1)
  expect(fewestByTrying([26666, 176667, -63333, -140000])).toBe(3)
  expect(fewestByTrying([5, 5, 4, -6, -4, -4])).toBe(4)
  expect(fewestByTrying([1, 2, 3, -3, -2, -1])).toBe(3)
})

test('3,000 random groups of up to 7 settle in the true minimum', () => {
  const { int, zeroSum, mixed } = randomFrom(20261230)
  let shorter = 0
  for (let g = 0; g < 3000; g++) {
    const n = int(2, 7)
    // Small amounts meet by chance, mixed sets meet on purpose, large ones rarely meet.
    const amounts =
      g % 3 === 0 ? zeroSum(n, 6) : g % 3 === 1 ? mixed(n, 500_000) : zeroSum(n, 1e12)
    const plan = checked(people(...amounts))
    expect(plan.length, amounts.join(' ')).toBe(fewestByTrying(amounts))
    if (plan.length < n - 1) shorter++
  }
  // Otherwise n - 1 would always be right, and this would prove little.
  expect(shorter).toBeGreaterThan(1000)
})

test('random groups of 8 to 10 settle in the true minimum', () => {
  const { int, zeroSum, mixed } = randomFrom(810)
  let shorter = 0
  for (let g = 0; g < 60; g++) {
    const n = int(8, 10)
    const amounts = g % 2 ? mixed(n, 500_000) : zeroSum(n, 9)
    const plan = checked(people(...amounts))
    expect(plan.length, amounts.join(' ')).toBe(fewestByTrying(amounts))
    if (plan.length < n - 1) shorter++
  }
  expect(shorter).toBeGreaterThan(30)
})

test('10 units settle in under 100 ms', () => {
  const { zeroSum, mixed } = randomFrom(10)
  const cases = [
    people(5, 5, 5, 5, 5, -5, -5, -5, -5, -5),
    ...Array.from({ length: 200 }, (_, i) =>
      people(...(i % 2 ? mixed(10, 500_000) : zeroSum(10, 1e12))),
    ),
  ]
  const times = cases.map((balances) => {
    const start = performance.now()
    settle(balances)
    return performance.now() - start
  })
  expect(Math.max(...times)).toBeLessThan(100)
})

test('11 to 30 units never use more than n - 1 payments', () => {
  const { int, zeroSum, mixed } = randomFrom(1130)
  for (let n = 11; n <= 30; n++) {
    for (let g = 0; g < 60; g++) {
      const max = [5, 500_000, 1e12][g % 3]!
      const amounts = g % 2 ? mixed(n, max) : zeroSum(n, max)
      // People who are settled already don't raise the limit.
      const balances = people(...amounts, ...Array.from({ length: int(0, 3) }, () => 0))
      expect(checked(balances).length).toBeLessThanOrEqual(n - 1)
    }
  }
})
