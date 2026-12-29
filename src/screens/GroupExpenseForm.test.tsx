import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { App } from '../App'
import { SAVE_FAILED } from '../copy'
import { GROUPS_KEY, readGroups, saveGroups } from '../data/groupStorage'
import { saveData } from '../data/storage'
import type { Group, GroupExpense } from '../domain/groups'
import { appData, group, groupExpense, member } from '../test-data'

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 28, 9), toFake: ['Date'] })
  saveData(appData())
})

const EVERYONE = ['me', 'ben', 'carla']
const save = (...groups: Group[]) => saveGroups({ version: 1, groups })
const stored = () => {
  const result = readGroups()
  return result.state === 'ok' ? result.data.groups : []
}
const expenses = () => stored()[0]?.expenses ?? []
const press = async (...names: (string | RegExp)[]) => {
  for (const name of names) await userEvent.click(screen.getByRole('button', { name }))
}
/** Opens the group first, so closing the form has somewhere to go back to. */
const open = async (changes: Partial<Group> = {}) => {
  save(group({ id: 'trip', expenses: [], ...changes }))
  history.replaceState(null, '', '#/group/trip')
  render(<App />)
}
const openAdd = async (changes: Partial<Group> = {}) => {
  await open(changes)
  await press('Add group expense')
  await screen.findByRole('heading', { name: 'Add to Baguio trip' })
}
const openEdit = async (saved: GroupExpense, changes: Partial<Group> = {}) => {
  await open({ expenses: [saved], ...changes })
  await userEvent.click(within(screen.getByRole('list', { name: 'Expenses' })).getByRole('button'))
  await screen.findByRole('heading', { name: 'Edit group expense' })
}
const backOnGroup = () => screen.findByRole('list', { name: 'Balances' })
const changeElsewhere = (edit: (groups: Group[]) => Group[]) => {
  save(...edit(stored()))
  act(() => void window.dispatchEvent(new StorageEvent('storage', { key: GROUPS_KEY })))
}

test('an amount, a description and Save are enough', async () => {
  await openAdd()
  await press('1', '0', '0')
  await userEvent.type(screen.getByLabelText('What for'), ' Strawberries ')
  expect(screen.getByText(/₱33.34 for 1 person, ₱33.33 for 2 people\. Your spending goes up by ₱33.34\./)).toBeInTheDocument()
  await press('Save expense')
  expect(expenses()).toMatchObject([
    {
      description: 'Strawberries',
      amount: 10000,
      date: '2026-12-28',
      category: 'food',
      payers: [{ memberId: 'me', amount: 10000 }],
      split: { kind: 'equal', memberIds: EVERYONE },
    },
  ])
  await backOnGroup()
  expect(screen.getByRole('button', { name: /Strawberries/ })).toBeInTheDocument()
})

test('an empty description shows the category, which starts as the last one used', async () => {
  await openAdd({ expenses: [groupExpense(10, EVERYONE, { category: 'transport' })] })
  await press('9', 'Save expense')
  await backOnGroup()
  expect(expenses()[1]).toMatchObject({ description: '', category: 'transport' })
  expect(screen.getByRole('button', { name: /^Transport/ })).toBeInTheDocument()
})

test('people who left are not asked to share', async () => {
  await openAdd({
    members: [member('me'), member('ben', { name: 'Ben' }), member('carla', { name: 'Carla', left: true })],
  })
  await press('9', /^Split/)
  expect(screen.queryByRole('checkbox', { name: /Carla/ })).not.toBeInTheDocument()
  await press('Done', 'Save expense')
  expect(expenses()[0]?.split).toEqual({ kind: 'equal', memberIds: ['me', 'ben'] })
})

test('the payer, the people sharing, the category and the date can be changed', async () => {
  await openAdd()
  await press('9', '0', /^Paid by/)
  await press(/^Ben/)
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  await press(/^Split/)
  await userEvent.click(screen.getByRole('checkbox', { name: 'You' }))
  await press('Done')
  expect(screen.getByText('₱45 each. Nothing is added to your spending.')).toBeInTheDocument()
  await press(/^Category/)
  await press(/^Fun/)
  fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-12-20' } })
  await press('Save expense')
  expect(expenses()).toMatchObject([
    {
      amount: 9000,
      date: '2026-12-20',
      category: 'fun',
      payers: [{ memberId: 'ben', amount: 9000 }],
      split: { kind: 'equal', memberIds: ['ben', 'carla'] },
    },
  ])
})

test('a split needs at least one person, and closing it changes nothing', async () => {
  await openAdd()
  await press(/^Split/)
  for (const box of screen.getAllByRole('checkbox')) await userEvent.click(box)
  await press('Done')
  expect(screen.getByText('Choose at least one person.')).toBeInTheDocument()
  await press('Cancel')
  expect(screen.getByRole('button', { name: /^Split/ })).toHaveTextContent('Equally, all 3')
})

test('typing numbers while choosing people leaves the amount alone', async () => {
  await openAdd()
  await userEvent.keyboard('12')
  await press(/^Split/)
  await userEvent.keyboard('5')
  await press('Cancel')
  expect(screen.getByText('₱12')).toBeInTheDocument()
})

