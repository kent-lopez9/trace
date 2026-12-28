import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { expect, test, vi } from 'vitest'
import type { Group } from '../domain/groups'
import { shareId, spendingOf } from '../domain/spending'
import { appData, expense, group, groupExpense, member, payment } from '../test-data'
import { DataProvider, useTrace } from './DataProvider'
import { GroupsProvider, useGroups, useSpending } from './GroupsProvider'
import { GROUPS_KEY, readGroups, saveGroups } from './groupStorage'
import { loadData, saveData, STORAGE_KEY } from './storage'

const wrapper = ({ children }: { children: ReactNode }) => (
  <DataProvider>
    <GroupsProvider>{children}</GroupsProvider>
  </DataProvider>
)
const start = () =>
  renderHook(() => ({ ...useGroups(), spending: useSpending(), trace: useTrace() }), { wrapper }).result

const everyone = ['me', 'ben', 'carla']
const rename = (name: string) => (g: Group) => ({ ...g, name })
const save = (...groups: Parameters<typeof saveGroups>[0]['groups']) =>
  saveGroups({ version: 1, groups })
const stored = () => {
  const result = readGroups()
  if (result.state !== 'ok') throw new Error(result.state)
  return result.data.groups
}
const personal = () => {
  const result = loadData()
  if (!result.ok) throw new Error('unreadable')
  return result.data.expenses
}
const did = (action: () => boolean) => {
  let result: boolean | undefined
  act(() => void (result = action()))
  return result
}
const changedElsewhere = (key: string | null = GROUPS_KEY) =>
  act(() => void window.dispatchEvent(new StorageEvent('storage', { key })))

function failSaves(key: string, after = 0) {
  const real = Storage.prototype.setItem
  let saves = 0
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k, value) {
    if (k === key && saves++ >= after) throw new Error('full')
    real.call(this, k, value)
  })
}
const blockReads = () =>
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new Error('blocked')
  })

test('opening the app saves nothing, and the first group does', () => {
  const app = start()
  expect(app.current).toMatchObject({ state: 'ok', groups: [] })
  expect(localStorage.getItem(GROUPS_KEY)).toBeNull()
  const trip = group()
  expect(did(() => app.current.addGroup(trip))).toBe(true)
  expect(app.current.groups).toEqual([trip])
  expect(stored()).toEqual([trip])
})

test('changing a group keeps its place in the list', () => {
  const [a, b] = [group(), group({ name: 'Flat' })]
  save(a, b)
  const app = start()
  expect(did(() => app.current.changeGroup(a.id, rename('La Union')))).toBe(true)
  expect(stored().map((g) => g.name)).toEqual(['La Union', 'Flat'])
  did(() => app.current.removeGroup(b.id, false))
  expect(stored().map((g) => g.name)).toEqual(['La Union'])
})

test('adding never replaces a group that is already there', () => {
  const trip = group()
  save(trip)
  const app = start()
  expect(did(() => app.current.addGroup({ ...trip, name: 'x', expenses: [] }))).toBe(false)
  expect(stored()).toEqual([trip])
})

test('changing a group Trace has never seen saves nothing', () => {
  const app = start()
  expect(did(() => app.current.changeGroup('a', rename('x')))).toBe(false)
  expect(localStorage.length).toBe(0)
})

test('a failed save changes nothing', () => {
  const trip = group()
  save(trip)
  const app = start()
  failSaves(GROUPS_KEY)
  expect(did(() => app.current.changeGroup(trip.id, rename('x')))).toBe(false)
  expect(did(() => app.current.addGroup(group()))).toBe(false)
  expect(did(() => app.current.changeGroup('a', rename('x')))).toBe(false)
  expect(did(() => app.current.removeGroup(trip.id, false))).toBe(false)
  expect(did(() => app.current.replaceGroups({ version: 1, groups: [] }))).toBe(false)
  expect(app.current.groups).toEqual([trip])
  expect(stored()).toEqual([trip])
})

test('a group that could not be read back is refused', () => {
  const trip = group()
  save(trip)
  const app = start()
  expect(did(() => app.current.changeGroup(trip.id, (g) => ({ ...g, members: [] })))).toBe(false)
  expect(stored()).toEqual([trip])
})

