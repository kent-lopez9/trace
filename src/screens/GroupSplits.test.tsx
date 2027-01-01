import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { App } from '../App'
import { GROUPS_KEY, readGroups, saveGroups } from '../data/groupStorage'
import { saveData } from '../data/storage'
import type { Group, GroupExpense, Item, Part, Split } from '../domain/groups'
import { appData, group, groupExpense, member } from '../test-data'

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 28, 9), toFake: ['Date'] })
  saveData(appData())
})

const EVERYONE = ['me', 'ben', 'carla']
const stored = () => {
  const result = readGroups()
  return result.state === 'ok' ? result.data.groups[0]! : null!
}
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const press = async (...names: (string | RegExp)[]) => {
  for (const name of names) await userEvent.click(button(name))
}
const kind = (name: string) => userEvent.click(screen.getByRole('radio', { name }))
const field = (name: string | RegExp) => screen.getByRole('textbox', { name })
const fill = async (name: string | RegExp, text: string) => {
  await userEvent.clear(field(name))
  if (text) await userEvent.type(field(name), text)
}
const tick = (name: string | RegExp) => userEvent.click(screen.getByRole('checkbox', { name }))
const dialog = () => screen.getByRole('dialog')
const noDialog = () => expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

const open = async (saved: GroupExpense | null, changes: Partial<Group> = {}) => {
  saveGroups({ version: 1, groups: [group({ id: 'trip', expenses: saved ? [saved] : [], ...changes })] })
  history.replaceState(null, '', '#/group/trip')
  render(<App />)
  if (saved) {
    await userEvent.click(within(screen.getByRole('list', { name: 'Expenses' })).getByRole('button'))
  } else await press('Add group expense')
  await screen.findByRole('button', { name: 'Close' })
}
const parts = (amounts: Record<string, number>): Part[] =>
  Object.entries(amounts).map(([memberId, amount]) => ({ memberId, amount }))
const item = (id: string, name: string, amount: number, ...memberIds: string[]): Item => ({
  id,
  name,
  amount,
  memberIds,
})
const withLeft = [
  member('me'),
  member('ben', { name: 'Ben' }),
  member('carla', { name: 'Carla', left: true }),
]

describe('several payers', () => {
  test('are saved with what each one paid', async () => {
    await open(null)
    await press('9', '0', '0', /^Paid by/, 'Several people')
    expect(screen.getByRole('heading', { name: 'How much did each pay?' })).toHaveFocus()
    await fill('Amount for You', '500')
    expect(dialog()).toHaveTextContent('₱400 of the ₱900 bill is still missing.')
    await fill('Amount for Carla', '450.50')
    expect(dialog()).toHaveTextContent('₱50.50 over the ₱900 bill.')
    await fill('Amount for Carla', '400')
    expect(dialog()).toHaveTextContent('Adds up to the ₱900 bill.')
    await press('Done')
    noDialog()
    expect(button(/^Paid by/)).toHaveTextContent('You and Carla')
    expect(button(/^Paid by/)).toHaveFocus()
    await press('Save expense')
    expect(stored().expenses).toMatchObject([
      { amount: 90000, payers: parts({ me: 50000, carla: 40000 }) },
    ])
  })

  test('need an amount from someone, and bad amounts are explained beside the person', async () => {
    await open(null)
    await press(/^Paid by/, 'Several people', 'Done')
    expect(dialog()).toHaveTextContent('Type an amount for at least one person.')
    await fill('Amount for Ben', '1.234')
    expect(field('Amount for Ben')).toHaveAccessibleDescription(/two decimals/)
    await press('Done')
    expect(dialog()).toHaveTextContent('Check the amount for Ben.')
    expect(field('Amount for Ben')).toHaveFocus()
  })

  test('that no longer match a changed bill say by how much, and stay as typed', async () => {
    await open(null)
    await press('9', '0', /^Paid by/, 'Several people')
    await fill('Amount for You', '50')
    await fill('Amount for Ben', '40')
    await press('Done', '0', 'Save expense')
    const missing = 'The payers add up to ₱90, so ₱810 is missing. Change Paid by or the amount.'
    expect(screen.getByText(missing)).toBeInTheDocument()
    expect(stored().expenses).toEqual([])
    // The message follows the amount, so it is never out of date.
    await press('Delete last digit', 'Delete last digit')
    expect(screen.getByText(/which is ₱81 over/)).toBeInTheDocument()
    await press('0')
    expect(screen.queryByText(/Change Paid by/)).not.toBeInTheDocument()
    await press(/^Paid by/, /^Several people/)
    expect(field('Amount for You')).toHaveValue('50')
    await press('Cancel', 'Save expense')
    expect(stored().expenses[0]?.payers).toEqual(parts({ me: 5000, ben: 4000 }))
  })

  test('with only one amount for the whole bill become one payer who follows the total', async () => {
    await open(null)
    await press('9', /^Paid by/, 'Several people')
    await fill('Amount for Ben', '9')
    await press('Done', '0', 'Save expense')
    expect(stored().expenses).toMatchObject([{ payers: parts({ ben: 9000 }) }])
  })

  test('can be typed before the bill amount, which Save then checks', async () => {
    await open(null)
    await press(/^Paid by/, 'Several people')
    await fill('Amount for You', '5')
    await fill('Amount for Ben', '4')
    expect(dialog()).toHaveTextContent("The bill amount isn't typed yet.")
    await press('Done', 'Save expense')
    expect(screen.getByText('Enter an amount.')).toBeInTheDocument()
    await press('9', 'Save expense')
    expect(stored().expenses[0]?.payers).toEqual(parts({ me: 500, ben: 400 }))
  })
})

