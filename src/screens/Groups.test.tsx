import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { SAVE_FAILED } from '../copy'
import { deliverFile } from '../data/backup'
import { GROUPS_KEY, readGroups, saveGroups } from '../data/groupStorage'
import { loadData, saveData } from '../data/storage'
import { OWNER_ID, type Group } from '../domain/groups'
import { go, leave, redirect } from '../route'
import { appData, expense, group, groupExpense, member, payment } from '../test-data'

vi.mock('../data/backup', async (original) => ({
  ...(await original<typeof import('../data/backup')>()),
  deliverFile: vi.fn(async () => {}),
}))

beforeEach(() => {
  vi.mocked(deliverFile).mockClear()
  saveData(appData({ expenses: [expense('2026-12-01', 5)] }))
})

const save = (...groups: Group[]) => saveGroups({ version: 1, groups })
const stored = () => {
  const result = readGroups()
  return result.state === 'ok' ? result.data.groups : []
}
const open = (route: string) => {
  history.replaceState(null, '', `#/${route}`)
  render(<App />)
}
const press = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }))
const type = (label: string, text: string) => userEvent.type(screen.getByLabelText(label), text)
const failSaves = () =>
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('full')
  })

test('Groups is in the bottom bar, and Settings opens from beside the logo', async () => {
  open('home')
  const bar = within(screen.getByRole('navigation'))
  expect(bar.queryByRole('button', { name: 'Settings' })).not.toBeInTheDocument()
  await userEvent.click(within(screen.getByRole('banner')).getByRole('button', { name: 'Settings' }))
  expect(location.hash).toBe('#/settings')
  await screen.findByRole('heading', { name: 'Settings' })
  expect(screen.queryByRole('button', { name: 'Settings' })).not.toBeInTheDocument()
  await press('Groups')
  await screen.findByRole('heading', { name: 'Groups' })
  expect(screen.getByRole('button', { name: 'Groups' })).toHaveAttribute('aria-current', 'page')
})

test.each(['home', 'history', 'insights', 'groups'])('Settings can be opened from %s', (route) => {
  open(route)
  expect(within(screen.getByRole('banner')).getByRole('button', { name: 'Settings' })).toBeInTheDocument()
})

test('each group says what you owe or are owed, in words', () => {
  const people = ['me', 'ben', 'carla']
  const benPaid = groupExpense(300, people, { payers: [{ memberId: 'ben', amount: 30000 }] })
  save(group(), group({ name: 'Flat', expenses: [benPaid] }), group({ name: 'Book club', expenses: [] }))
  open('groups')
  expect(screen.getByRole('button', { name: /Baguio trip/ })).toHaveTextContent(/3 people.*₱200.*owed to you/)
  expect(screen.getByRole('button', { name: /Flat/ })).toHaveTextContent(/₱100.*you owe/)
  expect(screen.getByRole('button', { name: /Book club/ })).toHaveTextContent('settled up')
})

test('the first group is made from the empty screen and opens', async () => {
  open('groups')
  expect(screen.getByText(/No groups yet/)).toBeInTheDocument()
  await press('Create a group')
  await screen.findByRole('heading', { name: 'New group' })
  await type('Group name', '  Baguio   trip ')
  await type("Person's name", 'Ben{Enter}')
  await type("Person's name", 'Carla')
  await press('Add')
  await press('Create group')
  await screen.findByRole('heading', { name: 'Baguio trip' })
  expect(stored()).toMatchObject([
    {
      name: 'Baguio trip',
      members: [
        { id: OWNER_ID, name: '', unit: null, left: false },
        { name: 'Ben', unit: null, left: false },
        { name: 'Carla', unit: null, left: false },
      ],
      expenses: [],
      payments: [],
    },
  ])
  expect(location.hash).toBe(`#/group/${stored()[0]!.id}`)
})

test('a name still being typed is added when the group is created', async () => {
  open('group/new')
  await type('Group name', 'Flat')
  await type("Person's name", 'Ben')
  await press('Create group')
  expect(stored()[0]?.members.map((m) => m.name)).toEqual(['', 'Ben'])
})

