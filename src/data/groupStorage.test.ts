import { expect, test, vi } from 'vitest'
import type { Group, GroupExpense, Split } from '../domain/groups'
import { group, groupExpense, member, payment } from '../test-data'
import { GROUPS_KEY, MAX_PAYMENT, readGroups, saveGroups, validateGroups } from './groupStorage'

const everyone = ['me', 'ben', 'carla']
const dinner = groupExpense(300, everyone)
const trip = group({ expenses: [dinner], payments: [payment('ben', 'me', 50)] })
const of = (...groups: unknown[]) => ({ version: 1, groups })

test('what is saved loads back the same', () => {
  const data = { version: 1 as const, groups: [trip, group({ name: 'Flat' })] }
  expect(saveGroups(data)).toBe(true)
  expect(readGroups()).toEqual({ state: 'ok', data })
})

test('looking at groups before there are any saves nothing', () => {
  expect(readGroups()).toEqual({ state: 'ok', data: { version: 1, groups: [] } })
  expect(localStorage.length).toBe(0)
})

test.each(['{oops', 'null', '[]', '{"version":1}', '{"version":0,"groups":[]}', '{"groups":[]}', ''])(
  'damaged groups are reported and left alone: %s',
  (raw) => {
    localStorage.setItem(GROUPS_KEY, raw)
    expect(readGroups()).toEqual({ state: 'unreadable', raw })
    expect(localStorage.getItem(GROUPS_KEY)).toBe(raw)
  },
)

test('groups from a newer version are recognised, whatever they look like', () => {
  localStorage.setItem(GROUPS_KEY, '{"version":2,"trips":{}}')
  expect(readGroups()).toEqual({ state: 'newer' })
})

test('blocked storage is told apart from having no groups', () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new DOMException('blocked', 'SecurityError')
  })
  expect(readGroups()).toEqual({ state: 'blocked' })
})

test('a refused save returns false', () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('full', 'QuotaExceededError')
  })
  expect(saveGroups({ version: 1, groups: [trip] })).toBe(false)
})

test('groups that could not be read back are never saved', () => {
  saveGroups({ version: 1, groups: [trip] })
  const broken = { ...trip, expenses: [{ ...dinner, amount: 1 }] }
  expect(saveGroups({ version: 1, groups: [broken] })).toBe(false)
  expect(readGroups()).toEqual({ state: 'ok', data: { version: 1, groups: [trip] } })
})

// Both are set here because GitHub runs these tests as the test site.
test.each([
  [false, 'trace-groups'],
  [true, 'trace-groups-test'],
])('the test site keeps its groups apart: TEST_SITE %s uses %s', async (testSite, key) => {
  vi.resetModules()
  vi.doMock('../config', () => ({ TEST_SITE: testSite }))
  expect((await import('./groupStorage')).GROUPS_KEY).toBe(key)
  vi.doUnmock('../config')
  vi.resetModules()
})

const splits: Split[] = [
  { kind: 'equal', memberIds: ['ben'] },
  { kind: 'exact', parts: [{ memberId: 'me', amount: 10000 }, { memberId: 'ben', amount: 20000 }] },
  { kind: 'shares', weights: [{ memberId: 'me', shares: 1 }, { memberId: 'carla', shares: 99 }] },
  // Less than the total: the rest is a service charge.
  { kind: 'items', items: [{ id: 'i1', name: 'Rice', amount: 25000, memberIds: everyone }] },
]

test.each(splits)('accepts a $kind split', (split) => {
  const data = of({ ...trip, expenses: [{ ...dinner, split }] })
  expect(validateGroups(data)).toEqual(data)
})

test('accepts people who left, couples, and a payment above the limit for one expense', () => {
  const members = [member('me', { unit: 'u' }), member('ben', { unit: 'u' }), member('carla', { left: true })]
  const data = of({ ...trip, members, payments: [payment('ben', 'me', 20_000_000)] })
  expect(validateGroups(data)).toEqual(data)
})

const item = { id: 'i1', name: 'Rice', amount: 30000, memberIds: everyone }