describe('exact amounts', () => {
  test('are saved, leaving out anyone blank', async () => {
    await open(null)
    await press('9', '0', /^Split/)
    await kind('Exact amounts')
    await fill('Amount for You', '20')
    expect(dialog()).toHaveTextContent('₱70 of the ₱90 bill is still missing.')
    await fill('Amount for Ben', '70')
    await press('Done')
    expect(button(/^Split/)).toHaveTextContent('By exact amounts')
    expect(screen.getByText('₱70 for 1 person, ₱20 for 1 person. Your spending goes up by ₱20.')).toBeInTheDocument()
    await press('Save expense')
    expect(stored().expenses[0]?.split).toEqual({ kind: 'exact', parts: parts({ me: 2000, ben: 7000 }) })
  })

  test('that do not match are kept, explained and not saved', async () => {
    await open(null)
    await press('9', '0', /^Split/)
    await kind('Exact amounts')
    await fill('Amount for Ben', '100')
    expect(dialog()).toHaveTextContent('₱10 over the ₱90 bill.')
    await press('Done')
    const over = 'The exact amounts add up to ₱100, which is ₱10 over. Change Split or the amount.'
    expect(screen.getByText(over)).toBeInTheDocument()
    await press('Save expense')
    expect(screen.getAllByText(over)).toHaveLength(1)
    expect(stored().expenses).toEqual([])
  })
})

describe('shares', () => {
  test('are set with buttons or by typing, showing what each person pays', async () => {
    await open(null)
    await press('1', '0', '0', /^Split/)
    await kind('Shares')
    expect(field('Shares for Ben')).toHaveValue('1')
    await press('One share more for Ben', 'One share less for Carla')
    expect(button('One share less for Carla')).toBeDisabled()
    expect(dialog()).toHaveTextContent('Not sharing')
    expect(dialog()).toHaveTextContent('₱66.66')
    await fill('Shares for You', '2')
    expect(dialog()).toHaveTextContent('4 shares in total.')
    expect(within(dialog()).getAllByText('₱50')).toHaveLength(2)
    await press('Done')
    expect(button(/^Split/)).toHaveTextContent('By shares')
    await press('Save expense')
    expect(stored().expenses[0]?.split).toEqual({
      kind: 'shares',
      weights: [{ memberId: 'me', shares: 2 }, { memberId: 'ben', shares: 2 }],
    })
  })

  test('outside 0 to 99 are explained beside the person', async () => {
    await open(null)
    await press('9', /^Split/)
    await kind('Shares')
    await fill('Shares for Ben', '99')
    expect(button('One share more for Ben')).toBeDisabled()
    await fill('Shares for Ben', '1.5')
    expect(field('Shares for Ben')).toHaveAccessibleDescription('Use a whole number from 0 to 99.')
    await press('Done')
    expect(dialog()).toHaveTextContent('Check the shares for Ben.')
  })
})

