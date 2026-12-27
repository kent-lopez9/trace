import { expect, test, vi } from 'vitest'
import { appData, expense } from '../test-data'
import { emptyData, loadData, saveData, STORAGE_KEY, validateData } from './storage'

test('what is saved loads back the same', () => {
  const data = appData({ name: 'Alex', expenses: [expense('2026-12-28', 150)] })
  expect(saveData(data)).toBe(true)
  expect(loadData()).toEqual({ ok: true, data })
})

test('a first visit starts empty', () => {
  expect(loadData()).toEqual({ ok: true, data: emptyData() })
})

test('damaged data is reported and left alone', () => {
  localStorage.setItem(STORAGE_KEY, '{oops')
  expect(loadData()).toEqual({ ok: false, raw: '{oops' })
  expect(localStorage.getItem(STORAGE_KEY)).toBe('{oops')
})

test('a refused save returns false', () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('full', 'QuotaExceededError')
  })
  expect(saveData(emptyData())).toBe(false)
})

test('blocked storage still lets the app open', () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new DOMException('blocked', 'SecurityError')
  })
  expect(loadData()).toEqual({ ok: true, data: emptyData() })
})

test.each([
  ['a negative amount', { amount: -1 }],
  ['a fraction of a centavo', { amount: 1.5 }],
  ['an unknown category', { category: 'crypto' }],
  ['an impossible date', { date: '2026-02-30' }],
])('refuses an expense with %s', (_, change) => {
  const bad = { ...appData(), expenses: [{ ...expense('2026-12-28', 1), ...change }] }
  expect(validateData(bad)).toBeNull()
})

test('refuses a budget that is not a real amount or month', () => {
  expect(validateData({ ...appData(), budgets: { '2026-13': 100 } })).toBeNull()
  expect(validateData({ ...appData(), budgets: { '2026-12': 'lots' } })).toBeNull()
})
