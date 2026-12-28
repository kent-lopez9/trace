import { expect, test } from 'vitest'
import { OWNER_ID } from '../domain/groups'
import { group, groupExpense, member } from '../test-data'
import {
  balanceWords,
  cleanName,
  lastCategory,
  nameProblem,
  payerWords,
  peopleCount,
  shareWords,
  splitWords,
  unitName,
} from './groupWords'

const members = [
  member(OWNER_ID),
  member('ben', { name: 'Ben' }),
  member('carla', { name: 'Carla' }),
]
const shares = (...amounts: number[]) => new Map(amounts.map((n, i) => [`p${i}`, n]))

test('names lose extra spaces, and empty or repeated ones are explained', () => {
  expect(cleanName('  Ana   Maria ')).toBe('Ana Maria')
  expect(nameProblem('   ', [])).toMatch(/type a name/i)
  expect(nameProblem('  ana   MARIA ', ['Ana Maria'])).toMatch(/already/i)
  expect(nameProblem('you', [])).toMatch(/already/i)
  expect(nameProblem('Ana', ['Ana Maria'])).toBeNull()
  // The same letter can be stored as one character or two.
  expect(nameProblem('Nin\u0303a', ['Ni\u00f1a'])).toMatch(/already/i)
})

test('people who settle together share a line', () => {
  expect(unitName({ id: 'ben', memberIds: ['ben'] }, members)).toBe('Ben')
  expect(unitName({ id: 'me', memberIds: ['me', 'ben'] }, members)).toBe('You & Ben')
  expect(unitName({ id: 'me', memberIds: ['me', 'ben', 'carla'] }, members)).toBe('You, Ben & Carla')
})

test('who owes and who is owed is in words', () => {
  const words = (memberIds: string[], amount: number) =>
    balanceWords({ id: memberIds[0]!, memberIds }, amount)
  expect(words(['ben'], 100)).toBe('is owed')
  expect(words(['ben'], -100)).toBe('owes')
  expect(words(['me'], 100)).toBe('are owed')
  expect(words(['ben', 'carla'], -100)).toBe('owe')
  expect(words(['ben'], 0)).toBe('settled up')
})

test('the shares line is honest about uneven splits', () => {
  expect(shareWords(shares(20000, 20000))).toBe('₱200 each.')
  expect(shareWords(shares(3334, 3333, 3333))).toBe('₱33.34 for 1 person, ₱33.33 for 2 people.')
  expect(shareWords(shares(1, 0, 0))).toBe('₱0.01 for 1 person, ₱0 for 2 people.')
  expect(shareWords(shares(100, 500, 300))).toBe('Shares run from ₱1 to ₱5.')
  expect(shareWords(shares(100))).toBe('₱1 for 1 person.')
})

test('the split and the payers are named', () => {
  const equal = (...memberIds: string[]) => splitWords({ kind: 'equal', memberIds }, members)
  expect(equal('me', 'ben', 'carla')).toBe('Equally, all 3')
  expect(equal('me', 'ben')).toBe('Equally, 2 of 3')
  expect(equal('ben')).toBe('Only Ben')
  expect(equal('me')).toBe('Only you')
  expect(splitWords({ kind: 'items', items: [] }, members)).toBe('Item by item')
  const paid = (...ids: string[]) =>
    payerWords(ids.map((memberId) => ({ memberId, amount: 1 })), members)
  expect(paid('me')).toBe('You')
  expect(paid('me', 'ben')).toBe('You and Ben')
  expect(paid('me', 'ben', 'carla')).toBe('3 people')
})

test('someone who left is not counted, and does not make an old split look partial', () => {
  const withLeft = [...members, member('dana', { name: 'Dana', left: true })]
  expect(peopleCount(withLeft)).toBe('3 people')
  expect(splitWords({ kind: 'equal', memberIds: ['me', 'ben', 'carla'] }, withLeft)).toBe('Equally, all 3')
  expect(splitWords({ kind: 'equal', memberIds: ['me', 'ben', 'dana'] }, withLeft)).toBe('Equally, 3 people')
})

test('the category starts as the one added last, or Food', () => {
  expect(lastCategory(group({ expenses: [] }))).toBe('food')
  const bus = groupExpense(10, ['me'], { category: 'transport', createdAt: 900 })
  const show = groupExpense(10, ['me'], { category: 'fun', createdAt: 800 })
  expect(lastCategory(group({ expenses: [bus, show] }))).toBe('transport')
})
