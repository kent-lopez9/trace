import { expect, test } from 'vitest'
import { expense } from '../test-data'
import { isLatestPeriod, monthlyTotals, shiftPeriod, summarizePeriod } from './periods'

test('a week can cross into a new month and year', () => {
  const list = [expense('2026-12-27', 1), expense('2026-12-28', 100), expense('2027-01-03', 40)]
  const week = summarizePeriod(list, 'week', '2027-01-01', '2027-02-01')
  expect(week).toMatchObject({ start: '2026-12-28', end: '2027-01-03', total: 14000, average: 2000 })
})

test('current periods average over the days so far', () => {
  const list = [expense('2026-12-28', 90), expense('2026-12-01', 200)]
  expect(summarizePeriod(list, 'week', '2026-12-30', '2026-12-30').average).toBe(3000)
  expect(summarizePeriod(list, 'month', '2026-12-10', '2026-12-10').average).toBe(2900)
})

test('categories are largest first without zeros, and days include zeros', () => {
  const list = [
    expense('2026-12-21', 10, 'food'),
    expense('2026-12-22', 50, 'bills'),
    expense('2026-12-22', 5, 'food'),
  ]
  const week = summarizePeriod(list, 'week', '2026-12-21', '2026-12-28')
  expect(week.byCategory).toEqual([
    { id: 'bills', total: 5000 },
    { id: 'food', total: 1500 },
  ])
  expect(week.byDay.map((d) => d.total)).toEqual([1000, 5500, 0, 0, 0, 0, 0])
})

test('expenses come back newest first', () => {
  const [a, b, c] = [expense('2026-12-21', 1), expense('2026-12-22', 2), expense('2026-12-22', 3)]
  expect(summarizePeriod([a, b, c], 'month', '2026-12-01', '2026-12-28').expenses).toEqual([c, b, a])
})

test('moving between periods', () => {
  expect(shiftPeriod('month', '2026-03-31', -1).slice(0, 7)).toBe('2026-02')
  expect(shiftPeriod('week', '2026-12-28', -1)).toBe('2026-12-21')
  expect(shiftPeriod('day', '2026-12-31', 1)).toBe('2027-01-01')
})

test('the period containing today is the latest', () => {
  expect(isLatestPeriod('month', '2026-12-01', '2026-12-28')).toBe(true)
  expect(isLatestPeriod('week', '2026-12-27', '2026-12-28')).toBe(false)
  expect(isLatestPeriod('day', '2026-12-28', '2026-12-28')).toBe(true)
})

test('monthly totals include months with nothing spent', () => {
  const list = [expense('2026-12-05', 10), expense('2026-10-05', 20)]
  expect(monthlyTotals(list, '2026-12', 3)).toEqual([
    { month: '2026-10', total: 2000 },
    { month: '2026-11', total: 0 },
    { month: '2026-12', total: 1000 },
  ])
})
