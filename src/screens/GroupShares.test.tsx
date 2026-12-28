import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { GROUPS_KEY, readGroups, saveGroups } from '../data/groupStorage'
import { saveData } from '../data/storage'
import { OWNER_ID, type Group } from '../domain/groups'
import type { Expense } from '../domain/types'
import { appData, expense, group, groupExpense, member, payment } from '../test-data'

const PEOPLE = [OWNER_ID, 'ana', 'ben', 'carla', 'dana']
const budgets = { '2026-12': 2000000 }
const ride = expense('2026-12-27', 180, 'transport', 'Ride home')

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 29, 9), toFake: ['Date'] })
})

/** Five people and a ₱1,000 dinner on Dec 27, paid by the owner. */
const trip = (changes: Partial<Group> = {}) =>
  group({
    id: 'trip',
    members: PEOPLE.map((id) => member(id)),
    expenses: [groupExpense(1000, PEOPLE, { id: 'dinner', description: 'Dinner at the market' })],
    ...changes,
  })
const save = (...groups: Group[]) => saveGroups({ version: 1, groups })
const open = (route: string, expenses: Expense[] = [ride]) => {
  saveData(appData({ budgets, expenses }))
  history.replaceState(null, '', `#/${route}`)
  return render(<App />)
}
const press = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }))
const show = (name: string) => userEvent.click(screen.getByRole('radio', { name }))
const main = () => screen.getByRole('main')
const dinnerRow = () => screen.getByRole('button', { name: /Dinner at the market/ })

test('Home counts only your share, and names the group', () => {
  save(trip())
  open('home')
  expect(screen.getByText('₱380 spent of ₱20,000')).toBeInTheDocument()
  expect(screen.getByText('₱19,620')).toBeInTheDocument()
  expect(screen.getByText('₱6,540')).toBeInTheDocument()
  expect(dinnerRow()).toHaveTextContent('Dinner at the marketYour share · Baguio trip₱200Dec 27')
  expect(screen.getByRole('button', { name: /Ride home/ })).toHaveTextContent('Ride homeTransport₱180Dec 27')
})

test('History puts your share on its day, with the full bill under it', () => {
  save(trip())
  open('history')
  const day = within(screen.getByRole('heading', { name: 'Dec 27' }).closest('section')!)
  expect(day.getByText('₱380')).toBeInTheDocument()
  expect(dinnerRow()).toHaveTextContent('Dinner at the marketYour share · Baguio trip₱200of ₱1,000')
  expect(day.getByRole('button', { name: /Ride home/ })).toHaveTextContent(/₱180$/)
})

test('Insights counts your share in its category, day, week and month', async () => {
  const earlier = groupExpense(500, PEOPLE, { date: '2026-11-10', category: 'fun' })
  save(trip({ expenses: [...trip().expenses, earlier] }))
  open('insights')
  const categories = () =>
    within(screen.getByRole('list', { name: 'By category' }))
      .getAllByRole('listitem')
      .map((item) => item.textContent)
  expect(categories()).toEqual(['Food₱200', 'Transport₱180'])
  expect(screen.getByText('From groups, already included').parentElement).toHaveTextContent(/₱200$/)
  expect(screen.getByRole('button', { name: 'December, ₱380' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'November, ₱100' })).toBeInTheDocument()

  await show('Week')
  await press('Previous week')
  expect(screen.getByText('About ₱54 a day')).toBeInTheDocument()
  expect(categories()).toEqual(['Food₱200', 'Transport₱180'])
  expect(screen.queryByText('From groups, already included')).not.toBeInTheDocument()

  await press('Dec 27, ₱380')
  expect(screen.getByText('Your daily average this month is ₱13')).toBeInTheDocument()
  expect(dinnerRow()).toHaveTextContent(/₱200of ₱1,000$/)
})

test('Insights leaves out the groups line in a month without group shares', () => {
  const notMine = groupExpense(400, ['ana', 'ben'])
  const lastMonth = groupExpense(500, PEOPLE, { date: '2026-11-10' })
  save(trip({ expenses: [notMine, lastMonth] }))
  open('insights')
  expect(screen.getByRole('button', { name: 'December, ₱180' })).toBeInTheDocument()
  expect(screen.queryByText('From groups, already included')).not.toBeInTheDocument()
})

