import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { App } from '../App'
import { SAVE_FAILED } from '../copy'
import { GROUPS_KEY, readGroups, saveGroups } from '../data/groupStorage'
import { loadData, saveData } from '../data/storage'
import { unitsOf } from '../domain/balances'
import { OWNER_ID, type Group } from '../domain/groups'
import { settleTogether } from '../domain/people'
import { spendingOf } from '../domain/spending'
import { appData, expense, group, groupExpense, member, payment } from '../test-data'
import { baguio } from './baguio'

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 29, 9), toFake: ['Date'] })
  saveData(appData({ name: 'Alex', expenses: [expense('2026-12-01', 5)] }))
})

const save = (...groups: Group[]) => saveGroups({ version: 1, groups })
const stored = () => {
  const result = readGroups()
  return result.state === 'ok' ? result.data.groups : []
}
const members = () => stored()[0]!.members
const units = () => unitsOf(stored()[0]!).map((u) => u.memberIds.join(' '))
const personal = () => {
  const loaded = loadData()
  return loaded.ok ? loaded.data.expenses : []
}
const spending = () =>
  spendingOf(personal(), stored())
    .map((e) => `${e.id} ${e.date} ${e.amount} ${e.category} ${e.note}`)
    .sort()
const open = (route = 'group/trip/people') => {
  history.replaceState(null, '', `#/${route}`)
  render(<App />)
}
const hear = () => act(() => void window.dispatchEvent(new StorageEvent('storage', { key: GROUPS_KEY })))
const changeElsewhere = (...groups: Group[]) => {
  save(...groups)
  hear()
}
const press = async (...names: (string | RegExp)[]) => {
  for (const name of names) await userEvent.click(screen.getByRole('button', { name }))
}
const tick = (name: string | RegExp) => userEvent.click(screen.getByRole('checkbox', { name }))
const dialog = () => screen.getByRole('dialog')
const noDialog = () => expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
const rows = (name: string) =>
  within(screen.getByRole('list', { name }))
    .getAllByRole('listitem')
    .map((row) => row.textContent)
const rename = async (label: string, text: string) => {
  const field = screen.getByRole('textbox', { name: label })
  await userEvent.clear(field)
  await userEvent.type(field, `${text}{Enter}`)
}
const add = (name: string) => userEvent.type(screen.getByLabelText("Person's name"), `${name}{Enter}`)
const failSaves = () =>
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('full')
  })
/** The owner, Ben and Carla share a dinner. Dana and Eli are in nothing. */
const trip = (changes: Partial<Group> = {}) =>
  group({
    id: 'trip',
    members: [
      member(OWNER_ID),
      ...['Ben', 'Carla', 'Dana', 'Eli'].map((name) => member(name.toLowerCase(), { name })),
    ],
    expenses: [groupExpense(300, [OWNER_ID, 'ben', 'carla'], { id: 'dinner' })],
    ...changes,
  })

describe('the page', () => {
  test('opens beside Balances, and Back returns to the group', async () => {
    save(trip())
    open('group/trip')
    await press('Edit group')
    expect(await screen.findByRole('heading', { name: 'Edit group' })).toBeInTheDocument()
    expect(location.hash).toBe('#/group/trip/people')
    await press('Back')
    expect(await screen.findByRole('heading', { name: 'Baguio trip' })).toBeInTheDocument()
  })

  test('opened directly, Back still leads to the group, and + adds to it', async () => {
    save(trip())
    open()
    expect(screen.getByRole('button', { name: 'Add group expense' })).toBeInTheDocument()
    await press('Back')
    await waitFor(() => expect(location.hash).toBe('#/group/trip'))
  })

  test.each([
    ['group/nowhere/people', '#/groups'],
    ['group/trip/people/ben', '#/groups'],
  ])('%s goes to Groups', async (route, to) => {
    save(trip())
    open(route)
    await waitFor(() => expect(location.hash).toBe(to))
  })
})