test('saving keeps a group added in another tab', () => {
  const app = start()
  const theirs = group({ name: 'Theirs' })
  save(theirs)
  const mine = group({ name: 'Mine' })
  did(() => app.current.addGroup(mine))
  expect(stored()).toEqual([theirs, mine])
})

test.each([
  ['before this tab hears about it', false],
  ['after this tab hears about it', true],
])("an older form's save keeps what another tab added, %s", (_, heard) => {
  const lunch = groupExpense(100, everyone)
  const trip = group({ expenses: [lunch] })
  save(trip)
  const app = start()
  // The form opens here and holds on to these.
  const { changeGroup } = app.current
  const [snacks, repaid] = [groupExpense(30, everyone), payment('ben', 'me', 10)]
  const theirs = {
    ...trip,
    members: [...trip.members, member('dana')],
    expenses: [lunch, snacks],
    payments: [repaid],
  }
  save(theirs)
  if (heard) changedElsewhere()

  const edited = { ...lunch, description: 'Late lunch' }
  const paid = payment('carla', 'me', 5)
  did(() =>
    changeGroup(trip.id, (g) => ({
      ...g,
      expenses: g.expenses.map((e) => (e.id === lunch.id ? edited : e)),
    })),
  )
  did(() => changeGroup(trip.id, (g) => ({ ...g, members: [...g.members, member('eli')] })))
  did(() => changeGroup(trip.id, (g) => ({ ...g, payments: [...g.payments, paid] })))
  const expected = {
    ...theirs,
    members: [...theirs.members, member('eli')],
    expenses: [edited, snacks],
    payments: [repaid, paid],
  }
  expect(stored()).toEqual([expected])
  expect(app.current.groups).toEqual([expected])
})

test.each([
  ['before this tab hears about it', false],
  ['after this tab hears about it', true],
])('a change is kept even if another tab deleted the group, %s', (_, heard) => {
  const [trip, flat] = [group(), group({ name: 'Flat' })]
  save(trip, flat)
  const app = start()
  save(flat)
  if (heard) changedElsewhere()
  expect(did(() => app.current.changeGroup(trip.id, rename('Still here')))).toBe(true)
  expect(stored()).toEqual([flat, { ...trip, name: 'Still here' }])
})

test('a group deleted here is not brought back by a late change', () => {
  const trip = group()
  save(trip)
  const app = start()
  did(() => app.current.removeGroup(trip.id, false))
  expect(did(() => app.current.changeGroup(trip.id, rename('x')))).toBe(false)
  expect(stored()).toEqual([])
})

test('a change in another tab shows up here', () => {
  const app = start()
  const trip = group()
  save(trip)
  changedElsewhere('something-else')
  expect(app.current.groups).toEqual([])
  changedElsewhere()
  expect(app.current.groups).toEqual([trip])
  localStorage.setItem(GROUPS_KEY, '{"version":2}')
  changedElsewhere()
  expect(app.current).toMatchObject({ state: 'newer', groups: [] })
})

test('if storage is emptied while Trace is open, the next save keeps what was on screen', () => {
  const trip = group()
  save(trip)
  const app = start()
  localStorage.clear()
  changedElsewhere(null)
  expect(app.current.groups).toEqual([trip])
  const flat = group({ name: 'Flat' })
  did(() => app.current.addGroup(flat))
  expect(stored()).toEqual([trip, flat])
})

test('newer groups are never written over, by any action', () => {
  const raw = '{"version":2,"groups":[]}'
  localStorage.setItem(GROUPS_KEY, raw)
  const app = start()
  expect(app.current).toMatchObject({ state: 'newer', groups: [] })
  expect(did(() => app.current.addGroup(group()))).toBe(false)
  expect(did(() => app.current.changeGroup('a', rename('x')))).toBe(false)
  expect(did(() => app.current.removeGroup('a', false))).toBe(false)
  expect(did(() => app.current.removeGroup('a', true))).toBe(false)
  expect(did(() => app.current.replaceGroups({ version: 1, groups: [group()] }))).toBe(false)
  expect(did(() => app.current.startFresh())).toBe(false)
  expect(localStorage.getItem(GROUPS_KEY)).toBe(raw)
})

