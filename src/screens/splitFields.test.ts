import { expect, test } from 'vitest'
import type { Split } from '../domain/groups'
import { member } from '../test-data'
import { amountProblem, fieldsOf, readParts, readShares, readSplit } from './splitFields'

const members = [member('me'), member('ben', { name: 'Ben' }), member('carla', { name: 'Carla' })]

test.each([
  ['abc', /numbers only/],
  ['₱', /numbers only/],
  ['1.2.3', /numbers only/],
  ['-5', /below zero/],
  ['1.234', /two decimals/],
  ['1,234.567', /two decimals/],
  ['10000000', /at most ₱9,999,999.99/],
  ['99999999999999999999', /at most ₱9,999,999.99/],
  // Some phones type a comma for decimals. Read as thousands, this would be ₱12,050.
  ['120,50', /point for centavos/],
])('explains why "%s" is not an amount', (text, reason) => {
  expect(amountProblem(text)).toMatch(reason)
})

test.each(['', ' ', '0', '0.00', '150', '0.5', '5.', '1,234.50', '9,999,999.99', '₱20'])(
  'accepts "%s"',
  (text) => {
    expect(amountProblem(text)).toBeNull()
  },
)

test('blank and zero amounts leave people out, and bad ones are never dropped', () => {
  expect(readParts({ carla: '1,000.5', me: '20', ben: '0' }, members)).toEqual([
    { memberId: 'me', amount: 2000 },
    { memberId: 'carla', amount: 100050 },
  ])
  expect(readParts({ me: '20', ben: 'x' }, members)).toEqual({ problem: 'Check the amount for Ben.' })
})

test('shares are whole numbers from 0 to 99', () => {
  expect(['', '0', '1', ' 99 '].map(readShares)).toEqual([0, 0, 1, 99])
  expect(['100', '1.5', '-1', 'x', '1e1'].map(readShares)).toEqual([null, null, null, null, null])
})

const splits: Split[] = [
  { kind: 'equal', memberIds: ['me', 'carla'] },
  { kind: 'exact', parts: [{ memberId: 'me', amount: 1 }, { memberId: 'ben', amount: 999999999 }] },
  { kind: 'shares', weights: [{ memberId: 'ben', shares: 99 }, { memberId: 'carla', shares: 1 }] },
  { kind: 'items', items: [{ id: 'i1', name: '', amount: 5, memberIds: ['carla', 'me'] }] },
]

test.each(splits)('a $kind split survives being shown and read again', (split) => {
  expect(readSplit(fieldsOf(split), members)).toEqual(split)
})

test('shares start at one for the people sharing now', () => {
  expect(readSplit({ ...fieldsOf(splits[0]!), kind: 'shares' }, members)).toEqual({
    kind: 'shares',
    weights: [{ memberId: 'me', shares: 1 }, { memberId: 'carla', shares: 1 }],
  })
})

test('a split with nobody or nothing in it is explained', () => {
  const empty = { sharers: [], exact: {}, shares: {}, items: [] }
  const problem = (kind: Split['kind']) => readSplit({ ...empty, kind }, members)
  expect(problem('equal')).toEqual({ problem: 'Choose at least one person.' })
  expect(problem('exact')).toEqual({ problem: 'Type an amount for at least one person.' })
  expect(problem('shares')).toEqual({ problem: 'Give at least one person a share.' })
  expect(problem('items')).toEqual({ problem: 'Add at least one item.' })
  expect(readSplit({ ...empty, kind: 'shares', shares: { ben: '1.5' } }, members)).toEqual({
    problem: 'Check the shares for Ben.',
  })
})