describe('item by item', () => {
  const addItem = async (name: string, amount: string, ...without: string[]) => {
    await press('Add item')
    if (name) await fill('Name (optional)', name)
    await fill('Amount', amount)
    for (const person of without) await tick(person)
    await press('Save item')
  }

  test('items are added, edited and removed', async () => {
    await open(null)
    await press('3', '3', '0', /^Split/)
    await kind('Item by item')
    await press('Done')
    expect(dialog()).toHaveTextContent('Add at least one item.')
    await addItem('Soup', '100')
    await addItem('', '150', 'You')
    await addItem('Cake', '50')
    expect(button('Soup Everyone ₱100')).toBeInTheDocument()
    expect(button('Item 2 Ben and Carla ₱150')).toBeInTheDocument()
    await press(/^Cake/)
    expect(screen.getByRole('heading', { name: 'Edit Cake' })).toHaveFocus()
    await press('Remove item')
    expect(button('Add item')).toHaveFocus()
    await press(/^Item 2/)
    await fill('Amount', '200')
    await press('Save item')
    expect(button(/^Item 2/)).toHaveFocus()
    expect(dialog()).toHaveTextContent(
      'The items add up to ₱300. The bill is ₱30 more, which counts as a service charge and is spread by what each person ordered.',
    )
    await press('Done')
    expect(button(/^Split/)).toHaveTextContent('Item by item')
    // 33000 x 3334 / 30000 = 3667.4, and the leftover centavo goes to the first person.
    expect(screen.getByText(/Includes a ₱30 service charge\. Your spending goes up by ₱36\.68\./)).toBeInTheDocument()
    await press('Save expense')
    expect(stored().expenses[0]).toMatchObject({
      amount: 33000,
      split: {
        kind: 'items',
        items: [
          { name: 'Soup', amount: 10000, memberIds: EVERYONE },
          { name: '', amount: 20000, memberIds: ['ben', 'carla'] },
        ],
      },
    })
  })

  test('a bill below its items counts as a discount', async () => {
    await open(null)
    await press('9', '0', /^Split/)
    await kind('Item by item')
    await addItem('Soup', '100')
    expect(dialog()).toHaveTextContent('The bill is ₱10 less, which counts as a discount')
    await press('Done')
    expect(screen.getByText(/Includes a ₱10 discount\./)).toBeInTheDocument()
  })

  test('an item needs a good amount and at least one person', async () => {
    await open(null)
    await press(/^Split/)
    await kind('Item by item')
    await press('Add item')
    for (const person of ['You', 'Ben', 'Carla']) await tick(person)
    await press('Save item')
    expect(dialog()).toHaveTextContent("Enter the item's amount.")
    expect(dialog()).toHaveTextContent('Choose at least one person.')
    await fill('Amount', '-5')
    expect(field('Amount')).toHaveAccessibleDescription(/below zero/)
    await tick('You')
    await press('Save item')
    expect(field('Amount')).toHaveFocus()
    await fill('Amount', '5')
    await tick('You')
    await press('Save item')
    expect(dialog()).toHaveTextContent('Choose at least one person.')
    await press('Cancel')
    expect(dialog()).toHaveTextContent('No items yet')
  })

  test("the items' total can become a bill amount that isn't typed yet", async () => {
    await open(null)
    await press(/^Split/)
    await kind('Item by item')
    await addItem('Soup', '100.50')
    await tick('Use ₱100.50 as the bill amount')
    await press('Cancel')
    expect(screen.getByText('₱0')).toBeInTheDocument()
    await press(/^Split/)
    await kind('Item by item')
    await addItem('Soup', '100.50')
    await tick('Use ₱100.50 as the bill amount')
    await addItem('Rice', '20')
    expect(screen.getByRole('checkbox', { name: 'Use ₱120.50 as the bill amount' })).toBeChecked()
    await press('Done', 'Save expense')
    expect(stored().expenses).toMatchObject([{ amount: 12050, payers: parts({ me: 12050 }) }])
  })

  test("the items' total is left out of the bill unless it is ticked", async () => {
    await open(null)
    await press(/^Split/)
    await kind('Item by item')
    await addItem('Soup', '100')
    expect(screen.getByRole('checkbox', { name: 'Use ₱100 as the bill amount' })).not.toBeChecked()
    await press('Done')
    expect(screen.getByText('₱0')).toBeInTheDocument()
    await press('Save expense')
    expect(screen.getByText('Enter an amount.')).toBeInTheDocument()
    expect(stored().expenses).toEqual([])
  })

  test("the items' total is not offered above the largest amount", async () => {
    await open(null)
    await press(/^Split/)
    await kind('Item by item')
    await addItem('Boat', '9999999.99')
    await tick('Use ₱9,999,999.99 as the bill amount')
    await addItem('Soup', '0.01')
    expect(screen.queryByRole('checkbox', { name: /as the bill amount/ })).not.toBeInTheDocument()
    await press('Done')
    expect(screen.getByText('₱0')).toBeInTheDocument()
  })

  test('tapping Save item twice adds one item', async () => {
    await open(null)
    await press(/^Split/)
    await kind('Item by item')
    await press('Add item')
    await fill('Amount', '100')
    const save = button('Save item')
    fireEvent.click(save)
    fireEvent.click(save)
    expect(screen.getAllByRole('button', { name: /^Item \d/ })).toHaveLength(1)
  })

  test('Escape in an item goes back to the items', async () => {
    await open(null)
    await press(/^Split/)
    await kind('Item by item')
    await addItem('Soup', '100')
    await press('Add item')
    fireEvent(dialog(), new Event('cancel', { cancelable: true }))
    expect(button(/^Soup/)).toBeInTheDocument()
    fireEvent(dialog(), new Event('cancel', { cancelable: true }))
    noDialog()
  })
})