describe('the group name', () => {
  test('is changed, tidied up, and kept apart from what another tab did', async () => {
    save(trip())
    open()
    await press(/^Group name/)
    await rename('Group name', '   ')
    expect(dialog()).toHaveTextContent('Give the group a name.')
    save(trip({ payments: [payment('ben', 'me', 5)] }))
    await rename('Group name', '  La  Union ')
    noDialog()
    expect(stored()).toMatchObject([{ name: 'La Union', payments: [{ from: 'ben' }] }])
    expect(screen.getByRole('button', { name: /^Group name/ })).toHaveTextContent('La Union')
  })

  test('says when it cannot be saved, keeping what was typed', async () => {
    save(trip())
    open()
    await press(/^Group name/)
    failSaves()
    await rename('Group name', 'Cebu')
    expect(dialog()).toHaveTextContent(SAVE_FAILED)
    expect(screen.getByRole('textbox', { name: 'Group name' })).toHaveValue('Cebu')
  })
})

describe('adding someone', () => {
  test('leaves past expenses alone and includes them in new ones', async () => {
    save(trip())
    open()
    const before = stored()[0]!.expenses
    await add('  Fe ')
    expect(screen.getByLabelText("Person's name")).toHaveValue('')
    expect(members().at(-1)).toMatchObject({ name: 'Fe', unit: null, left: false })
    expect(stored()[0]!.expenses).toEqual(before)
    expect(screen.getByText(/New people share new expenses, never past ones/)).toBeInTheDocument()
    await press('Add group expense', '6', 'Save expense')
    expect(stored()[0]!.expenses.at(-1)!.split).toMatchObject({ memberIds: members().map((m) => m.id) })
  })

  test('checks names like New group does, including people who left and other tabs', async () => {
    save(trip({ members: [...trip().members, member('gino', { name: 'Gino', left: true })] }))
    open()
    await press('Add')
    expect(screen.getByText('Type a name first.')).toBeInTheDocument()
    const input = screen.getByLabelText("Person's name")
    for (const [name, words] of [
      ['ben', /already someone called Ben/],
      ['you', /already in the group/],
      ['GINO', /Gino left the group. Bring them back/],
    ] as const) {
      await userEvent.clear(input)
      await add(name)
      expect(screen.getByText(words)).toBeInTheDocument()
    }
    await userEvent.clear(input)
    const now = stored()[0]!
    save({ ...now, members: [...now.members, member('fe', { name: 'Fe' })] })
    await add('fe')
    expect(screen.getByText(/already someone called Fe/)).toBeInTheDocument()
    expect(members()).toHaveLength(7)
    // Someone else's name is no problem, and both tabs' people stay.
    await userEvent.clear(input)
    await add('Hana')
    expect(members().map((m) => m.name)).toEqual(['', 'Ben', 'Carla', 'Dana', 'Eli', 'Gino', 'Fe', 'Hana'])
  })

  test('keeps someone another tab added a moment ago', async () => {
    save(trip())
    open()
    save({ ...trip(), members: [...trip().members, member('fe', { name: 'Fe' })] })
    await add('Hana')
    expect(members().slice(-2).map((m) => m.name)).toEqual(['Fe', 'Hana'])
  })

  test('drops a name problem once the name is changed', async () => {
    save(trip())
    open()
    await add('Ben')
    expect(screen.getByText(/already someone called Ben/)).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText("Person's name"), 'j')
    expect(screen.queryByText(/already someone called Ben/)).not.toBeInTheDocument()
  })

  test('twice in a row by a double tap adds one person without a complaint', async () => {
    save(trip())
    open()
    await userEvent.type(screen.getByLabelText("Person's name"), 'Fe')
    const button = screen.getByRole('button', { name: 'Add' })
    fireEvent.click(button)
    fireEvent.click(button)
    expect(members()).toHaveLength(6)
    expect(screen.queryByText('Type a name first.')).not.toBeInTheDocument()
  })

  test('says when it cannot be saved, keeping the name', async () => {
    save(trip())
    open()
    failSaves()
    await add('Fe')
    expect(screen.getByText(SAVE_FAILED)).toBeInTheDocument()
    expect(screen.getByLabelText("Person's name")).toHaveValue('Fe')
  })
})