test.each(['home', 'history', 'insights'])('payments change nothing on %s', (route) => {
  save(trip())
  const { unmount } = open(route)
  const before = main().textContent
  unmount()
  save(trip({ payments: [payment('ben', OWNER_ID, 200), payment(OWNER_ID, 'ana', 50)] }))
  open(route)
  expect(main().textContent).toBe(before)
})

test('without a description, a share shows its category', () => {
  save(trip({ expenses: [groupExpense(1000, PEOPLE, { description: '', category: 'fun' })] }))
  open('home', [])
  expect(screen.getByRole('button', { name: /Your share/ })).toHaveTextContent(
    'FunYour share · Baguio trip₱200Dec 27',
  )
})

test.each(['home', 'history', 'insights'])('Close returns to %s, where the share was tapped', async (route) => {
  save(trip())
  open(route)
  if (route === 'insights') {
    await show('Day')
    await press('Previous day')
    await press('Previous day')
  }
  await press(/Dinner at the market/)
  await screen.findByRole('button', { name: 'Close' })
  expect(location.hash).toBe('#/group/trip/edit/dinner')
  await press('Close')
  await waitFor(() => expect(location.hash).toBe(`#/${route}`))
  expect(dinnerRow()).toBeInTheDocument()
})

test('a personal expense still opens its own form', async () => {
  save(trip())
  open('history')
  await press(/Ride home/)
  await screen.findByRole('heading', { name: 'Edit expense' })
  expect(location.hash).toBe(`#/edit/${ride.id}`)
})

test('a changed or deleted group expense updates every screen, and Undo brings it back', async () => {
  save(trip())
  open('history')
  await press(/Dinner at the market/)
  await screen.findByRole('button', { name: 'Delete last digit' })
  await press('Delete last digit')
  await press('Save changes')
  await waitFor(() => expect(location.hash).toBe('#/history'))
  expect(dinnerRow()).toHaveTextContent(/₱20of ₱100$/)
  await press('Home')
  expect(await screen.findByText('₱200 spent of ₱20,000')).toBeInTheDocument()
  await press('Insights')
  expect(await screen.findByRole('button', { name: 'December, ₱200' })).toBeInTheDocument()

  await press('Home')
  await screen.findByText('₱200 spent of ₱20,000')
  await press(/Dinner at the market/)
  await screen.findByRole('button', { name: 'Delete expense' })
  await press('Delete expense')
  await waitFor(() => expect(location.hash).toBe('#/home'))
  expect(screen.getByText('₱180 spent of ₱20,000')).toBeInTheDocument()
  await press('Undo')
  expect(screen.getByText('₱200 spent of ₱20,000')).toBeInTheDocument()
  expect(readGroups()).toMatchObject({ data: { groups: [{ expenses: [{ id: 'dinner', amount: 10000 }] }] } })
})

test('a change made in another tab shows at once', () => {
  save(trip())
  open('home')
  act(() => {
    save(trip({ expenses: [] }))
    window.dispatchEvent(new StorageEvent('storage', { key: GROUPS_KEY }))
  })
  expect(screen.getByText('₱180 spent of ₱20,000')).toBeInTheDocument()
})

const blockGroups = () => {
  const read = Storage.prototype.getItem
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(function (this: Storage, key) {
    if (key === GROUPS_KEY) throw new Error('blocked')
    return read.call(this, key)
  })
}

test.each([
  ["Trace can't read your groups", () => localStorage.setItem(GROUPS_KEY, 'oops')],
  [
    'Your groups are from a newer version of Trace',
    () => localStorage.setItem(GROUPS_KEY, '{"version":2,"groups":[]}'),
  ],
  ["Trace can't open your groups right now", blockGroups],
])('Home says shares are not counted: %s', async (title, spoil) => {
  spoil()
  open('home')
  expect(screen.getByText(title)).toBeInTheDocument()
  expect(screen.getByText("Your share of group expenses isn't being counted.")).toBeInTheDocument()
  expect(screen.getByText('₱180 spent of ₱20,000')).toBeInTheDocument()
  await press('Open Groups')
  await screen.findByRole('heading', { name: 'Groups' })
  expect(location.hash).toBe('#/groups')
})

test('Home has no notice when groups can be read, or there are none', () => {
  open('home')
  expect(screen.queryByRole('button', { name: 'Open Groups' })).not.toBeInTheDocument()
})
