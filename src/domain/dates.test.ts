import { expect, test } from 'vitest'
import { addDays, addMonths, daysInMonth, isDateKey, monthOf, toDateKey, weekStart } from './dates'

test('uses the local calendar just after midnight', () => {
  expect(toDateKey(new Date(2026, 11, 28, 0, 5))).toBe('2026-12-28')
})

test('knows month lengths and crosses years', () => {
  expect(daysInMonth('2028-02')).toBe(29)
  expect(addMonths('2026-12', 1)).toBe('2027-01')
  expect(addMonths('2026-01', -1)).toBe('2025-12')
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  expect(monthOf('2026-12-28')).toBe('2026-12')
})

test('weeks start on Monday', () => {
  expect(weekStart('2027-01-01')).toBe('2026-12-28')
  expect(weekStart('2026-12-28')).toBe('2026-12-28')
  expect(weekStart('2026-12-27')).toBe('2026-12-21')
})

test('recognises only real dates', () => {
  expect(isDateKey('2028-02-29')).toBe(true)
  for (const bad of ['2026-02-29', '2026-13-01', '2026-1-1', '', 'today']) {
    expect(isDateKey(bad)).toBe(false)
  }
})