test.each<[string, object]>([
  ['an amount that is not whole centavos', { amount: 30000.5 }],
  ['an amount as text', { amount: '30000' }],
  ['payers that fall short', { payers: [{ memberId: 'me', amount: 29999 }] }],
  ['an unknown payer', { payers: [{ memberId: 'zed', amount: 30000 }] }],
  ['payers that are not a list', { payers: null }],
  ['a payer that is not a record', { payers: [null] }],
  ['an impossible date', { date: '2026-02-30' }],
  ['no date', { date: undefined }],
  ['an unknown category', { category: 'crypto' }],
  ['no description', { description: undefined }],
  ['a missing time', { createdAt: null }],
  ['a time that would not survive saving', { createdAt: NaN }],
  ['no id', { id: undefined }],
  ['no split', { split: undefined }],
  ['an unknown kind of split', { split: { kind: 'magic', memberIds: everyone } }],
  ['nobody sharing', { split: { kind: 'equal', memberIds: [] } }],
  ['sharers that are not a list', { split: { kind: 'equal', memberIds: 'me' } }],
  ['an unknown sharer', { split: { kind: 'equal', memberIds: ['zed'] } }],
  ['exact parts that go over', { split: { kind: 'exact', parts: [{ memberId: 'me', amount: 30001 }] } }],
  ['a damaged exact part', { split: { kind: 'exact', parts: [null] } }],
  ['shares above 99', { split: { kind: 'shares', weights: [{ memberId: 'me', shares: 100 }] } }],
  ['damaged shares', { split: { kind: 'shares' } }],
  ['repeated item ids', { split: { kind: 'items', items: [item, item] } }],
  ['an item without a name', { split: { kind: 'items', items: [{ ...item, name: 1 }] } }],
  ['an item without people', { split: { kind: 'items', items: [{ ...item, memberIds: undefined }] } }],
  ['a damaged item', { split: { kind: 'items', items: [7] } }],
])('refuses an expense with %s', (_, change) => {
  const bad = { ...dinner, ...change } as GroupExpense
  expect(validateGroups(of({ ...trip, expenses: [bad] }))).toBeNull()
})

const paid = payment('ben', 'me', 50)

test.each<[string, object]>([
  ['nothing paid', { amount: 0 }],
  ['a negative amount', { amount: -1 }],
  ['a fraction of a centavo', { amount: 1.5 }],
  ['an unknown payer', { from: 'zed' }],
  ['an unknown receiver', { to: 'zed' }],
  ['someone paying themselves', { to: 'ben' }],
  ['an impossible date', { date: '2026-13-01' }],
  ['a missing time', { createdAt: undefined }],
  ['no id', { id: 3 }],
])('refuses a payment with %s', (_, change) => {
  expect(validateGroups(of({ ...trip, payments: [{ ...paid, ...change }] }))).toBeNull()
})

test('payments stop where balances could no longer be added up exactly', () => {
  const pay = (amount: number) => of({ ...trip, payments: [{ ...paid, amount }] })
  expect(MAX_PAYMENT).toBe(1_000_000_000_000)
  expect(validateGroups(pay(MAX_PAYMENT))).toEqual(pay(MAX_PAYMENT))
  expect(validateGroups(pay(MAX_PAYMENT + 1))).toBeNull()
})

const [me, ben] = [member('me'), member('ben')]

test.each<[string, Partial<Record<keyof Group, unknown>>]>([
  ['no id', { id: undefined }],
  ['no name', { name: undefined }],
  ['a missing time', { createdAt: '1' }],
  ['no owner', { members: [ben], expenses: [], payments: [] }],
  ['two owners', { members: [me, me, ben, member('carla')] }],
  ['a repeated member', { members: [me, ben, ben, member('carla')] }],
  ['a member without a unit', { members: [me, ben, { ...member('carla'), unit: undefined }] }],
  ['a member without left', { members: [me, ben, { ...member('carla'), left: 0 }] }],
  ['a damaged member', { members: [me, ben, member('carla'), null] }],
  ['no expenses list', { expenses: undefined }],
  ['no payments list', { payments: {} }],
  ['a repeated expense', { expenses: [dinner, dinner] }],
  ['a repeated payment', { payments: [paid, paid] }],
])('refuses a group with %s', (_, change) => {
  expect(validateGroups(of({ ...trip, ...change }))).toBeNull()
})

test('refuses repeated groups, and expense ids repeated across groups', () => {
  expect(validateGroups(of(trip, { ...trip, expenses: [], payments: [] }))).toBeNull()
  expect(validateGroups(of(trip, group({ expenses: [dinner] })))).toBeNull()
  expect(validateGroups(of(trip, null))).toBeNull()
})
