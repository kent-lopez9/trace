import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { saveGroups } from '../data/groupStorage'
import { saveData } from '../data/storage'
import { OWNER_ID, type Group } from '../domain/groups'
import { appData, group, member, payment } from '../test-data'
import { baguio } from './baguio'

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 29, 9), toFake: ['Date'] })
  saveData(appData())
})

afterEach(() => {
  Reflect.deleteProperty(navigator, 'clipboard')
})

const open = (route: string, ...groups: Group[]) => {
  saveGroups({ version: 1, groups })
  history.replaceState(null, '', `#/${route}`)
  render(<App />)
}
const press = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }))
const rows = (name: string) =>
  within(screen.getByRole('list', { name }))
    .getAllByRole('listitem')
    .map((row) => row.textContent)

test('a balance opens the expenses behind it, ending with the sum in words', async () => {
  open('group/trip', baguio())
  await userEvent.click(within(screen.getByRole('list', { name: 'Balances' })).getByRole('button', { name: /Carla/ }))
  await screen.findByRole('heading', { name: 'Carla', level: 1 })
  expect(location.hash).toBe('#/group/trip/person/carla')
  expect(screen.getByText('Carla owes').closest('section')).toHaveTextContent('₱633.33')
  expect(screen.getByText('Paid ₱100. Share is ₱733.33.')).toBeInTheDocument()
  expect(rows("Carla's share")).toEqual([
    'Dinner at the market5 people, equally₱200of ₱1,000',
    'Strawberries3 people, equally₱33.33of ₱100',
    'Bus tickets5 people, equally₱500of ₱2,500',
  ])
  expect(rows('Carla paid')).toEqual(['StrawberriesDec 26₱100'])
  expect(screen.getByText('₱733.33 share, less ₱100 paid, is ₱633.33.')).toBeInTheDocument()
  expect(screen.queryByRole('list', { name: /^Payments/ })).not.toBeInTheDocument()
})

test('payments sent and received are listed and counted in the sum', () => {
  open(
    'group/trip/person/carla',
    baguio({ payments: [payment('carla', 'ben', 100), payment('carla', 'me', 50), payment('dana', 'carla', 20)] }),
  )
  expect(rows('Payments sent')).toEqual(['To youYesterday₱50', 'To BenYesterday₱100'])
  expect(rows('Payments received')).toEqual(['From Dana & EliYesterday₱20'])
  expect(screen.getByText('Carla owes').closest('section')).toHaveTextContent('₱503.33')
  expect(
    screen.getByText('₱733.33 share, plus ₱20 received, less ₱100 paid, less ₱150 sent, is ₱503.33.'),
  ).toBeInTheDocument()
})

test('a couple shares one page', () => {
  open('group/trip/person/dana', baguio())
  expect(screen.getByRole('heading', { name: 'Dana & Eli', level: 1 })).toBeInTheDocument()
  expect(rows("Dana & Eli's shares")).toEqual([
    'Dinner at the market5 people, equally₱400of ₱1,000',
    'Bus tickets5 people, equally₱1,000of ₱2,500',
  ])
  expect(screen.getByText('Paid ₱0 together. Shares come to ₱1,400.')).toBeInTheDocument()
  expect(screen.getByText('₱1,400 in shares, less ₱0 paid, is ₱1,400.')).toBeInTheDocument()
  expect(screen.queryByRole('list', { name: 'Dana & Eli paid' })).not.toBeInTheDocument()
})

test('your own page speaks to you', () => {
  open('group/trip/person/me', baguio())
  expect(screen.getByRole('heading', { name: 'You', level: 1 })).toBeInTheDocument()
  expect(rows('Your share')).toHaveLength(3)
  expect(rows('You paid')).toHaveLength(1)
  expect(screen.getByText('₱1,000 paid, less ₱733.34 share, is ₱266.66.')).toBeInTheDocument()
})

test('Back from an expense returns to the person', async () => {
  open('group/trip/person/carla', baguio())
  await press(/^Bus tickets/)
  await screen.findByRole('heading', { name: 'Edit group expense' })
  expect(location.hash).toBe('#/group/trip/edit/bus')
  await press('Close')
  await screen.findByRole('heading', { name: 'Carla', level: 1 })
})

test('Back goes to the group when the person was opened directly', async () => {
  open('group/trip/person/carla', baguio())
  await press('Back')
  await waitFor(() => expect(location.hash).toBe('#/group/trip'))
})

test.each(['nobody', 'eli'])('someone without a page of their own, %s, goes to the group', async (id) => {
  open(`group/trip/person/${id}`, baguio())
  await waitFor(() => expect(location.hash).toBe('#/group/trip'))
  expect(screen.getByRole('list', { name: 'Balances' })).toBeInTheDocument()
})

test('a person in an unknown group goes to Groups', async () => {
  open('group/nope/person/carla', baguio())
  await waitFor(() => expect(location.hash).toBe('#/groups'))
})

test('someone with nothing yet is explained, and someone who left is marked', () => {
  open(
    'group/trip/person/dana',
    group({ id: 'trip', members: [member(OWNER_ID), member('dana', { name: 'Dana', left: true })], expenses: [] }),
  )
  expect(screen.getByText('Dana is settled up')).toBeInTheDocument()
  expect(screen.getByText('No expenses or payments yet.')).toBeInTheDocument()
  expect(screen.getByText('Left Baguio trip')).toBeInTheDocument()
})

test('the group can be shared from here too, with the same message and fallback', async () => {
  open('group/trip/person/carla', baguio())
  const setClipboard = (value: unknown) =>
    Object.defineProperty(navigator, 'clipboard', { value, configurable: true })
  const writeText = vi.fn(async (_: string) => {})
  setClipboard({ writeText })
  await press('Share who owes what')
  expect(writeText.mock.calls[0]![0]).toContain('Dana & Eli pay Ben ₱1,400')
  expect(await screen.findByText('Copied. Paste it in a message.')).toBeInTheDocument()
  setClipboard(undefined)
  await press('Share who owes what')
  expect(await screen.findByLabelText('Text to share')).toBeInTheDocument()
})

test('a person in an empty group has nothing to share', () => {
  open('group/trip/person/ben', group({ id: 'trip', expenses: [] }))
  expect(screen.queryByRole('button', { name: /share/i })).not.toBeInTheDocument()
})