test('groups that turned newer a moment ago are not written over either', () => {
  const app = start()
  localStorage.setItem(GROUPS_KEY, '{"version":2}')
  expect(did(() => app.current.addGroup(group()))).toBe(false)
  expect(did(() => app.current.changeGroup('a', rename('x')))).toBe(false)
  expect(did(() => app.current.startFresh())).toBe(false)
  expect(localStorage.getItem(GROUPS_KEY)).toBe('{"version":2}')
})

test('unreadable groups are kept until starting fresh', () => {
  localStorage.setItem(GROUPS_KEY, '{oops')
  const app = start()
  expect(app.current).toMatchObject({ state: 'unreadable', groups: [] })
  expect(did(() => app.current.addGroup(group()))).toBe(false)
  expect(did(() => app.current.changeGroup('a', rename('x')))).toBe(false)
  expect(did(() => app.current.removeGroup('a', true))).toBe(false)
  expect(did(() => app.current.replaceGroups({ version: 1, groups: [group()] }))).toBe(false)
  expect(localStorage.getItem(GROUPS_KEY)).toBe('{oops')
  // Personal expenses carry on.
  const lunch = { amount: 100, category: 'food', date: '2026-12-28', note: '' } as const
  expect(did(() => app.current.trace.saveExpense(lunch))).toBe(true)
  expect(app.current.spending).toHaveLength(1)

  expect(did(() => app.current.startFresh())).toBe(true)
  expect(app.current).toMatchObject({ state: 'ok', groups: [] })
  expect(stored()).toEqual([])
})

test('a failed fresh start keeps the unreadable groups', () => {
  localStorage.setItem(GROUPS_KEY, '{oops')
  const app = start()
  failSaves(GROUPS_KEY)
  expect(did(() => app.current.startFresh())).toBe(false)
  expect(app.current.state).toBe('unreadable')
  expect(localStorage.getItem(GROUPS_KEY)).toBe('{oops')
})

test('starting fresh never erases groups that can be read after all', () => {
  localStorage.setItem(GROUPS_KEY, '{oops')
  const app = start()
  const trip = group()
  save(trip)
  expect(did(() => app.current.startFresh())).toBe(true)
  expect(app.current).toMatchObject({ state: 'ok', groups: [trip] })
  expect(stored()).toEqual([trip])
})

test('when storage cannot be read, nothing is written over it', () => {
  const trip = group()
  save(trip)
  const read = blockReads()
  const app = start()
  expect(app.current).toMatchObject({ state: 'blocked', groups: [] })
  expect(did(() => app.current.addGroup(group()))).toBe(false)
  expect(did(() => app.current.changeGroup('a', rename('x')))).toBe(false)
  expect(did(() => app.current.removeGroup(trip.id, true))).toBe(false)
  expect(did(() => app.current.replaceGroups({ version: 1, groups: [] }))).toBe(false)
  expect(did(() => app.current.startFresh())).toBe(false)
  read.mockRestore()
  expect(stored()).toEqual([trip])
})

test('replacing swaps every group', () => {
  save(group())
  const app = start()
  const flat = group({ name: 'Flat' })
  expect(did(() => app.current.replaceGroups({ version: 1, groups: [flat] }))).toBe(true)
  expect(app.current.groups).toEqual([flat])
  expect(stored()).toEqual([flat])
})

test("spending has personal expenses and only the owner's share", () => {
  const coffee = expense('2026-12-20', 5)
  saveData(appData({ expenses: [coffee] }))
  save(group({ expenses: [groupExpense(1000, everyone)], payments: [payment('ben', 'me', 100)] }))
  expect(start().current.spending.map((e) => e.amount)).toEqual([500, 33334])
})

