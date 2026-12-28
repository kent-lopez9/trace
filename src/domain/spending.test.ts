import { expect, test } from 'vitest'
import type { Group, GroupExpense } from './groups'
import { newestFirst, summarizePeriod } from './periods'
import { fromGroups, shareId, spendingOf } from './spending'
import type { Expense } from './types'

const lunch: Expense = {
  id: 'lunch',
  amount: 15000,
  category: 'food',
  date: '2026-12-29',
  note: 'Lunch',
  createdAt: 9,
}

const dinner: GroupExpense = {
  id: 'dinner',
  description: 'Dinner at the market',
  amount: 100000,
  date: '2026-12-27',
  category: 'food',
  payers: [{ memberId: 'me', amount: 100000 }],
  split: { kind: 'equal', memberIds: ['me', 'ana', 'ben', 'carla', 'dana'] },
  createdAt: 5,
}

const trip = (...expenses: GroupExpense[]): Group => ({
  id: 'trip',
  name: 'Baguio trip',
  members: ['me', 'ana', 'ben', 'carla', 'dana'].map((id) => ({
    id,
    name: id === 'me' ? '' : id,
    // The owner is in a couple, whose other share must not count.
    unit: id === 'me' || id === 'ana' ? 'pair' : null,
    left: false,
  })),
  expenses,
  payments: [],
  createdAt: 1,
})

test('only your share of a bill you paid counts', () => {
  expect(spendingOf([lunch], [trip(dinner)])).toEqual([
    lunch,
    {
      id: 'share-dinner',
      amount: 20000,
      category: 'food',
      date: '2026-12-27',
      note: 'Dinner at the market',
      createdAt: 5,
      share: { groupId: 'trip', groupName: 'Baguio trip', expenseId: 'dinner', total: 100000 },
    },
  ])
})

test('your share counts when someone else paid', () => {
  const paidByAna = { ...dinner, payers: [{ memberId: 'ana', amount: 100000 }] }
  expect(spendingOf([], [trip(paidByAna)])[0]!.amount).toBe(20000)
})

test('payments change nothing', () => {
  const group = trip(dinner)
  const payments = [
    { id: 'p1', from: 'ben', to: 'me', amount: 20000, date: '2026-12-28', createdAt: 6 },
    { id: 'p2', from: 'me', to: 'ana', amount: 500, date: '2026-12-28', createdAt: 7 },
  ]
  expect(spendingOf([lunch], [{ ...group, payments }])).toEqual(spendingOf([lunch], [group]))
})

test('expenses you had no part in, or a share of zero, are left out', () => {
  const without: GroupExpense = { ...dinner, split: { kind: 'equal', memberIds: ['ana', 'ben'] } }
  // One centavo goes to the first person listed, and here you are listed last.
  const group = trip({ ...dinner, id: 'tiny', amount: 1, payers: [{ memberId: 'me', amount: 1 }] })
  const meLast = { ...group, members: [...group.members.slice(1), group.members[0]!] }
  expect(spendingOf([], [trip(without), meLast])).toEqual([])
})

test('a kept copy of a share is not counted while its group expense exists', () => {
  const copy: Expense = { ...lunch, id: shareId('dinner'), amount: 10000 }
  const bus = { ...dinner, id: 'bus' }
  const spending = spendingOf([copy, lunch], [trip(dinner, bus)])
  // The live share counts, once, even though the copy has an older amount.
  expect(spending.map((e) => [e.id, e.amount])).toEqual([
    ['lunch', 15000],
    ['share-dinner', 20000],
    ['share-bus', 20000],
  ])
})

test('a kept copy is not counted when the live share is zero', () => {
  const copy: Expense = { ...lunch, id: shareId('dinner') }
  const without: GroupExpense = { ...dinner, split: { kind: 'equal', memberIds: ['ana', 'ben'] } }
  expect(spendingOf([copy], [trip(without)])).toEqual([])
})

test('a kept copy counts once its group expense is gone', () => {
  const copy: Expense = { ...lunch, id: shareId('dinner') }
  expect(spendingOf([copy], [trip()])).toEqual([copy])
})

test('the total from groups adds up your shares and nothing else', () => {
  const uneven = { ...dinner, id: 'fruit', amount: 10001, payers: [{ memberId: 'ana', amount: 10001 }] }
  // ₱200 and ₱20.01: the leftover centavo goes to the first person listed.
  expect(fromGroups(spendingOf([lunch], [trip(dinner, uneven)]))).toBe(22001)
  expect(fromGroups([lunch])).toBe(0)
  expect(fromGroups([])).toBe(0)
})

test('sorting and summarizing keep the share details', () => {
  const spending = spendingOf([lunch], [trip(dinner)])
  expect(newestFirst(spending).map((e) => e.share?.total)).toEqual([undefined, 100000])
  const month = summarizePeriod(spending, 'month', '2026-12-29', '2026-12-29')
  expect(month.expenses.map((e) => e.share?.groupId)).toEqual([undefined, 'trip'])
})