test('a missing amount and a future date are explained', async () => {
  await openAdd()
  fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-12-29' } })
  await press('Save expense')
  expect(screen.getByText('Enter an amount.')).toBeInTheDocument()
  expect(screen.getByText('Choose today or an earlier date.')).toBeInTheDocument()
  expect(expenses()).toEqual([])
})

test('when saving fails, nothing typed is lost', async () => {
  await openAdd()
  await press('5')
  await userEvent.type(screen.getByLabelText('What for'), 'Bus')
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('full')
  })
  await press('Save expense')
  expect(screen.getByText(SAVE_FAILED)).toBeInTheDocument()
  expect(screen.getByText('₱5')).toBeInTheDocument()
  expect(screen.getByLabelText('What for')).toHaveValue('Bus')
})

describe('tapping a button twice', () => {
  /** Opens Groups, then the group, then the form, so going back twice would show. */
  const through = async (button: RegExp | string, saved: GroupExpense[] = []) => {
    save(group({ id: 'trip', expenses: saved }))
    history.replaceState(null, '', '#/groups')
    render(<App />)
    await press(/Baguio trip/)
    await backOnGroup()
    await press(button)
    await screen.findByRole('button', { name: 'Close' })
  }
  const twice = async (name: string) => {
    const writes = vi.spyOn(Storage.prototype, 'setItem')
    // Counted, because jsdom drops a second step back that a browser would take.
    const back = vi.spyOn(history, 'back')
    const button = screen.getByRole('button', { name })
    fireEvent.click(button)
    fireEvent.click(button)
    await backOnGroup()
    expect(back).toHaveBeenCalledTimes(1)
    expect(location.hash).toBe('#/group/trip')
    return writes.mock.calls.filter(([key]) => key === GROUPS_KEY).length
  }

  test('Close goes back one screen', async () => {
    await through('Add group expense')
    expect(await twice('Close')).toBe(0)
  })

  test('Save adds one expense, saves once and goes back one screen', async () => {
    await through('Add group expense')
    await press('5')
    expect(await twice('Save expense')).toBe(1)
    expect(expenses()).toHaveLength(1)
  })

  test('Delete deletes once and goes back one screen', async () => {
    await through(/Dinner/, [groupExpense(300, EVERYONE)])
    expect(await twice('Delete expense')).toBe(1)
    expect(expenses()).toEqual([])
  })
})

test('editing changes only what was changed', async () => {
  const dinner = groupExpense(300, ['me', 'ben'], { payers: [{ memberId: 'ben', amount: 30000 }] })
  await openEdit(dinner)
  expect(screen.getByText('₱300')).toBeInTheDocument()
  expect(screen.getByLabelText('What for')).toHaveValue('Dinner')
  await press('Delete last digit', 'Save changes')
  expect(expenses()).toEqual([{ ...dinner, amount: 3000, payers: [{ memberId: 'ben', amount: 3000 }] }])
})

test('an edit keeps what another tab changed meanwhile', async () => {
  const dinner = groupExpense(300, EVERYONE)
  await openEdit(dinner)
  await userEvent.type(screen.getByLabelText('What for'), ' out')
  const lunch = groupExpense(90, EVERYONE)
  // Written without telling this tab, so only what is stored can be right.
  save({ ...stored()[0]!, name: 'La Union', expenses: [{ ...dinner, category: 'fun' }, lunch] })
  await press('Save changes')
  expect(stored()[0]).toMatchObject({
    name: 'La Union',
    expenses: [{ ...dinner, description: 'Dinner out', category: 'fun' }, lunch],
  })
})

test('a group deleted in another tab does not lose the expense being typed', async () => {
  await openAdd()
  await press('5')
  changeElsewhere(() => [])
  expect(screen.getByText('₱5')).toBeInTheDocument()
  await press('Save expense')
  expect(expenses()).toMatchObject([{ amount: 500 }])
})

test('several payers and exact amounts stay as they are', async () => {
  const feast = groupExpense(1000, [], {
    description: 'Feast',
    payers: [
      { memberId: 'me', amount: 60000 },
      { memberId: 'ben', amount: 40000 },
    ],
    split: {
      kind: 'exact',
      parts: [
        { memberId: 'me', amount: 70000 },
        { memberId: 'carla', amount: 30000 },
      ],
    },
  })
  await openEdit(feast)
  expect(screen.getByRole('button', { name: /^Paid by/ })).toHaveTextContent('You and Ben')
  expect(screen.getByRole('button', { name: /^Split/ })).toHaveTextContent('By exact amounts')
  await userEvent.type(screen.getByLabelText('What for'), '!')
  await press('Save changes')
  expect(expenses()).toEqual([{ ...feast, description: 'Feast!' }])
})