test('deleting a group can keep its shares, and spending stays the same', () => {
  const coffee = expense('2026-12-20', 5)
  const dinner = groupExpense(1000, everyone, { category: 'fun', description: 'Karaoke' })
  const trip = group({ expenses: [dinner, groupExpense(50, ['ben'])] })
  const flat = group({ name: 'Flat' })
  saveData(appData({ expenses: [coffee] }))
  save(trip, flat)
  const app = start()
  const total = () => app.current.spending.reduce((sum, e) => sum + e.amount, 0)
  const before = total()
  expect(did(() => app.current.removeGroup(trip.id, true))).toBe(true)
  expect(stored()).toEqual([flat])
  expect(personal()).toEqual([
    coffee,
    {
      id: shareId(dinner.id),
      amount: 33334,
      category: 'fun',
      date: dinner.date,
      note: 'Karaoke',
      createdAt: dinner.createdAt,
    },
  ])
  expect(total()).toBe(before)
})

test('deleting a group without keeping shares leaves personal expenses alone', () => {
  const trip = group()
  save(trip)
  const app = start()
  expect(did(() => app.current.removeGroup(trip.id, false))).toBe(true)
  expect(personal()).toEqual([])
  expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
})

test('deleting a group that is already gone is fine', () => {
  const app = start()
  expect(did(() => app.current.removeGroup('gone', true))).toBe(true)
  expect(localStorage.length).toBe(0)
})

test('if the shares cannot be kept, the group stays', () => {
  const trip = group()
  save(trip)
  const app = start()
  failSaves(STORAGE_KEY)
  expect(did(() => app.current.removeGroup(trip.id, true))).toBe(false)
  expect(stored()).toEqual([trip])
  expect(app.current.groups).toEqual([trip])
})

test('if the group cannot be removed, the copies are taken back', () => {
  const trip = group()
  const coffee = expense('2026-12-20', 7)
  saveData(appData({ expenses: [coffee] }))
  save(trip)
  const app = start()
  failSaves(GROUPS_KEY)
  expect(did(() => app.current.removeGroup(trip.id, true))).toBe(false)
  expect(personal()).toEqual([coffee])
  expect(stored()).toEqual([trip])
})

/** A ₱300 dinner whose copy was left behind by a delete that failed halfway. */
function halfDeleted() {
  const dinner = groupExpense(300, everyone)
  const trip = group({ expenses: [dinner] })
  save(trip)
  const app = start()
  let saves = 0
  const real = Storage.prototype.setItem
  const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k, v) {
    if (saves++ > 0) throw new Error('full')
    real.call(this, k, v)
  })
  expect(did(() => app.current.removeGroup(trip.id, true))).toBe(false)
  full.mockRestore()
  expect(personal()).toMatchObject([{ id: shareId(dinner.id), amount: 10000 }])
  expect(stored()).toEqual([trip])
  return { app, dinner, trip }
}
const amounts = (app: ReturnType<typeof start>) => app.current.spending.map((e) => e.amount)
const resize = (pesos: number) => (g: Group) => ({
  ...g,
  expenses: g.expenses.map((e) => ({ ...groupExpense(pesos, everyone), id: e.id })),
})
const withoutExpenses = (g: Group) => ({ ...g, expenses: [] })

test('after a delete that failed halfway, edits and deletes still count correctly', () => {
  const { app, trip } = halfDeleted()
  expect(amounts(app)).toEqual([10000])
  did(() => app.current.changeGroup(trip.id, resize(600)))
  expect(amounts(app)).toEqual([20000])
  expect(did(() => app.current.changeGroup(trip.id, withoutExpenses))).toBe(true)
  expect(amounts(app)).toEqual([])
  expect(personal()).toEqual([])
})

test('if an old copy cannot be cleared, its group expense is not deleted', () => {
  const { app, trip } = halfDeleted()
  failSaves(STORAGE_KEY)
  expect(did(() => app.current.changeGroup(trip.id, withoutExpenses))).toBe(false)
  expect(stored()).toEqual([trip])
  expect(amounts(app)).toEqual([10000])
})

test('trying the delete again keeps the current share, not the old copy', () => {
  const { app, dinner, trip } = halfDeleted()
  did(() => app.current.changeGroup(trip.id, resize(600)))
  expect(did(() => app.current.removeGroup(trip.id, true))).toBe(true)
  expect(personal()).toMatchObject([{ id: shareId(dinner.id), amount: 20000 }])
  expect(amounts(app)).toEqual([20000])
})