describe('renaming someone', () => {
  test('keeps their id, and refuses a name another tab has just used', async () => {
    save(trip())
    open()
    await press(/^Carla/, /^Name/)
    await rename('Name', 'BEN')
    expect(dialog()).toHaveTextContent('already someone called Ben')
    const now = trip()
    save({ ...now, members: [...now.members, member('fe', { name: 'Fe' })] })
    await rename('Name', 'Fe')
    expect(dialog()).toHaveTextContent('already someone called Fe')
    // Only the capitals of their own name change.
    await rename('Name', 'CARLA')
    noDialog()
    expect(members()[2]).toEqual(member('carla', { name: 'CARLA' }))
    expect(members()).toHaveLength(6)
    expect(screen.getByRole('button', { name: /^CARLA/ })).toHaveFocus()
  })

  test('Cancel and Escape go back a step', async () => {
    save(trip())
    open()
    await press(/^Carla/, /^Name/, 'Cancel')
    expect(screen.getByRole('heading', { name: 'Carla' })).toBeInTheDocument()
    await press(/^Settling together/)
    fireEvent(dialog(), new Event('cancel', { cancelable: true }))
    expect(screen.getByRole('heading', { name: 'Carla' })).toBeInTheDocument()
  })

  test('someone another tab removed is explained', async () => {
    save(trip())
    open()
    await press(/^Eli/, /^Name/)
    const now = trip()
    changeElsewhere({ ...now, members: now.members.slice(0, 4) })
    expect(dialog()).toHaveTextContent('Eli is no longer in it.')
    await press('Close')
    noDialog()
    expect(screen.getByRole('heading', { name: 'People' })).toHaveFocus()
  })
})

