import { expect, test } from 'vitest'
import { formatPesos, parsePesos } from './money'

test.each([
  ['150', 15000],
  ['0.1', 10],
  ['1,234.50', 123450],
  ['9999999.99', 999999999],
  ['5.', 500],
  ['₱20,000', 2000000],
])('reads %s as centavos', (text, centavos) => {
  expect(parsePesos(text)).toBe(centavos)
})

test.each(['', '0', '-5', '1.234', 'abc', '10000000', '.'])('refuses "%s"', (text) => {
  expect(parsePesos(text)).toBeNull()
})

test('shows centavos only when there are some', () => {
  expect(formatPesos(845000)).toBe('₱8,450')
  expect(formatPesos(15050)).toBe('₱150.50')
})
