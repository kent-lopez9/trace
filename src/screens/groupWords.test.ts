import { expect, test } from 'vitest'
import { explain } from '../domain/balances'
import { OWNER_ID } from '../domain/groups'
import { group, groupExpense, member, payment } from '../test-data'
import {
  assignedWords,
  balanceSentence,
  balanceWords,
  billWords,
  cleanName,
  deleteWords,
  extraWords,
  historyWords,
  itemPeople,
  lastCategory,
  leftDetail,
  nameProblem,
  partnerWords,
  payerWords,
  peopleCount,
  problemWords,
  shareWords,
  splitDetail,
  splitWords,
  sumWords,
  togetherWords,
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

test('what is missing or over is said in words', () => {
  const parts = (...amounts: number[]) => amounts.map((amount) => ({ amount }))
  expect(assignedWords(100000, parts(60000, 20000))).toBe('₱200 of the ₱1,000 bill is still missing.')
  expect(assignedWords(100000, parts(60000, 45050))).toBe('₱50.50 over the ₱1,000 bill.')
  expect(assignedWords(100000, parts(60000, 40000))).toBe('Adds up to the ₱1,000 bill.')
  expect(assignedWords(0, parts(60000))).toBe("Adds up to ₱600. The bill amount isn't typed yet.")
  expect(assignedWords(0, [])).toBe('Nothing typed yet.')
})

test('a bill that differs from its items is called a service charge or a discount', () => {
  const items = [{ amount: 60000 }, { amount: 40000 }]
  expect(billWords(0, items)).toBe('The items add up to ₱1,000.')
  expect(billWords(100000, items)).toBe('The items add up to ₱1,000, the same as the bill.')
  expect(billWords(110000, items)).toBe(
    'The items add up to ₱1,000. The bill is ₱100 more, which counts as a service charge and is spread by what each person ordered.',
  )
  expect(billWords(95000, items)).toBe(
    'The items add up to ₱1,000. The bill is ₱50 less, which counts as a discount and is spread by what each person ordered.',
  )
  expect(extraWords(110000, items)).toBe(' Includes a ₱100 service charge.')
  expect(extraWords(95000, items)).toBe(' Includes a ₱50 discount.')
  expect(extraWords(100000, items)).toBe('')
})

test('who shares an item is named, counted, or everyone', () => {
  const withLeft = [...members, member('dana', { name: 'Dana', left: true })]
  expect(itemPeople(['ben'], members)).toBe('Ben')
  expect(itemPeople(['ben', 'me'], members)).toBe('You and Ben')
  expect(itemPeople(['ben', 'me', 'carla'], withLeft)).toBe('Everyone')
  expect(itemPeople(['ben', 'me', 'dana'], withLeft)).toBe('3 people')
  expect(itemPeople(['me', 'ben', 'carla', 'dana'], withLeft)).toBe('4 people')
})

test('payers and exact amounts that do not match say by how much', () => {
  const bill = groupExpense(1000, ['me'], {
    payers: [{ memberId: 'me', amount: 80000 }],
    split: { kind: 'exact', parts: [{ memberId: 'me', amount: 105000 }] },
  })
  expect(problemWords({ code: 'payers-missing', by: 20000 }, bill)).toBe(
    'The payers add up to ₱800, so ₱200 is missing. Change Paid by or the amount.',
  )
  expect(problemWords({ code: 'parts-over', by: 5000 }, bill)).toBe(
    'The exact amounts add up to ₱1,050, which is ₱50 over. Change Split or the amount.',
  )
})

test('a bill on a page of one person says how it was split', () => {
  const how = (split: Parameters<typeof splitWords>[0]) =>
    splitDetail(groupExpense(100, [], { split }), members)
  expect(how({ kind: 'equal', memberIds: ['me', 'ben'] })).toBe('2 people, equally')
  expect(how({ kind: 'equal', memberIds: ['ben'] })).toBe('Only Ben')
  expect(how({ kind: 'exact', parts: [{ memberId: 'ben', amount: 10000 }] })).toBe('1 person, by exact amounts')
  expect(how({ kind: 'items', items: [{ id: 'i', name: '', amount: 10000, memberIds: ['me', 'ben'] }] })).toBe(
    '2 people, item by item',
  )
})

test('the closing sum really adds up to the balance, whoever owes', () => {
  const trip = group({
    expenses: [
      groupExpense(100, ['me', 'ben', 'carla']),
      groupExpense(55.55, ['me', 'ben'], { payers: [{ memberId: 'ben', amount: 5555 }] }),
    ],
    payments: [payment('ben', 'me', 5.5), payment('carla', 'ben', 12.34), payment('me', 'carla', 60)],
  })
  for (const id of ['me', 'ben', 'carla']) {
    const explained = explain(trip, id)
    const words = sumWords({ id, memberIds: [id] }, explained)
    const amounts = [...words.matchAll(/(less )?₱([\d,.]*\d)/g)].map(
      ([, less, digits]) => Math.round(Number(digits!.replaceAll(',', '')) * 100) * (less ? -1 : 1),
    )
    const result = amounts.pop()!
    expect(amounts.reduce((sum, n) => sum + n, 0)).toBe(result)
    expect(result).toBe(Math.abs(explained.balance))
  }
})

test('a balance as a sentence, alone and together', () => {
  const say = (ids: string[], amount: number, still?: boolean) =>
    balanceSentence({ id: ids[0]!, memberIds: ids }, amount, members, still)
  expect(say(['ben'], -5000)).toBe('Ben owes ₱50.')
  expect(say(['ben'], -5000, true)).toBe('Ben still owes ₱50.')
  expect(say(['ben'], 5000, true)).toBe('Ben is still owed ₱50.')
  expect(say(['me'], 5000, true)).toBe('You are still owed ₱50.')
  expect(say(['ben', 'carla'], -5000, true)).toBe('Ben & Carla still owe ₱50 together.')
  expect(say(['ben'], 0, true)).toBe('Ben is settled up.')
  expect(say(['me'], 0)).toBe('You are settled up.')
})

test('who someone settles with, and what that comes to', () => {
  const all = { id: 'me', memberIds: ['me', 'ben', 'carla'] }
  expect(partnerWords(all, 'me', members)).toBe('You settle with Ben & Carla')
  expect(partnerWords(all, 'ben', members)).toBe('Settles with you & Carla')
  expect(partnerWords({ id: 'ben', memberIds: ['ben'] }, 'ben', members)).toBeNull()
  expect(togetherWords(all, 0, members)).toBe('You, Ben & Carla will settle together, and are settled up.')
  const five = { id: 'a', memberIds: ['a', 'b', 'c', 'd', 'e'] }
  expect(togetherWords(five, 100, members)).toBe('5 people will settle together, and are owed ₱1.')
})

test('what deleting takes away, and what is still unpaid', () => {
  expect(historyWords({ expenses: 1, payments: 0 })).toBe('1 expense')
  expect(historyWords({ expenses: 2, payments: 1 })).toBe('2 expenses and 1 payment')
  expect(deleteWords({ expenses: 2, payments: 0, unpaid: 0, ownShare: 0 })).toEqual([
    'This deletes 2 expenses from your phone.',
    'Everyone is settled up.',
  ])
})

test('the balance of someone who left', () => {
  const ben = { id: 'ben', memberIds: ['ben'] }
  expect(leftDetail(ben, 5000, members)).toBe('Is still owed ₱50')
  expect(leftDetail(ben, 0, members)).toBe('Settled up')
  expect(leftDetail({ id: 'ben', memberIds: ['ben', 'carla'] }, -5000, members)).toBe(
    'Ben & Carla still owe ₱50 together.',
  )
})
