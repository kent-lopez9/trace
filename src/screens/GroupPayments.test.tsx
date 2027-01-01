import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { App } from '../App'
import { SAVE_FAILED } from '../copy'
import { GROUPS_KEY, readGroups, saveGroups } from '../data/groupStorage'
import { saveData } from '../data/storage'
import { unitBalances } from '../domain/balances'
import { OWNER_ID, type Group } from '../domain/groups'
import { settleAlone, settleTogether } from '../domain/people'
import * as settling from '../domain/settle'
import { appData, group, groupExpense, member, payment } from '../test-data'
import { baguio } from './baguio'

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 29, 9), toFake: ['Date'] })
  saveData(appData({ name: 'Alex' }))
})

afterEach(() => {
  Reflect.deleteProperty(navigator, 'share')
  Reflect.deleteProperty(navigator, 'clipboard')
})

const save = (...groups: Group[]) => saveGroups({ version: 1, groups })
const stored = () => {
  const result = readGroups()
  return result.state === 'ok' ? result.data.groups : []
}
const payments = () => stored()[0]!.payments
const open = (route = 'group/trip') => {
  history.replaceState(null, '', `#/${route}`)
  render(<App />)
}
/** Another tab saves, and this one hears of it. */
const changeElsewhere = (...groups: Group[]) => {
  save(...groups)
  act(() => {
    window.dispatchEvent(new StorageEvent('storage', { key: GROUPS_KEY }))
  })
}
const press = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }))
const rows = (name: string) =>
  within(screen.getByRole('list', { name }))
    .getAllByRole('listitem')
    .map((row) => row.textContent)
const problem = () => within(screen.getByRole('dialog')).getByRole('alert')
const typeAmount = async (text: string) => {
  const field = screen.getByLabelText('Amount paid')
  await userEvent.clear(field)
  await userEvent.type(field, text)
}
const failSaves = () =>
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('full')
  })
const setNavigator = (key: 'share' | 'clipboard', value: unknown) =>
  Object.defineProperty(navigator, key, { value, configurable: true })

const PAY_BEN = 'Mark paid: Carla pays Ben ₱366.67'

test('the fewest payments come first, saying "you" where it is you', () => {
  save(baguio())
  open()
  expect(screen.getByRole('heading', { name: '3 payments settle everything' })).toBeInTheDocument()
  expect(rows('Payments to make')).toEqual([
    'Dana & Eli pay Ben₱1,400Mark paid',
    'Carla pays Ben₱366.67Mark paid',
    'Carla pays you₱266.66Mark paid',
  ])
  expect(screen.queryByRole('list', { name: 'Payments made' })).not.toBeInTheDocument()
})

test('one payment, none and no expenses each have their own words', () => {
  save(group({ id: 'trip', payments: [payment('ben', 'me', 100)] }))
  open()
  expect(screen.getByRole('heading', { name: '1 payment settles everything' })).toBeInTheDocument()
  changeElsewhere(
    group({ id: 'trip', payments: [payment('ben', 'me', 100), payment('carla', 'me', 100)] }),
  )
  expect(screen.getByRole('heading', { name: 'Everyone is settled up' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /^Mark paid/ })).not.toBeInTheDocument()
  changeElsewhere(group({ id: 'trip', expenses: [] }))
  expect(screen.queryByText('Everyone is settled up')).not.toBeInTheDocument()
})

test('paying in full takes two taps and uses member ids and today', async () => {
  save(baguio())
  open()
  await press('Mark paid: Dana & Eli pay Ben ₱1,400')
  const dialog = within(screen.getByRole('dialog', { name: 'Dana & Eli pay Ben' }))
  expect(dialog.getByLabelText('Amount paid')).toHaveValue('1400')
  expect(dialog.getByText(/Dana & Eli have ₱1,400 left to pay Ben\./)).toBeInTheDocument()
  // A key held down on Mark paid must not go on to save.
  expect(dialog.getByRole('button', { name: 'Cancel' })).toHaveFocus()
  await press('Save')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(payments()).toMatchObject([{ from: 'dana', to: 'ben', amount: 140000, date: '2026-12-29' }])
  expect(screen.getByRole('heading', { name: '2 payments settle everything' })).toHaveFocus()
  expect(rows('Payments made')).toEqual(['Dana & Eli paid Ben₱1,400TodayUndo'])
  expect(screen.getByText('Payment recorded')).toBeInTheDocument()
})