test('switching kinds keeps what was typed in each, and Cancel changes nothing', async () => {
  await open(null)
  await press('9', '0', /^Split/)
  await tick('Carla')
  await kind('Exact amounts')
  await fill('Amount for Ben', '1.999')
  await kind('Shares')
  await fill('Shares for Ben', '7')
  await kind('Item by item')
  await press('Add item')
  await fill('Amount', '30')
  await press('Save item')
  await kind('Equally')
  expect(screen.getByRole('checkbox', { name: 'Carla' })).not.toBeChecked()
  await kind('Exact amounts')
  expect(field('Amount for Ben')).toHaveValue('1.999')
  await kind('Shares')
  expect(field('Shares for Ben')).toHaveValue('7')
  await kind('Item by item')
  expect(button(/^Item 1/)).toBeInTheDocument()
  await press('Cancel')
  expect(button(/^Split/)).toHaveTextContent('Equally, all 3')
  await press(/^Split/)
  await kind('Exact amounts')
  expect(field('Amount for Ben')).toHaveValue('')
})

test('a stray tap outside does not lose what was typed', async () => {
  await open(null)
  await press(/^Split/)
  fireEvent.click(dialog())
  noDialog()
  await press(/^Split/)
  await kind('Exact amounts')
  await fill('Amount for Ben', '5')
  fireEvent.click(dialog())
  expect(field('Amount for Ben')).toHaveValue('5')
})

test('a stray tap outside does not lose what each payer paid', async () => {
  await open(null)
  await press(/^Paid by/, 'Several people')
  await fill('Amount for Ben', '5')
  fireEvent.click(dialog())
  expect(field('Amount for Ben')).toHaveValue('5')
})

test('the second tap of a double tap does nothing to what appears under it', async () => {
  await open(null)
  const at = { clientX: 100, clientY: 400 }
  fireEvent.click(button(/^Split/), { ...at, detail: 1 })
  fireEvent.click(screen.getByRole('checkbox', { name: 'Ben' }), { ...at, detail: 2 })
  expect(screen.getByRole('checkbox', { name: 'Ben' })).toBeChecked()
  fireEvent.click(button('Done'), { ...at, detail: 1 })
  fireEvent.click(button('5'), { ...at, detail: 2 })
  expect(screen.getByText('₱0')).toBeInTheDocument()
  // The same key twice is ordinary typing.
  fireEvent.click(button('5'), { ...at, detail: 1 })
  fireEvent.click(button('5'), { ...at, detail: 2 })
  expect(screen.getByText('₱55')).toBeInTheDocument()
})

// Stored out of list order, so rewriting any of them would show.
const splits: Split[] = [
  { kind: 'equal', memberIds: ['carla', 'me'] },
  { kind: 'exact', parts: parts({ carla: 70001, me: 29999 }) },
  { kind: 'shares', weights: [{ memberId: 'carla', shares: 3 }, { memberId: 'me', shares: 1 }] },
  { kind: 'items', items: [item('i1', 'Soup', 60000, 'carla', 'me'), item('i2', '', 30000, 'ben')] },
]