test('an amount that no longer fits several payers is explained, not changed', async () => {
  const feast = groupExpense(1000, EVERYONE, {
    payers: [
      { memberId: 'me', amount: 60000 },
      { memberId: 'ben', amount: 40000 },
    ],
  })
  await openEdit(feast)
  await press('Delete last digit', 'Save changes')
  expect(screen.getByText(/payers add up to ₱1,000/)).toBeInTheDocument()
  expect(expenses()).toEqual([feast])
  await press(/^Paid by/)
  await press(/^You/)
  await press('Save changes')
  expect(expenses()).toMatchObject([{ amount: 10000, payers: [{ memberId: 'me', amount: 10000 }] }])
})

test('an item-by-item split changes only when an equal one is chosen', async () => {
  const receipt = groupExpense(100, [], {
    split: {
      kind: 'items',
      items: [
        { id: 'i1', name: 'Soup', amount: 6000, memberIds: ['me'] },
        { id: 'i2', name: 'Rice', amount: 4000, memberIds: ['ben'] },
      ],
    },
  })
  await openEdit(receipt)
  await press(/^Split/)
  expect(screen.getByRole('radio', { name: 'Item by item' })).toBeChecked()
  await press('Cancel', 'Save changes')
  expect(expenses()).toEqual([receipt])
  await backOnGroup()
  await userEvent.click(within(screen.getByRole('list', { name: 'Expenses' })).getByRole('button'))
  await screen.findByRole('heading', { name: 'Edit group expense' })
  await press(/^Split/)
  await userEvent.click(screen.getByRole('radio', { name: 'Equally' }))
  await press('Done', 'Save changes')
  expect(expenses()[0]?.split).toEqual({ kind: 'equal', memberIds: ['me', 'ben'] })
})

test('deleting can be undone', async () => {
  const dinner = groupExpense(300, EVERYONE)
  await openEdit(dinner)
  await press('Delete expense')
  await backOnGroup()
  expect(expenses()).toEqual([])
  expect(screen.getByText('Expense deleted')).toBeInTheDocument()
  await press('Undo')
  expect(expenses()).toEqual([dinner])
  expect(screen.queryByText('Expense deleted')).not.toBeInTheDocument()
})

test('a delete or an undo that cannot be saved says so', async () => {
  const dinner = groupExpense(300, EVERYONE)
  await openEdit(dinner)
  const full = () =>
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full')
    })
  const disk = full()
  await press('Delete expense')
  expect(screen.getByText(SAVE_FAILED)).toBeInTheDocument()
  expect(expenses()).toEqual([dinner])
  disk.mockRestore()
  await press('Delete expense')
  await backOnGroup()
  full()
  await press('Undo')
  await waitFor(() => expect(screen.getByText(SAVE_FAILED)).toBeInTheDocument())
})

test('a form opened directly closes to its group', async () => {
  save(group({ id: 'trip' }))
  history.replaceState(null, '', '#/group/trip/add')
  render(<App />)
  await press('Close')
  await waitFor(() => expect(location.hash).toBe('#/group/trip'))
})

test('an amount left alone is the stored one, not the one on screen', async () => {
  const dinner = groupExpense(300, EVERYONE)
  await openEdit(dinner)
  await userEvent.type(screen.getByLabelText('What for'), '!')
  save({ ...stored()[0]!, expenses: [groupExpense(400, EVERYONE, { id: dinner.id })] })
  await press('Save changes')
  expect(expenses()).toMatchObject([
    { description: 'Dinner!', amount: 40000, payers: [{ memberId: 'me', amount: 40000 }] },
  ])
})

test('Undo brings back what another tab had saved, not what was on screen', async () => {
  const dinner = groupExpense(300, EVERYONE)
  await openEdit(dinner)
  const changed = { ...dinner, description: 'Late dinner' }
  save({ ...stored()[0]!, expenses: [changed] })
  await press('Delete expense')
  await backOnGroup()
  await press('Undo')
  expect(expenses()).toEqual([changed])
})

test('Undo leaves an expense alone once another tab has brought it back', async () => {
  const dinner = groupExpense(300, EVERYONE)
  await openEdit(dinner)
  await press('Delete expense')
  await backOnGroup()
  const changed = { ...dinner, description: 'Late dinner' }
  save({ ...stored()[0]!, expenses: [changed] })
  await press('Undo')
  expect(expenses()).toEqual([changed])
  expect(screen.queryByText('Expense deleted')).not.toBeInTheDocument()
  expect(screen.queryByText(SAVE_FAILED)).not.toBeInTheDocument()
})

test('groups that have just become unreadable are given as the reason', async () => {
  await openAdd()
  await press('5')
  localStorage.setItem(GROUPS_KEY, 'oops')
  await press('Save expense')
  expect(screen.getByText("Trace can't read your groups, so this wasn't saved.")).toBeInTheDocument()
  expect(localStorage.getItem(GROUPS_KEY)).toBe('oops')
})

test.each([/^Paid by/, /^Split/, /^Category/])(
  'closing the %s choices returns to the button that opened them',
  async (name) => {
    await openAdd()
    await press(name)
    await press('Cancel')
    expect(screen.getByRole('button', { name })).toHaveFocus()
  },
)

test('making a choice returns to the button that opened it', async () => {
  await openAdd()
  await press(/^Paid by/)
  await press(/^Ben/)
  expect(screen.getByRole('button', { name: /^Paid by/ })).toHaveFocus()
})