test('a smaller amount records a part payment and leaves the rest', async () => {
  save(baguio())
  open()
  await press(PAY_BEN)
  await typeAmount('100.50{Enter}')
  expect(payments()).toMatchObject([{ from: 'carla', to: 'ben', amount: 10050 }])
  expect(rows('Payments to make')).toContain('Carla pays Ben₱266.17Mark paid')
  expect(within(screen.getByRole('list', { name: 'Balances' })).getByText('Carla').closest('li')).toHaveTextContent('₱532.83')
})

test('more than what is left is refused, saying how much that is', async () => {
  save(baguio())
  open()
  await press(PAY_BEN)
  await typeAmount('366.68')
  await press('Save')
  expect(problem()).toHaveTextContent(
    "That's too much. Carla has ₱366.67 left to pay Ben.",
  )
  expect(payments()).toEqual([])
  // Past what an expense can be, which is still only too much.
  await typeAmount('99999999999')
  expect(problem()).toBeEmptyDOMElement()
  await press('Save')
  expect(problem()).toHaveTextContent('Carla has ₱366.67 left')
  await typeAmount('366.67')
  await press('Save')
  expect(payments()).toMatchObject([{ amount: 36667 }])
})

test.each([
  ['0', 'Type an amount above zero.'],
  [' ', 'Type an amount above zero.'],
  ['-5', "Amounts can't be below zero."],
  ['1.234', 'Use at most two decimals.'],
  ['abc', 'Type numbers only, such as 120.50.'],
])('an amount of "%s" is explained and not saved', async (text, words) => {
  save(baguio())
  open()
  await press(PAY_BEN)
  await typeAmount(text)
  await press('Save')
  expect(screen.getByRole('dialog')).toHaveTextContent(words)
  expect(payments()).toEqual([])
})

test('debts larger than one expense can be paid in full', async () => {
  const people = ['me', 'ben']
  const big = () => groupExpense(9999999.98, people)
  save(group({ id: 'trip', members: [member(OWNER_ID), member('ben', { name: 'Ben' })], expenses: [big(), big(), big()] }))
  open()
  await press(/^Mark paid: Ben pays you ₱14,999,999.97/)
  await press('Save')
  expect(payments()).toMatchObject([{ amount: 1499999997 }])
  expect(screen.getByRole('heading', { name: 'Everyone is settled up' })).toBeInTheDocument()
})

test('a payment made in another tab is counted before saving', async () => {
  save(baguio())
  open()
  await press(PAY_BEN)
  // Written without telling this tab, so only what is stored can be right.
  save(baguio({ payments: [payment('carla', 'ben', 300)] }))
  await press('Save')
  expect(problem()).toHaveTextContent('Carla has ₱66.67 left to pay Ben.')
  expect(payments()).toHaveLength(1)
  await typeAmount('66.67')
  await press('Save')
  expect(payments()).toHaveLength(2)
})

test('a payment another tab made unnecessary is not saved', async () => {
  save(baguio())
  open()
  await press(PAY_BEN)
  save(baguio({ payments: [payment('carla', 'ben', 366.67)] }))
  await press('Save')
  expect(problem()).toHaveTextContent(
    'The group has changed, and Carla no longer needs to pay Ben.',
  )
  expect(payments()).toHaveLength(1)
})

test('an open payment follows what another tab changes', async () => {
  save(baguio())
  open()
  await press(PAY_BEN)
  changeElsewhere(baguio({ payments: [payment('carla', 'ben', 300)] }))
  expect(screen.getByRole('dialog')).toHaveTextContent('Carla has ₱66.67 left to pay Ben.')
  changeElsewhere(baguio({ payments: [payment('carla', 'ben', 366.67)] }))
  expect(screen.getByRole('dialog')).toHaveTextContent('Carla no longer needs to pay Ben.')
})

test('a payment that cannot be saved says so and keeps what was typed', async () => {
  save(baguio())
  open()
  await press(PAY_BEN)
  await typeAmount('50')
  failSaves()
  await press('Save')
  expect(screen.getByText(SAVE_FAILED)).toBeInTheDocument()
  expect(screen.getByLabelText('Amount paid')).toHaveValue('50')
})

test('groups that have just become unreadable are given as the reason', async () => {
  save(baguio())
  open()
  await press(PAY_BEN)
  localStorage.setItem(GROUPS_KEY, 'oops')
  await press('Save')
  expect(screen.getByText("Trace can't read your groups, so this wasn't saved.")).toBeInTheDocument()
})

test('a double tap on Save records one payment', async () => {
  save(baguio())
  open()
  await press(PAY_BEN)
  await typeAmount('100')
  const button = screen.getByRole('button', { name: 'Save' })
  act(() => {
    button.click()
    button.click()
  })
  expect(payments()).toHaveLength(1)
})