test.each(splits)('looking at every choice of a $kind split changes nothing', async (split) => {
  const saved = groupExpense(1000, [], { payers: parts({ carla: 40000, ben: 60000 }), split })
  await open(saved)
  await press(/^Paid by/, /^Several people/)
  expect(field('Amount for Ben')).toHaveValue('600')
  await press('Done', /^Split/)
  if (split.kind === 'exact') expect(field('Amount for Carla')).toHaveValue('700.01')
  if (split.kind === 'shares') expect(field('Shares for Carla')).toHaveValue('3')
  if (split.kind === 'items') {
    await press(/^Soup/)
    expect(field('Name (optional)')).toHaveValue('Soup')
    expect(screen.getByRole('checkbox', { name: 'Ben' })).not.toBeChecked()
    await press('Save item')
  }
  await press('Done')
  await userEvent.type(screen.getByLabelText('What for'), '!')
  await press('Save changes')
  expect(stored().expenses).toEqual([{ ...saved, description: 'Dinner!' }])
})

test('a choice left alone keeps what another tab changed', async () => {
  const saved = groupExpense(1000, EVERYONE)
  await open(saved)
  await press(/^Paid by/, 'Several people')
  await fill('Amount for You', '400')
  await fill('Amount for Ben', '600')
  await press('Done', /^Split/, 'Done')
  saveGroups({ version: 1, groups: [{ ...stored(), expenses: [{ ...saved, split: splits[1]! }] }] })
  await press('Save changes')
  expect(stored().expenses).toEqual([
    { ...saved, payers: parts({ me: 40000, ben: 60000 }), split: splits[1] },
  ])
})

test('an amount changed in another tab is explained when the payers no longer match', async () => {
  const saved = groupExpense(1000, EVERYONE)
  await open(saved)
  await press(/^Paid by/, 'Several people')
  await fill('Amount for You', '400')
  await fill('Amount for Ben', '600')
  await press('Done')
  const changed = groupExpense(1200, EVERYONE, { id: saved.id })
  saveGroups({ version: 1, groups: [{ ...stored(), expenses: [changed] }] })
  await press('Save changes')
  expect(screen.getByText(/The payers add up to ₱1,000, so ₱200 is missing/)).toBeInTheDocument()
  expect(stored().expenses).toEqual([changed])
  act(() => void window.dispatchEvent(new StorageEvent('storage', { key: GROUPS_KEY })))
  expect(screen.getByText('₱1,200')).toBeInTheDocument()
  await press(/^Paid by/, /^Several people/)
  await fill('Amount for Ben', '800')
  await press('Done', 'Save changes')
  expect(stored().expenses[0]?.payers).toEqual(parts({ me: 40000, ben: 80000 }))
})

describe('people who left', () => {
  test('are not offered for a new expense', async () => {
    await open(null, { members: withLeft })
    await press(/^Paid by/)
    expect(dialog()).not.toHaveTextContent('Carla')
    await press('Several people')
    expect(dialog()).not.toHaveTextContent('Carla')
    await press('Cancel', /^Split/)
    for (const name of ['Exact amounts', 'Shares', 'Item by item', 'Equally']) {
      await kind(name)
      expect(dialog()).not.toHaveTextContent('Carla')
    }
  })

  test('stay in an expense they were part of, and can be put back', async () => {
    const saved = groupExpense(100, [], { split: { kind: 'exact', parts: parts({ me: 4000, carla: 6000 }) } })
    await open(saved, { members: withLeft })
    await press(/^Split/)
    await fill('Amount for Carla (left the group)', '')
    await fill('Amount for You', '100')
    await press('Done', /^Split/)
    await fill('Amount for Carla (left the group)', '60')
    await fill('Amount for You', '40')
    await press('Done', 'Save changes')
    expect(stored().expenses).toEqual([saved])
  })
})

