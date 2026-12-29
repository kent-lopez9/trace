import { expect, test, vi } from 'vitest'
import { group, member, payment } from '../test-data'
import { unitBalances } from './balances'
import { OWNER_ID } from './groups'
import { addPayment, leftToPay, suggestPayments } from './payments'
import * as settling from './settle'

const plan = (g: ReturnType<typeof group>) =>
  suggestPayments(g)?.map((s) => `${s.from.id} ${s.to.id} ${s.amount}`)

/** The owner paid ₱300 for three, so Ben and Carla each owe ₱100. */
test('suggestions name units and shrink as payments are made', () => {
  expect(plan(group())).toEqual(['ben me 10000', 'carla me 10000'])
  expect(plan(group({ payments: [payment('ben', 'me', 40)] }))).toEqual(['carla me 10000', 'ben me 6000'])
  expect(plan(group({ expenses: [] }))).toEqual([])
})

test('what is left to pay follows the suggestion between two units', () => {
  const pair = group({
    members: [member(OWNER_ID), member('ben', { unit: 'x' }), member('carla', { unit: 'x' })],
  })
  expect(leftToPay(group(), 'ben', 'me')).toBe(10000)
  expect(leftToPay(group(), 'me', 'ben')).toBe(0)
  expect(leftToPay(group(), 'ben', 'carla')).toBe(0)
  expect(leftToPay(group(), 'nobody', 'me')).toBe(0)
  // Either half of a couple stands for both.
  expect(leftToPay(pair, 'carla', 'me')).toBe(20000)
  expect(leftToPay(pair, 'ben', 'carla')).toBe(0)
})

test('a payment is added in part or in full, never above what is left', () => {
  const trip = group()
  const full = payment('ben', 'me', 100)
  expect(addPayment(trip, full)?.payments).toEqual([full])
  const part = addPayment(trip, payment('ben', 'me', 40))!
  expect(leftToPay(part, 'ben', 'me')).toBe(6000)
  expect(addPayment(part, payment('ben', 'me', 60.01))).toBeNull()
  expect(unitBalances(addPayment(part, payment('ben', 'me', 60))!)[1]?.amount).toBe(0)
  expect(trip.payments).toEqual([])
})

test('the same payment is only ever added once', () => {
  const full = payment('ben', 'me', 100)
  const once = addPayment(group(), full)!
  expect(addPayment(once, full)).toBe(once)
})

test('balances that cannot be settled give no suggestions instead of an error', () => {
  vi.spyOn(settling, 'settle').mockImplementation(() => {
    throw new RangeError('Balances must add up to zero')
  })
  expect(suggestPayments(group())).toBeNull()
  expect(leftToPay(group(), 'ben', 'me')).toBe(0)
})