test('empty and repeated names are explained, and nothing is saved', async () => {
  open('group/new')
  await press('Create group')
  expect(screen.getByText('Give the group a name.')).toBeInTheDocument()
  expect(screen.getByText('Add at least one other person.')).toBeInTheDocument()

  await type('Group name', '   ')
  await press('Add')
  expect(screen.getByText('Type a name first.')).toBeInTheDocument()
  await type("Person's name", 'Ben{Enter}')
  await type("Person's name", '  bEN {Enter}')
  expect(screen.getByText(/already someone called Ben/)).toBeInTheDocument()
  await press('Create group')
  expect(screen.getByText('Give the group a name.')).toBeInTheDocument()
  expect(screen.getByText(/already someone called Ben/)).toBeInTheDocument()
  expect(stored()).toEqual([])
})

test('someone added by mistake can be taken out', async () => {
  open('group/new')
  await type("Person's name", 'Ben{Enter}')
  await press('Remove Ben')
  expect(screen.queryByText('Ben')).not.toBeInTheDocument()
})

test('when a group cannot be saved, nothing typed is lost', async () => {
  open('group/new')
  await type('Group name', 'Flat')
  await type("Person's name", 'Ben')
  failSaves()
  await press('Create group')
  expect(screen.getByText(SAVE_FAILED)).toBeInTheDocument()
  expect(screen.getByLabelText('Group name')).toHaveValue('Flat')
})

test('creating twice quickly makes one group', async () => {
  open('group/new')
  await type('Group name', 'Flat')
  await type("Person's name", 'Ben')
  const button = screen.getByRole('button', { name: 'Create group' })
  act(() => {
    button.click()
    button.click()
  })
  expect(stored()).toHaveLength(1)
})

test('unreadable groups can be downloaded, and are erased only after confirming', async () => {
  localStorage.setItem(GROUPS_KEY, '{"version":1,"groups":"oops"}')
  open('groups')
  expect(screen.getByText(/can't read your groups/)).toBeInTheDocument()
  expect(screen.getByText(/personal expenses are safe/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /group/i, hidden: false })).toBe(
    screen.getByRole('button', { name: 'Groups' }),
  )
  await press('Download the unreadable data')
  const file = vi.mocked(deliverFile).mock.calls[0]![0]
  expect(await file.text()).toBe('{"version":1,"groups":"oops"}')

  await press('Start fresh')
  expect(localStorage.getItem(GROUPS_KEY)).toContain('oops')
  await press('Cancel')
  await press('Start fresh')
  await press('Erase and start fresh')
  expect(screen.getByText(/No groups yet/)).toBeInTheDocument()
  expect(readGroups()).toEqual({ state: 'ok', data: { version: 1, groups: [] } })
  const personal = loadData()
  expect(personal.ok && personal.data.expenses).toHaveLength(1)
})

test('a start-fresh that cannot be saved says so', async () => {
  localStorage.setItem(GROUPS_KEY, 'oops')
  open('groups')
  failSaves()
  await press('Start fresh')
  await press('Erase and start fresh')
  expect(screen.getByText(SAVE_FAILED)).toBeInTheDocument()
})

test('newer groups ask for Trace to be reopened, and are never erased', () => {
  localStorage.setItem(GROUPS_KEY, '{"version":2}')
  open('groups')
  expect(screen.getByText(/newer version of Trace/)).toBeInTheDocument()
  expect(screen.getByText(/personal expenses are safe/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /fresh|Download|Create/ })).not.toBeInTheDocument()
})