test('a second quick tap lands on nothing new', async () => {
  save(baguio({ payments: [payment('carla', 'ben', 10), payment('carla', 'me', 20)] }))
  open()
  const tap = (element: Element) => {
    fireEvent.pointerDown(element, { pointerType: 'touch' })
    fireEvent.click(element, { detail: 1, clientX: 50, clientY: 50 })
  }
  // What each first tap puts under the finger must not take the second.
  tap(screen.getByRole('button', { name: /^Mark paid: Carla pays Ben/ }))
  tap(screen.getByRole('button', { name: 'Save' }))
  expect(screen.getByRole('dialog')).toBeInTheDocument()
  expect(payments()).toHaveLength(2)
  await press('Cancel')

  const [first] = screen.getAllByRole('button', { name: /^Undo: / })
  tap(first!)
  tap(screen.getByRole('button', { name: /^Undo: / }))
  expect(payments()).toHaveLength(1)
})

test('the message after a payment offers Undo', async () => {
  save(baguio())
  open()
  await press(PAY_BEN)
  await press('Save')
  const undo = screen.getByRole('button', { name: 'Undo' })
  act(() => {
    undo.click()
    undo.click()
  })
  expect(payments()).toEqual([])
  expect(screen.queryByText('Payment recorded')).not.toBeInTheDocument()
  expect(rows('Payments to make')).toContain('Carla pays Ben₱366.67Mark paid')
})

test('undoing a payment does not bring back a group deleted in another tab', async () => {
  const other = group({ id: 'flat' })
  save(baguio(), other)
  open()
  await press(PAY_BEN)
  await press('Save')
  changeElsewhere(other)
  await waitFor(() => expect(location.hash).toBe('#/groups'))
  await press('Undo')
  expect(stored().map((g) => g.id)).toEqual(['flat'])
  expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument()
})

test('payments made are listed newest first, and removing one can be undone', async () => {
  const older = { ...payment('carla', 'ben', 50), date: '2026-12-27' }
  const newer = payment('dana', 'me', 20)
  save(baguio({ payments: [older, newer] }))
  open()
  expect(rows('Payments made')).toEqual([
    'Dana & Eli paid you₱20YesterdayUndo',
    'Carla paid Ben₱50Dec 27Undo',
  ])
  await press('Undo: Carla paid Ben ₱50, Dec 27')
  expect(payments()).toEqual([newer])
  expect(screen.getByRole('heading', { name: /settle everything/ })).toHaveFocus()
  expect(screen.getByText('Payment removed')).toBeInTheDocument()
  const restore = screen.getByRole('button', { name: 'Undo' })
  act(() => {
    restore.click()
    restore.click()
  })
  expect(screen.queryByText(SAVE_FAILED)).not.toBeInTheDocument()
  expect(payments()).toHaveLength(2)
  expect(payments()).toContainEqual(older)
  expect(unitBalances(stored()[0]!).reduce((sum, b) => sum + b.amount, 0)).toBe(0)
})

test('a payment that cannot be removed stays, and says so', async () => {
  save(baguio({ payments: [payment('carla', 'ben', 50)] }))
  open()
  failSaves()
  await press(/^Undo: Carla/)
  expect(screen.getByText(SAVE_FAILED)).toBeInTheDocument()
  expect(rows('Payments made')).toHaveLength(1)
})

test('a payment between people who later became a couple still names both', () => {
  save(
    group({
      id: 'trip',
      members: [member(OWNER_ID), member('ben', { name: 'Ben', unit: 'x' }), member('carla', { name: 'Carla', unit: 'x' })],
      payments: [payment('ben', 'carla', 5)],
    }),
  )
  open()
  expect(rows('Payments made')).toEqual([expect.stringContaining('Ben paid Carla')])
})

test('a payment changes nothing on Home', async () => {
  save(baguio())
  open('home')
  const before = screen.getByRole('main').textContent
  changeElsewhere(baguio({ payments: [payment('carla', 'me', 266.66)] }))
  expect(screen.getByRole('main').textContent).toBe(before)
})