test('trying the delete again drops a copy whose share is now zero', () => {
  const { app, trip } = halfDeleted()
  const notMine = (g: Group): Group => ({
    ...g,
    expenses: g.expenses.map((e) => ({ ...e, split: { kind: 'equal', memberIds: ['ben'] } })),
  })
  did(() => app.current.changeGroup(trip.id, notMine))
  expect(amounts(app)).toEqual([])
  expect(did(() => app.current.removeGroup(trip.id, true))).toBe(true)
  expect(amounts(app)).toEqual([])
})

test('deleting without keeping shares clears old copies too', () => {
  const { app, trip } = halfDeleted()
  expect(did(() => app.current.removeGroup(trip.id, false))).toBe(true)
  expect(personal()).toEqual([])
  expect(amounts(app)).toEqual([])
})

test('a deleted group brought back by another tab counts its current shares', () => {
  const coffee = expense('2026-12-20', 7)
  saveData(appData({ expenses: [coffee] }))
  const trip = group({ expenses: [groupExpense(300, everyone)] })
  save(trip)
  const app = start()
  did(() => app.current.removeGroup(trip.id, true))
  save(resize(600)(trip))
  changedElsewhere()
  expect(amounts(app)).toEqual([700, 20000])
  did(() => app.current.changeGroup(trip.id, resize(900)))
  expect(amounts(app)).toEqual([700, 30000])
})

test.each<[string, (g: Group) => Group, number]>([
  // The number is how many saves go through before the phone is full.
  ['cannot be saved', withoutExpenses, 2],
  ['is refused', (g) => ({ ...g, expenses: [], members: [] }), 2],
  ['stops after one save', withoutExpenses, 1],
  ['is refused after one save', (g) => ({ ...g, expenses: [], members: [] }), 1],
  ['cannot even start', withoutExpenses, 0],
])('a kept share still counts when a late change to its deleted group %s', (_, edit, allowed) => {
  const trip = group({ expenses: [groupExpense(300, everyone)] })
  save(trip)
  const app = start()
  // Another tab deletes the group and keeps the share.
  const kept = spendingOf([], [trip]).map(({ share: _share, ...copy }) => copy)
  saveData(appData({ expenses: kept }))
  save()
  changedElsewhere(STORAGE_KEY)
  changedElsewhere()
  expect(amounts(app)).toEqual([10000])

  const real = Storage.prototype.setItem
  let saves = 0
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k, value) {
    if (saves++ >= allowed) throw new Error('full')
    real.call(this, k, value)
  })
  expect(did(() => app.current.changeGroup(trip.id, edit))).toBe(false)
  expect(amounts(app)).toEqual([10000])
  // The same after reopening.
  expect(spendingOf(personal(), stored()).map((e) => e.amount)).toEqual([10000])
  if (allowed === 0) {
    expect(personal()).toEqual(kept)
    expect(stored()).toEqual([])
  }
})

test.each([
  ['newer', '{"version":2}'],
  ['unreadable', '{oops'],
])('a change is refused when the groups on screen have just become %s', (_, raw) => {
  const trip = group()
  save(trip)
  const app = start()
  localStorage.setItem(GROUPS_KEY, raw)
  expect(did(() => app.current.changeGroup(trip.id, rename('x')))).toBe(false)
  expect(localStorage.getItem(GROUPS_KEY)).toBe(raw)
})

test('a group stays when its shares cannot be kept because personal data became unreadable', () => {
  const trip = group()
  save(trip)
  const app = start()
  localStorage.setItem(STORAGE_KEY, '{oops')
  expect(did(() => app.current.removeGroup(trip.id, true))).toBe(false)
  expect(stored()).toEqual([trip])
  expect(localStorage.getItem(STORAGE_KEY)).toBe('{oops')
})

test('a group deleted here stays deleted after hearing from another tab', () => {
  const [trip, flat] = [group(), group({ name: 'Flat' })]
  save(trip)
  const app = start()
  save(trip, flat)
  changedElsewhere()
  did(() => app.current.removeGroup(trip.id, false))
  save({ ...flat, name: 'Condo' })
  changedElsewhere()
  expect(did(() => app.current.changeGroup(trip.id, rename('x')))).toBe(false)
  expect(stored().map((g) => g.name)).toEqual(['Condo'])
})
