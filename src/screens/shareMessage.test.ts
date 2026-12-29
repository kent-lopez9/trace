import { expect, test } from 'vitest'
import { OWNER_ID } from '../domain/groups'
import { group, groupExpense, member, payment } from '../test-data'
import { baguio } from './baguio'
import { shareMessage } from './shareMessage'

test('anyone can read who pays whom, and each balance, without Trace', () => {
  expect(shareMessage(baguio(), 'Alex')).toBe(
    [
      'Baguio trip',
      '',
      '3 payments settle everything:',
      'Dana & Eli pay Ben ₱1,400',
      'Carla pays Ben ₱366.67',
      'Carla pays Alex ₱266.66',
      '',
      'Balances:',
      'Ben is owed ₱1,766.67',
      'Alex is owed ₱266.66',
      'Carla owes ₱633.33',
      'Dana & Eli owe ₱1,400',
    ].join('\n'),
  )
})

test('without a name in Settings, the owner is "me", in words that read well', () => {
  const text = shareMessage(baguio(), '  ')
  expect(text).toContain('Carla pays me ₱266.66')
  expect(text).toContain('I am owed ₱266.66')
  const benPaid = groupExpense(300, ['me', 'ben', 'carla'], { payers: [{ memberId: 'ben', amount: 30000 }] })
  const owing = shareMessage(group({ expenses: [benPaid] }), '')
  expect(owing).toContain('I pay Ben ₱100')
  expect(owing).toContain('I owe ₱100')
})

test('an owner in a couple is named with the other person', () => {
  const members = [member(OWNER_ID, { unit: 'x' }), member('ben', { name: 'Ben', unit: 'x' }), member('carla', { name: 'Carla' })]
  const couple = group({ members })
  expect(shareMessage(couple, 'Alex')).toContain('Carla pays Alex & Ben ₱100')
  expect(shareMessage(couple, 'Alex')).toContain('Alex & Ben are owed ₱100')
  expect(shareMessage(couple, '')).toContain('Carla pays Ben & me ₱100')
  expect(shareMessage(couple, '')).toContain('Ben & I are owed ₱100')
})

test('the owner is told apart from someone with the same name', () => {
  expect(shareMessage(group(), ' ben')).toContain('Ben pays ben (me) ₱100')
  const members = [member(OWNER_ID), member('m', { name: 'Me' })]
  const text = shareMessage(group({ members, expenses: [groupExpense(200, ['me', 'm'])] }), '')
  expect(text).toContain('Me pays the sender ₱100')
  expect(text).toContain('The sender is owed ₱100')
})

test('it never says "you", even when that is the name in Settings', () => {
  for (const name of ['', 'Alex', 'You', 'Ben']) {
    expect(shareMessage(baguio(), name)).not.toMatch(/\byou\b/i)
  }
})

test('one payment, people already settled, and a settled group', () => {
  const partly = group({ payments: [payment('ben', 'me', 100)] })
  expect(shareMessage(partly, 'Alex')).toBe(
    'Baguio trip\n\n1 payment settles everything:\nCarla pays Alex ₱100\n\nBalances:\nAlex is owed ₱100\nBen is settled up\nCarla owes ₱100',
  )
  const settled = group({ payments: [payment('ben', 'me', 100), payment('carla', 'me', 100)] })
  expect(shareMessage(settled, 'Alex')).toBe('Baguio trip\n\nEveryone is settled up.')
})