test('balances that cannot be settled still show the page', () => {
  save(baguio())
  vi.spyOn(settling, 'settle').mockImplementation(() => {
    throw new RangeError('Balances must add up to zero')
  })
  open()
  expect(screen.getByText(/can't work out the payments/)).toBeInTheDocument()
  expect(rows('Balances')).toHaveLength(4)
})

test('sharing sends the result as text only', async () => {
  save(baguio())
  const share = vi.fn(async (_: ShareData) => {})
  setNavigator('share', share)
  open()
  await press('Share who owes what')
  expect(Object.keys(share.mock.calls[0]![0])).toEqual(['text'])
  expect(share.mock.calls[0]![0].text).toContain('Carla pays Alex ₱266.66')
  expect(screen.queryByText(/Copied/)).not.toBeInTheDocument()
})

test.each(['AbortError', 'InvalidStateError'])('%s from the share sheet is not an error', async (name) => {
  save(baguio())
  const writeText = vi.fn(async () => {})
  setNavigator('share', vi.fn(() => Promise.reject(new DOMException('', name))))
  setNavigator('clipboard', { writeText })
  open()
  await press('Share who owes what')
  expect(writeText).not.toHaveBeenCalled()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(screen.queryByText(/Copied/)).not.toBeInTheDocument()
})

test('without a share sheet the text is copied, and that is said', async () => {
  save(baguio())
  const writeText = vi.fn(async (_: string) => {})
  open()
  setNavigator('clipboard', { writeText })
  await press('Share who owes what')
  expect(writeText.mock.calls[0]![0]).toContain('Dana & Eli owe ₱1,400')
  expect(await screen.findByText('Copied. Paste it in a message.')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument()
})

test.each(['refused', 'missing'])('when copying is %s too, the text can be selected', async (how) => {
  save(baguio())
  open()
  setNavigator('share', () => Promise.reject(new DOMException('', 'NotAllowedError')))
  setNavigator('clipboard', how === 'missing' ? undefined : { writeText: () => Promise.reject(new Error('no')) })
  await press('Share who owes what')
  const text = await screen.findByLabelText<HTMLTextAreaElement>('Text to share')
  expect(text.value).toContain('3 payments settle everything:')
  expect(text).toHaveAttribute('readonly')
  text.focus()
  expect(text.selectionEnd! - text.selectionStart!).toBe(text.value.length)
  await press('Close')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('a group with nothing in it yet has nothing to share', () => {
  save(group({ id: 'trip', expenses: [] }))
  open()
  expect(screen.queryByRole('button', { name: /share/i })).not.toBeInTheDocument()
})

test.each(['group/trip', 'group/trip/person/ben'])('payments alone can be shared from %s', async (route) => {
  save(group({ id: 'trip', expenses: [], payments: [payment('ben', 'me', 50)] }))
  const share = vi.fn(async (_: ShareData) => {})
  setNavigator('share', share)
  open(route)
  await press('Share who owes what')
  expect(share.mock.calls[0]![0].text).toBe(
    'Baguio trip\n\n1 payment settles everything:\nAlex pays Ben ₱50\n\nBalances:\nBen is owed ₱50\nCarla is settled up\nAlex owes ₱50',
  )
})

test('Undo leaves a removed payment alone once another tab has brought it back', async () => {
  const made = payment('carla', 'ben', 50)
  save(baguio({ payments: [made] }))
  open()
  await press(/^Undo: Carla/)
  save(baguio({ payments: [made] }))
  await press('Undo')
  expect(payments()).toEqual([made])
  expect(screen.queryByText(SAVE_FAILED)).not.toBeInTheDocument()
  expect(screen.queryByText('Payment removed')).not.toBeInTheDocument()
})

test('Undo in the message moves the focus to the title of the screen', async () => {
  save(baguio())
  open()
  await press(PAY_BEN)
  await press('Save')
  screen.getByRole('button', { name: 'Undo' }).focus()
  await userEvent.keyboard('{Enter}')
  expect(payments()).toEqual([])
  expect(screen.getByRole('heading', { name: 'Baguio trip' })).toHaveFocus()
})

test('Undo after deleting an expense moves the focus too', async () => {
  save(baguio())
  open('group/trip/edit/bus')
  await press('Delete expense')
  ;(await screen.findByRole('button', { name: 'Undo' })).focus()
  await userEvent.keyboard('{Enter}')
  expect(stored()[0]!.expenses).toHaveLength(3)
  expect(screen.getByRole('heading', { name: 'Baguio trip' })).toHaveFocus()
})

test('a message that goes away by itself leaves the focus alone', async () => {
  save(baguio())
  open()
  await press(PAY_BEN)
  vi.useFakeTimers({ now: new Date(2026, 11, 29, 9), toFake: ['Date', 'setTimeout', 'clearTimeout'] })
  act(() => screen.getByRole('button', { name: 'Save' }).click())
  const elsewhere = screen.getByRole('button', { name: 'Home' })
  elsewhere.focus()
  act(() => vi.advanceTimersByTime(7000))
  expect(screen.queryByText('Payment recorded')).not.toBeInTheDocument()
  expect(elsewhere).toHaveFocus()
})

test('a message that goes away while its Undo has the focus does not move it', async () => {
  save(baguio())
  open()
  await press(PAY_BEN)
  vi.useFakeTimers({ now: new Date(2026, 11, 29, 9), toFake: ['Date', 'setTimeout', 'clearTimeout'] })
  act(() => screen.getByRole('button', { name: 'Save' }).click())
  screen.getByRole('button', { name: 'Undo' }).focus()
  act(() => vi.advanceTimersByTime(7000))
  expect(screen.queryByText('Payment recorded')).not.toBeInTheDocument()
  expect(document.body).toHaveFocus()
})

test('Undo leaves the focus alone when it is already somewhere else', async () => {
  save(baguio())
  open()
  await press(PAY_BEN)
  await press('Save')
  const elsewhere = screen.getByRole('button', { name: 'Home' })
  elsewhere.focus()
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
  expect(elsewhere).toHaveFocus()
})

test('closing a payment that another tab made unnecessary keeps the focus on the page', async () => {
  save(baguio())
  open()
  await press(PAY_BEN)
  changeElsewhere(baguio({ payments: [payment('carla', 'ben', 366.67)] }))
  await press('Cancel')
  expect(screen.getByRole('heading', { name: '2 payments settle everything' })).toHaveFocus()
})

test('a debt above what one payment can hold says to record less at a time', async () => {
  const loans = Array.from({ length: 1001 }, () => groupExpense(9999999.99, ['ben']))
  save(group({ id: 'trip', expenses: loans }))
  open()
  // Found by its text, because names are slow to work out on a page this long.
  await userEvent.click(screen.getByText('Mark paid'))
  expect(screen.getByLabelText('Amount paid')).toHaveValue('10000000000')
  fireEvent.change(screen.getByLabelText('Amount paid'), { target: { value: '10000000001' } })
  await userEvent.click(screen.getByText('Save'))
  expect(screen.getByText('Record at most ₱10,000,000,000 at a time.')).toBeInTheDocument()
  expect(payments()).toEqual([])
})

describe('a couple that changes in another tab while a payment is open', () => {
  const pair = (...ids: string[]) => settleTogether(baguio(), ids, 'new')
  const separate = () => settleAlone(baguio(), 'eli')
  const PAY_COUPLE = 'Mark paid: Dana & Eli pay Ben ₱1,400'
  const names = (name: string) => expect(screen.getByRole('dialog', { name })).toBeInTheDocument()

  test('names everyone the amount now covers', async () => {
    save(baguio())
    open()
    await press(PAY_BEN)
    changeElsewhere(pair('carla', 'dana'))
    names('Carla, Dana & Eli pay Ben')
    expect(screen.getByRole('dialog')).toHaveTextContent('Carla, Dana & Eli have ₱1,766.67 left to pay Ben.')
  })

  test('names only the one still paying after the couple separates', async () => {
    save(baguio())
    open()
    await press(PAY_COUPLE)
    changeElsewhere(separate())
    names('Dana pays Ben')
    expect(screen.getByRole('dialog')).toHaveTextContent('Dana has ₱700 left to pay Ben.')
    await press('Save')
    expect(problem()).toHaveTextContent("That's too much.")
    await typeAmount('700')
    await press('Save')
    expect(payments()).toMatchObject([{ from: 'dana', to: 'ben', amount: 70000 }])
  })

  test('says there is nothing to pay once the two settle together', async () => {
    save(baguio())
    open()
    await press(PAY_BEN)
    changeElsewhere(pair('carla', 'ben'))
    names('Carla pays Ben')
    expect(screen.getByRole('dialog')).toHaveTextContent('The group has changed, and Carla no longer needs to pay Ben.')
  })

  test('is not saved for people who were never shown', async () => {
    save(baguio())
    open()
    await press(PAY_BEN)
    save(pair('carla', 'dana'))
    await press('Save')
    expect(problem()).toHaveTextContent('The group has just changed. Carla, Dana & Eli have ₱1,766.67 left to pay Ben.')
    expect(payments()).toEqual([])
    names('Carla, Dana & Eli pay Ben')
    await press('Save')
    expect(payments()).toMatchObject([{ from: 'carla', to: 'ben', amount: 36667 }])
  })

  test('still names someone who was removed altogether', async () => {
    save(baguio())
    open()
    await press(PAY_BEN)
    const { members } = baguio()
    changeElsewhere(baguio({ expenses: [], members: members.filter((m) => m.id !== 'carla') }))
    names('Carla pays Ben')
    expect(screen.getByRole('dialog')).toHaveTextContent('Carla no longer needs to pay Ben.')
    await press('Save')
    expect(payments()).toEqual([])
  })
})