describe('someone who leaves in another tab while a dialog is open', () => {
  const members = withLeft.map((m) => ({ ...m, left: false }))
  /** Another tab changes the group's people, and this one hears of it. */
  const setMembers = (next: Group['members']) => {
    saveGroups({ version: 1, groups: [{ ...stored(), members: next }] })
    act(() => void window.dispatchEvent(new StorageEvent('storage', { key: GROUPS_KEY })))
  }
  const leave = () => setMembers(withLeft)
  const remove = () => setMembers(members.slice(0, 2))
  const isTicked = (name: string) => expect(screen.getByRole('checkbox', { name }))

  test('no longer shares when nobody was chosen here, and the dialog shows that', async () => {
    await open(null)
    await press('9', '0', /^Split/)
    leave()
    isTicked('Carla (left the group)').not.toBeChecked()
    await press('Done')
    expect(button(/^Split/)).toHaveTextContent('Equally, both')
    await press('Save expense')
    expect(stored().expenses[0]!.split).toEqual({ kind: 'equal', memberIds: ['me', 'ben'] })
  })

  test('stays marked in choices made here, and is saved as shown', async () => {
    await open(null)
    await press('9', '0', /^Split/)
    await tick('Ben')
    leave()
    isTicked('Carla (left the group)').toBeChecked()
    await press('Done')
    expect(button(/^Split/)).toHaveTextContent('Equally, 2 people')
    await press('Save expense')
    expect(stored().expenses[0]!.split).toEqual({ kind: 'equal', memberIds: ['me', 'carla'] })
  })

  test.each([
    ['Exact amounts', () => fill('Amount for Carla', '90'), 'Amount for Carla (left the group)', '90'],
    ['Shares', () => fill('Shares for Carla', '2'), 'Shares for Carla (left the group)', '2'],
  ])('keeps what was typed under %s', async (name, typeIt, label, value) => {
    await open(null)
    await press('9', '0', /^Split/)
    await kind(name)
    await typeIt()
    leave()
    expect(field(label)).toHaveValue(value)
    // Still there once emptied, instead of vanishing under the finger.
    await fill(label, '')
    expect(field(label)).toHaveValue('')
  })

  test('is named under the items they share', async () => {
    await open(null)
    await press('9', '0', /^Split/)
    await kind('Item by item')
    await press('Add item')
    await fill('Name (optional)', 'Soup')
    await fill('Amount', '90')
    leave()
    isTicked('Carla (left the group)').toBeChecked()
    await press('Save item')
    expect(button(/^Soup/)).toHaveTextContent('3 people')
    expect(dialog()).toHaveTextContent('Carla left the group but still shares some items.')
    await press('Done', 'Save expense')
    expect(stored().expenses[0]!.split).toMatchObject({ items: [{ memberIds: EVERYONE }] })
  })

  test('keeps the amount typed for them as a payer', async () => {
    await open(null)
    await press('9', '0', /^Paid by/, 'Several people')
    await fill('Amount for Carla', '90')
    leave()
    expect(field('Amount for Carla (left the group)')).toHaveValue('90')
    await press('Done', 'Save expense')
    expect(stored().expenses[0]!.payers).toEqual(parts({ carla: 9000 }))
  })

  test('and is removed outright is taken out of every choice, with a way to save', async () => {
    await open(null)
    await press('9', '0', /^Split/)
    await kind('Item by item')
    await press('Add item')
    await fill('Amount', '60')
    await press('Save item', 'Add item')
    await fill('Amount', '30')
    await tick('You')
    await tick('Ben')
    await press('Save item', 'Done')
    remove()
    expect(screen.getByText(/no longer in the group. Check Paid by and Split/)).toBeInTheDocument()
    await press(/^Split/)
    expect(button(/^Item 1/)).toHaveTextContent('You and Ben')
    expect(button(/^Item 2/)).toHaveTextContent('Nobody')
    await press('Done')
    expect(dialog()).toHaveTextContent('Choose who shared item 2.')
    await press(/^Item 2/)
    await tick('Ben')
    await press('Save item', 'Done', 'Save expense')
    expect(stored().expenses[0]!.split).toMatchObject({
      items: [{ memberIds: ['me', 'ben'] }, { memberIds: ['ben'] }],
    })
  })

  test('and is removed outright leaves an equal split and payers that Done puts right', async () => {
    await open(null)
    await press('9', '0', /^Split/)
    await tick('You')
    await press('Done', /^Paid by/, 'Several people')
    await fill('Amount for Ben', '90')
    await fill('Amount for Carla', '10')
    await press('Done')
    remove()
    await press(/^Split/, 'Done', /^Paid by/, /^Several people/, 'Done', 'Save expense')
    expect(stored().expenses[0]).toMatchObject({
      split: { kind: 'equal', memberIds: ['ben'] },
      payers: parts({ ben: 9000 }),
    })
  })
})
