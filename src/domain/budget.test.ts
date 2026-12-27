import { expect, test } from 'vitest'
import { appData, expense } from '../test-data'
import { budgetFor, summarizeBudget } from './budget'

const TODAY = '2026-12-28'
const summary = (pesos: number) =>
  summarizeBudget(
    appData({ budgets: { '2026-12': 2000000 }, expenses: [expense('2026-12-05', pesos)] }),
    TODAY,
  )

test('a budget carries forward and never changes earlier months', () => {
  const budgets = { '2026-10': 100, '2026-12': 200 }
  expect(budgetFor(budgets, '2026-09')).toBeNull()
  expect(budgetFor(budgets, '2026-11')).toBe(100)
  expect(budgetFor(budgets, '2027-03')).toBe(200)
})

test('on track: spending at or below a steady pace', () => {
  expect(summary(11550)).toEqual({
    budget: 2000000,
    spent: 1155000,
    left: 845000,
    perDay: 211200,
    status: 'On track',
  })
})

test('careful: ahead of a steady pace but within budget', () => {
  expect(summary(18500).status).toBe('Careful')
  expect(summary(20000)).toMatchObject({ left: 0, perDay: null, status: 'Careful' })
})

test('over budget: spent more than the budget', () => {
  expect(summary(20500)).toMatchObject({ left: -50000, perDay: null, status: 'Over budget' })
})

test('steady pace itself still counts as on track', () => {
  const at = (pesos: number) =>
    summarizeBudget(
      appData({ budgets: { '2026-12': 310000 }, expenses: [expense('2026-12-01', pesos)] }),
      '2026-12-10',
    ).status
  expect(at(1000)).toBe('On track')
  expect(at(1000.01)).toBe('Careful')
})

test('without a budget there is no status, but spending still shows', () => {
  const data = appData({ expenses: [expense('2026-12-05', 50), expense('2026-11-30', 999)] })
  expect(summarizeBudget(data, TODAY)).toEqual({
    budget: null,
    spent: 5000,
    left: null,
    perDay: null,
    status: null,
  })
})
