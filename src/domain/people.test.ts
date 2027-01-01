import { expect, test } from 'vitest'
import { group, groupExpense, member, payment } from '../test-data'
import { explain, memberBalances, unitBalances, unitsOf } from './balances'
import { OWNER_ID, type Group } from './groups'
import {
  bringBack,
  contentsOf,
  hasHistory,
  historyOf,
  removeMember,
  renameMember,
  restoreMember,
  settleAlone,
  settleTogether,
} from './people'
import { suggestPayments } from './payments'

const people = (...ids: string[]) => ids.map((id) => member(id))
const five = (changes: Partial<Group> = {}) =>
  group({ members: people(OWNER_ID, 'ben', 'carla', 'dana', 'eli'), expenses: [], ...changes })
const units = (g: Group) => unitsOf(g).map((u) => u.memberIds.join(' '))
const ids = (g: Group) => g.members.map((m) => m.id)

test('history counts expenses paid or shared, once each, and payments either way', () => {
  const g = five({
    expenses: [
      groupExpense(100, ['ben', 'carla']),
      groupExpense(50, ['carla'], { payers: [{ memberId: 'ben', amount: 5000 }] }),
      groupExpense(80, ['ben'], { payers: [{ memberId: 'ben', amount: 8000 }] }),
      groupExpense(30, [], {
        split: { kind: 'items', items: [{ id: 'i', name: '', amount: 3000, memberIds: ['dana'] }] },
      }),
    ],
    payments: [payment('ben', 'me', 10), payment('me', 'ben', 5), payment('carla', 'me', 5)],
  })
  expect(historyOf(g, 'ben')).toEqual({ expenses: 3, payments: 2 })
  expect(hasHistory(g, 'dana')).toBe(true)
  expect(hasHistory(g, 'eli')).toBe(false)
  expect(hasHistory(five({ payments: [payment('eli', 'me', 1)] }), 'eli')).toBe(true)
})

test('removing deletes someone without history, marks others as left, and never touches the owner', () => {
  const g = group({ members: people(OWNER_ID, 'ben', 'carla', 'dana') })
  expect(ids(removeMember(g, 'dana'))).toEqual(['me', 'ben', 'carla'])
  expect(removeMember(g, 'ben').members[1]).toEqual(member('ben', { left: true }))
  expect(memberBalances(removeMember(g, 'ben'))).toEqual(memberBalances(g))
  expect(removeMember({ ...g, expenses: [] }, OWNER_ID).members).toEqual(g.members)
  expect(bringBack(removeMember(g, 'ben'), 'ben')).toEqual(g)
})

test('joining takes along everyone they already settle with, and leaving keeps the others together', () => {
  const pairs = settleTogether(settleTogether(five(), ['ben', 'carla'], 'x'), ['dana', 'eli'], 'y')
  expect(units(pairs)).toEqual(['me', 'ben carla', 'dana eli'])
  const four = settleTogether(pairs, ['eli', 'carla'], 'z')
  expect(units(four)).toEqual(['me', 'ben carla dana eli'])
  const three = settleAlone(four, 'ben')
  expect(units(three)).toEqual(['me', 'ben', 'carla dana eli'])
  expect(units(settleTogether(five(), [OWNER_ID, 'eli'], 'x'))).toEqual(['me eli', 'ben', 'carla', 'dana'])
})

test('nobody is left with a unit of their own', () => {
  const pair = settleTogether(five(), ['ben', 'carla'], 'x')
  expect(settleAlone(pair, 'ben').members).toEqual(five().members)
  expect(removeMember(pair, 'ben').members.every((m) => m.unit === null)).toBe(true)
  expect(settleTogether(five(), ['ben'], 'x').members).toEqual(five().members)
})

test('undoing a removal puts back the place and the couple, and keeps later changes', () => {
  const before = settleTogether(five(), ['ben', 'carla'], 'x')
  const after = removeMember(before, 'ben')
  expect(restoreMember(after, before, 'ben')).toEqual(before)
  expect(restoreMember(before, before, 'ben')).toBe(before)

  const renamed = renameMember(removeMember(after, 'dana'), 'carla', 'Carla R')
  const back = restoreMember(renamed, before, 'ben')
  expect(ids(back)).toEqual(['me', 'ben', 'carla', 'eli'])
  expect(back.members[2]!.name).toBe('Carla R')

  // Carla settles with Eli by now, so Ben comes back on his own.
  const moved = restoreMember(settleTogether(after, ['carla', 'eli'], 'y'), before, 'ben')
  expect(units(moved)).toEqual(['me', 'ben', 'carla eli', 'dana'])
  expect(moved.members.find((m) => m.id === 'ben')!.unit).toBeNull()

  // One of a family of three has since chosen to settle alone.
  const family = settleTogether(five(), ['ben', 'carla', 'dana'], 'x')
  const split = settleAlone(removeMember(family, 'ben'), 'dana')
  expect(units(restoreMember(split, family, 'ben'))).toEqual(['me', 'ben', 'carla', 'dana', 'eli'])
})

test('after any mix of pairing, leaving and coming back, everything still adds up', () => {
  let seed = 7
  const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n
  const everyone = ids(five())
  for (let round = 0; round < 200; round++) {
    let g = five({
      expenses: Array.from({ length: 5 }, () => {
        const pesos = (1 + random(99999)) / 100
        const sharers = everyone.filter(() => random(2) === 0)
        const payers = [{ memberId: everyone[random(5)]!, amount: Math.round(pesos * 100) }]
        return groupExpense(pesos, sharers.length > 0 ? sharers : ['eli'], { payers })
      }),
      payments: [payment('ben', 'dana', 12.34), payment('eli', 'me', 5)],
    })
    const alone = memberBalances(g)
    for (let step = 0; step < 8; step++) {
      const who = everyone[random(5)]!
      const edits = [
        () => settleTogether(g, [who, everyone[random(5)]!], `k${step}`),
        () => settleAlone(g, who),
        () => removeMember(g, who),
        () => bringBack(g, who),
      ]
      g = edits[random(4)]!()
      const balances = unitBalances(g)
      expect(balances.reduce((total, b) => total + b.amount, 0)).toBe(0)
      for (const { unit, amount } of balances) expect(explain(g, unit.id).balance).toBe(amount)
      for (const { unit, amount } of balances) {
        expect(unit.memberIds.reduce((total, id) => total + (alone.get(id) ?? 0), 0)).toBe(amount)
      }
      expect(suggestPayments(g)).not.toBeNull()
      const keys = g.members.flatMap((m) => m.unit ?? [])
      expect(keys.every((key) => keys.filter((k) => k === key).length > 1)).toBe(true)
    }
  }
})

test('what deleting takes away', () => {
  expect(contentsOf(group())).toEqual({ expenses: 1, payments: 0, unpaid: 20000, ownShare: 10000 })
  expect(contentsOf(group({ payments: [payment('ben', 'me', 100)] }))).toMatchObject({ payments: 1, unpaid: 10000 })
  expect(contentsOf(five())).toEqual({ expenses: 0, payments: 0, unpaid: 0, ownShare: 0 })
})