describe('settling together', () => {
  test('pairs two people, says what it means first, and separates them again', async () => {
    save(trip())
    open()
    await press(/^Ben/, /^Settling together/)
    expect(dialog()).toHaveTextContent(/balances are added together.*each person still counts/)
    await press('Save')
    expect(dialog()).toHaveTextContent('Choose at least one person.')
    await tick('Carla')
    expect(dialog()).toHaveTextContent('Ben & Carla will settle together, and owe ₱200.')
    await press('Save')
    noDialog()
    expect(units()).toEqual(['me', 'ben carla', 'dana', 'eli'])
    expect(rows('People')).toEqual(['You', 'BenSettles with Carla', 'CarlaSettles with Ben', 'Dana', 'Eli'])

    await press(/^Carla/, /^Settling together/, 'Settle separately')
    expect(dialog()).toHaveTextContent('Ben owes ₱100.')
    expect(dialog()).toHaveTextContent('Carla owes ₱100.')
    await press('Separate')
    expect(members().every((m) => m.unit === null)).toBe(true)
  })

  test('joining one of a couple names and joins both', async () => {
    save(settleTogether(trip(), ['ben', 'carla'], 'x'))
    open()
    await press(/^Dana/, /^Settling together/)
    await tick(/^Ben & Carla/)
    expect(dialog()).toHaveTextContent('Ben, Carla & Dana will settle together')
    await press('Save')
    expect(units()).toEqual(['me', 'ben carla dana', 'eli'])
  })

  test('includes you, who cannot be renamed or removed', async () => {
    save(trip())
    open()
    await press(/^You/)
    expect(dialog()).toHaveTextContent("You can't be removed, because")
    expect(within(dialog()).queryByRole('button', { name: /^(Name|Remove)/ })).not.toBeInTheDocument()
    await press(/^Settling together/)
    expect(screen.getByRole('heading', { name: 'Who do you settle with?' })).toBeInTheDocument()
    await tick('Ben')
    expect(dialog()).toHaveTextContent('You & Ben will settle together, and are owed ₱100.')
    await press('Save')
    expect(rows('People').slice(0, 2)).toEqual(['YouYou settle with Ben', 'BenSettles with you'])
  })

  test('keeps a pair another tab made, but asks again when that changes who is joined', async () => {
    save(trip())
    open()
    await press(/^Dana/, /^Settling together/)
    await tick('Ben')
    save(settleTogether(trip(), ['ben', 'carla'], 'x'))
    await press('Save')
    expect(dialog()).toHaveTextContent('The group has just changed.')
    expect(units()).toEqual(['me', 'ben carla', 'dana', 'eli'])
    await press('Cancel', /^Settling together/)
    await tick('Eli')
    await press('Save')
    expect(units()).toEqual(['me', 'ben carla', 'dana eli'])
  })

  test('offers no Save when there is nobody left to join', async () => {
    save(settleTogether(trip(), trip().members.map((m) => m.id), 'x'))
    open()
    await press(/^Ben/, /^Settling together/)
    expect(dialog()).toHaveTextContent('That is everyone in the group.')
    expect(within(dialog()).queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Back' }))
    expect(screen.getByRole('heading', { name: 'Ben' })).toBeInTheDocument()
  })

  test('separating asks again when another tab has added someone to the couple', async () => {
    const pair = settleTogether(trip(), ['ben', 'carla'], 'x')
    save(pair)
    open()
    await press(/^Ben/, /^Settling together/, 'Settle separately')
    save(settleTogether(pair, ['ben', 'dana'], 'y'))
    await press('Separate')
    expect(dialog()).toHaveTextContent('The group has just changed.')
    expect(dialog()).toHaveTextContent('Carla & Dana owe ₱100 together.')
    await press('Separate')
    expect(units()).toEqual(['me', 'ben', 'carla dana', 'eli'])
  })

  test('says when it cannot be saved', async () => {
    save(trip())
    open()
    await press(/^Dana/, /^Settling together/)
    await tick('Ben')
    failSaves()
    await press('Save')
    expect(dialog()).toHaveTextContent(SAVE_FAILED)
  })
})

describe('removing someone', () => {
  test('in no expense or payment takes them out, with Undo', async () => {
    const before = settleTogether(trip(), ['dana', 'eli'], 'x')
    save(before)
    open()
    await press(/^Dana/, 'Remove from group')
    noDialog()
    expect(members().map((m) => m.id)).toEqual(['me', 'ben', 'carla', 'eli'])
    expect(members().every((m) => m.unit === null)).toBe(true)
    expect(screen.getByText('Dana removed')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'People' })).toHaveFocus()
    await press('Undo')
    expect(stored()).toEqual([before])
  })

  test('Undo keeps everything done since', async () => {
    save(trip())
    open()
    await press(/^Dana/, 'Remove from group')
    await add('Fe')
    save({ ...stored()[0]!, name: 'Cebu', payments: [payment('ben', 'me', 5)] })
    await press('Undo')
    expect(members().map((m) => m.name)).toEqual(['', 'Ben', 'Carla', 'Dana', 'Eli', 'Fe'])
    expect(stored()[0]).toMatchObject({ name: 'Cebu', payments: [{ from: 'ben' }] })
  })

  test('Undo keeps names apart, and never brings back a deleted group', async () => {
    save(trip())
    open()
    await press(/^Dana/, 'Remove from group')
    await add('Dana')
    await press('Undo')
    expect(screen.getByText(/Dana can't come back while someone else has the same name/)).toBeInTheDocument()
    expect(members().filter((m) => m.name === 'Dana')).toHaveLength(1)
    save()
    await press('Undo')
    expect(stored()).toEqual([])
  })

  test('with history is warned about first, then kept as left, and can come back', async () => {
    save(trip({ payments: [payment('ben', 'me', 40)] }))
    open()
    const before = stored()[0]!
    await press(/^Ben/, 'Remove from group')
    expect(dialog()).toHaveTextContent('Ben is in 1 expense and 1 payment. Ben still owes ₱60.')
    expect(dialog()).toHaveTextContent('must still be settled')
    expect(stored()).toEqual([before])
    await press('Mark as left')
    expect(stored()).toEqual([
      { ...before, members: before.members.map((m) => (m.id === 'ben' ? { ...m, left: true } : m)) },
    ])
    expect(rows('People')).toEqual(['You', 'Carla', 'Dana', 'Eli'])
    expect(rows('Left the group')).toEqual(['BenStill owes ₱60'])

    await press(/^Ben/)
    expect(dialog()).toHaveTextContent("Ben left the group and isn't in new expenses. Ben still owes ₱60.")
    expect(screen.queryByRole('button', { name: 'Remove from group' })).not.toBeInTheDocument()
    await press('Bring back')
    expect(stored()).toEqual([before])
    expect(screen.queryByRole('list', { name: 'Left the group' })).not.toBeInTheDocument()
  })

  test('who has just gained an expense in another tab marks them as left instead', async () => {
    save(trip())
    open()
    await press(/^Dana/)
    save(trip({ expenses: [groupExpense(50, ['dana'])] }))
    await press('Remove from group')
    expect(members()[3]).toEqual(member('dana', { name: 'Dana', left: true }))
    expect(screen.getByText('Dana is in an expense or payment now, so was marked as left')).toBeInTheDocument()
  })

  test('says when it cannot be saved', async () => {
    save(trip())
    open()
    await press(/^Dana/)
    failSaves()
    await press('Remove from group')
    expect(dialog()).toHaveTextContent(SAVE_FAILED)
    await press('Close', /^Ben/, 'Remove from group', 'Mark as left')
    expect(dialog()).toHaveTextContent(SAVE_FAILED)
  })

  test('everyone else can have left, and every screen still works', async () => {
    const gone = trip()
    save({ ...gone, members: gone.members.map((m) => (m.id === OWNER_ID ? m : { ...m, left: true })) })
    open()
    expect(rows('People')).toEqual(['You'])
    await press('Back')
    expect(await screen.findByText('1 person')).toBeInTheDocument()
    await press('Add group expense')
    expect(await screen.findByRole('button', { name: /^Split/ })).toHaveTextContent('Only you')
    await press('8', /^Split/)
    await userEvent.click(screen.getByRole('radio', { name: 'Item by item' }))
    await press('Add item')
    expect(screen.getAllByRole('checkbox')).toHaveLength(1)
    await press('Cancel', 'Cancel', /^Paid by/, 'Cancel', 'Save expense')
    expect(stored()[0]!.expenses.at(-1)!.split).toEqual({ kind: 'equal', memberIds: ['me'] })
  })
})

describe('deleting the group', () => {
  const start = async (saved: Group = baguio()) => {
    save(saved, group({ id: 'flat', name: 'Flat', expenses: [] }))
    open()
    await press('Delete group')
  }
  const confirm = () => userEvent.click(within(dialog()).getByRole('button', { name: 'Delete group' }))

  test('says what goes, and keeps your share as ordinary expenses unless told otherwise', async () => {
    await start(baguio({ payments: [payment('carla', 'ben', 100)] }))
    expect(dialog()).toHaveTextContent('This deletes 3 expenses and 1 payment from your phone.')
    expect(dialog()).toHaveTextContent('₱1,933.33 is still unpaid.')
    expect(screen.getByRole('radio', { name: /^Keep ₱733.34 in your spending/ })).toBeChecked()
    const before = spending()
    await confirm()
    await waitFor(() => expect(location.hash).toBe('#/groups'))
    expect(stored().map((g) => g.id)).toEqual(['flat'])
    expect(spending()).toEqual(before)

    await press('History')
    await userEvent.click(await screen.findByRole('button', { name: /Dinner at the market.*Food/ }))
    expect(await screen.findByRole('heading', { name: 'Edit expense' })).toBeInTheDocument()
  })

  test.each([
    ['kept', /^Keep/],
    ['removed', /^Remove/],
  ])('Undo restores everything after the share was %s', async (_, choice) => {
    const saved = baguio({ payments: [payment('carla', 'ben', 100)] })
    await start(saved)
    const before = spending()
    const groups = stored()
    await userEvent.click(screen.getByRole('radio', { name: choice }))
    await confirm()
    if (_ === 'removed') expect(spending()).toHaveLength(1)
    await screen.findByRole('heading', { name: 'Groups' })
    await press('Undo')
    expect(spending()).toEqual(before)
    expect(personal()).toHaveLength(1)
    expect(stored()).toHaveLength(2)
    expect(stored().find((g) => g.id === 'trip')).toEqual(groups[0])
    // Back in its own place in the list.
    expect(rows('Your groups')[0]).toMatch(/^Baguio trip/)
  })

  test('Undo brings back what was deleted, even if this screen had not shown it yet', async () => {
    const saved = trip()
    await start(saved)
    const renamed = { ...saved, name: 'Cebu' }
    save(renamed)
    await confirm()
    await screen.findByRole('heading', { name: 'Groups' })
    await press('Undo')
    expect(stored()).toEqual([renamed])
  })

  test('Undo that cannot be saved says so, and works once it can', async () => {
    const saved = trip()
    await start(saved)
    await confirm()
    await screen.findByRole('heading', { name: 'Groups' })
    const full = failSaves()
    await press('Undo')
    expect(screen.getByText(SAVE_FAILED)).toBeInTheDocument()
    full.mockRestore()
    await press('Undo')
    expect(stored().find((g) => g.id === 'trip')).toEqual(saved)
  })

  test('Undo leaves the group alone once another tab has brought it back', async () => {
    const saved = trip()
    await start(saved)
    await confirm()
    await screen.findByRole('heading', { name: 'Groups' })
    const newer = { ...saved, name: 'Cebu' }
    save(newer)
    await press('Undo')
    expect(screen.queryByText(SAVE_FAILED)).not.toBeInTheDocument()
    expect(stored()).toEqual([newer])
  })

  test('continues from the Groups title', async () => {
    await start()
    await confirm()
    expect(await screen.findByRole('heading', { name: 'Groups' })).toHaveFocus()
  })

  test('without a share or anything in it asks nothing more', async () => {
    await start(trip({ expenses: [] }))
    expect(dialog()).toHaveTextContent('This group has no expenses or payments.')
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
    await press('Cancel')
    expect(stored()).toHaveLength(2)
  })

  test('shows the new numbers first when another tab has just changed them', async () => {
    await start(trip())
    save(trip({ expenses: [...trip().expenses, groupExpense(90, [OWNER_ID])] }))
    await confirm()
    expect(stored()).toHaveLength(1)
    expect(dialog()).toHaveTextContent('The group has just changed.')
    expect(dialog()).toHaveTextContent('2 expenses')
    expect(screen.getByRole('radio', { name: /^Keep ₱190/ })).toBeChecked()
    await confirm()
    expect(stored()).toEqual([])
  })

  test('says when it cannot be saved, and changes nothing', async () => {
    await start()
    const before = [stored(), personal()]
    failSaves()
    await confirm()
    expect(dialog()).toHaveTextContent(SAVE_FAILED)
    expect([stored(), personal()]).toEqual(before)
  })

  test('that another tab has already deleted offers no Undo', async () => {
    await start()
    save()
    await confirm()
    expect(await screen.findByText('This group was already deleted')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument()
  })
})

test('a couple with someone who left says so among the balances', () => {
  const paired = settleTogether(trip(), ['ben', 'carla'], 'x')
  save({ ...paired, members: paired.members.map((m) => (m.id === 'carla' ? { ...m, left: true } : m)) })
  open('group/trip')
  expect(screen.getByRole('button', { name: /^Ben & Carla/ })).toHaveTextContent('Settle together. Carla left the group')
})