test('blocked groups are explained, and are never erased', () => {
  const real = Storage.prototype.getItem
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(function (this: Storage, key) {
    if (key === GROUPS_KEY) throw new Error('blocked')
    return real.call(this, key)
  })
  open('groups')
  expect(screen.getByText(/can't open your groups right now/)).toBeInTheDocument()
  expect(screen.getByText(/personal expenses are safe/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /fresh|Download|Create/ })).not.toBeInTheDocument()
})

test.each(['group/nope', 'group/nope/add', 'group/trip/edit/nope', 'group/trip/oops', 'group', 'groups/x'])(
  'an unknown address, %s, goes to Groups',
  async (route) => {
    save(group({ id: 'trip' }))
    open(route)
    await waitFor(() => expect(location.hash).toBe('#/groups'))
    expect(screen.getByRole('heading', { name: 'Groups' })).toBeInTheDocument()
  },
)

test('a new group cannot be started while groups are unreadable', async () => {
  localStorage.setItem(GROUPS_KEY, 'oops')
  open('group/new')
  await waitFor(() => expect(location.hash).toBe('#/groups'))
})

test('a group shows your balance, everyone else and the newest expense first', () => {
  const people = ['me', 'ben', 'carla']
  save(
    group({
      id: 'trip',
      expenses: [
        groupExpense(300, people, { date: '2026-12-26' }),
        groupExpense(60, people, {
          date: '2026-12-27',
          description: '',
          category: 'transport',
          payers: [{ memberId: 'ben', amount: 6000 }],
        }),
      ],
    }),
  )
  open('group/trip')
  expect(screen.getByRole('heading', { name: 'Baguio trip' })).toBeInTheDocument()
  expect(screen.getByText('You are owed')).toBeInTheDocument()
  expect(screen.getByText('You paid ₱300. Your share is ₱120.')).toBeInTheDocument()
  const balances = within(screen.getByRole('list', { name: 'Balances' })).getAllByRole('listitem')
  expect(balances.map((b) => b.textContent)).toEqual([
    'YouPaid ₱300₱180are owed',
    'BenPaid ₱60₱60owes',
    'CarlaPaid ₱0₱120owes',
  ])
  const expenses = within(screen.getByRole('list', { name: 'Expenses' })).getAllByRole('button')
  expect(expenses[0]).toHaveTextContent(/Transport.*Ben paid.*₱60/)
  expect(expenses[1]).toHaveTextContent(/Dinner.*You paid.*₱300/)
})

test('a couple has one balance, and someone who left is marked', () => {
  save(
    group({
      id: 'trip',
      members: [
        member(OWNER_ID),
        member('ben', { name: 'Ben', unit: 'x' }),
        member('carla', { name: 'Carla', unit: 'x' }),
        member('dana', { name: 'Dana', left: true }),
      ],
      expenses: [groupExpense(400, ['me', 'ben', 'carla', 'dana'])],
    }),
  )
  open('group/trip')
  const list = within(screen.getByRole('list', { name: 'Balances' }))
  expect(list.getByText('Ben & Carla').closest('li')).toHaveTextContent(/Settle together.*₱200.*owe/)
  expect(list.getByText('Dana').closest('li')).toHaveTextContent(/Left the group.*₱100.*owes/)
})

test('a new group says it is settled up and invites a first expense', async () => {
  save(group({ id: 'trip', expenses: [] }))
  open('group/trip')
  expect(screen.getByText("You're settled up")).toBeInTheDocument()
  expect(screen.getByText(/No expenses yet/)).toBeInTheDocument()
  await press('Back')
  await waitFor(() => expect(location.hash).toBe('#/groups'))
})

test('the + button adds to the group being viewed, and to your own expenses elsewhere', async () => {
  save(group({ id: 'trip' }))
  open('groups')
  expect(screen.getByRole('button', { name: 'Add expense' })).toBeInTheDocument()
  await press(/Baguio trip/)
  await press('Add group expense')
  expect(screen.queryByRole('button', { name: 'Add expense' })).not.toBeInTheDocument()
  await screen.findByRole('heading', { name: 'Add to Baguio trip' })
  expect(location.hash).toBe('#/group/trip/add')
})

test('payments in a restored group are part of the balance explained', () => {
  save(group({ id: 'trip', payments: [payment('ben', 'me', 50)] }))
  open('group/trip')
  expect(screen.getByText("You've been paid back ₱50.")).toBeInTheDocument()
  expect(screen.getByText('You are owed').closest('section')).toHaveTextContent('₱150')
})

test('Back on a group returns to where it was opened from', async () => {
  save(group({ id: 'trip' }))
  open('groups')
  const steps = history.length
  await press(/Baguio trip/)
  await screen.findByRole('list', { name: 'Balances' })
  await press('Back')
  await screen.findByRole('heading', { name: 'Groups' })
  // Going forward still leads to the group, so nothing was added after it.
  expect(location.hash).toBe('#/groups')
  expect(history.length).toBeLessThanOrEqual(steps + 1)
  history.forward()
  await screen.findByRole('list', { name: 'Balances' })
})

test('Back goes to Groups when the group was opened directly, even after using its form', async () => {
  save(group({ id: 'trip' }))
  open('group/trip')
  await press('Add group expense')
  await userEvent.click(await screen.findByRole('button', { name: 'Close' }))
  await screen.findByRole('list', { name: 'Balances' })
  const back = vi.spyOn(history, 'back')
  await press('Back')
  await waitFor(() => expect(location.hash).toBe('#/groups'))
  // There may be nothing behind it, or another website.
  expect(back).not.toHaveBeenCalled()
})

test('going back from a group just made skips the form', async () => {
  open('groups')
  await press('Create a group')
  await type('Group name', 'Flat')
  await type("Person's name", 'Ben')
  await press('Create group')
  await screen.findByRole('heading', { name: 'Flat' })
  history.back()
  await screen.findByRole('heading', { name: 'Groups' })
  expect(location.hash).toBe('#/groups')
})

test('Back on a group just made steps back instead of adding a second Groups', async () => {
  open('groups')
  await press('Create a group')
  await type('Group name', 'Flat')
  await type("Person's name", 'Ben')
  await press('Create group')
  await screen.findByRole('heading', { name: 'Flat' })
  const back = vi.spyOn(history, 'back')
  await press('Back')
  await screen.findByRole('heading', { name: 'Groups' })
  expect(back).toHaveBeenCalledTimes(1)
})

test('New group opened directly closes to Groups', async () => {
  open('group/new')
  await press('Close')
  await waitFor(() => expect(location.hash).toBe('#/groups'))
})

test('groups that have just become unreadable are given as the reason', async () => {
  open('group/new')
  await type('Group name', 'Flat')
  await type("Person's name", 'Ben')
  localStorage.setItem(GROUPS_KEY, 'oops')
  await press('Create group')
  expect(screen.getByText("Trace can't read your groups, so this wasn't saved.")).toBeInTheDocument()
})

test('starting fresh keeps the keyboard in place while asking', async () => {
  localStorage.setItem(GROUPS_KEY, 'oops')
  open('groups')
  await press('Start fresh')
  expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus()
  await press('Cancel')
  expect(screen.getByRole('button', { name: 'Start fresh' })).toHaveFocus()
})

test('tapping Back twice goes back once, and Back still works later', async () => {
  save(group({ id: 'trip' }))
  open('groups')
  // Counted, because jsdom drops a second step back that a browser would take.
  const back = vi.spyOn(history, 'back')
  await press(/Baguio trip/)
  const arrow = await screen.findByRole('button', { name: 'Back' })
  fireEvent.click(arrow)
  fireEvent.click(arrow)
  await screen.findByRole('heading', { name: 'Groups' })
  expect(back).toHaveBeenCalledTimes(1)
  // Returning with the phone's own Forward button, then leaving again.
  history.forward()
  await userEvent.click(await screen.findByRole('button', { name: 'Back' }))
  await screen.findByRole('heading', { name: 'Groups' })
  expect(back).toHaveBeenCalledTimes(2)
})

test.each([
  ['go', go],
  ['redirect', redirect],
])('a step back that %s interrupts does not block the next one', async (_, move) => {
  open('home')
  act(() => go('groups'))
  // Never arrives, as when another move takes its place.
  const back = vi.spyOn(history, 'back').mockImplementation(() => {})
  leave()
  act(() => move('history'))
  leave()
  expect(back).toHaveBeenCalledTimes(2)
})

test('opening the screen already shown adds nothing to Back', async () => {
  open('groups')
  const steps = history.length
  await press('Groups')
  expect(history.length).toBe(steps)
  expect(history.state).toBeNull()
})
