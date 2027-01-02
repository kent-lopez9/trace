import { expect, test } from 'vitest'
import { OWNER_ID } from '../domain/groups'
import { spendingOf } from '../domain/spending'
import { expense, group, groupExpense } from '../test-data'
import { makeSpreadsheet, spreadsheetText } from './spreadsheet'

const HEADINGS = 'Date,Category,Amount,Note,Group,Full bill'
/** The rows under the headings. Only for text without line breaks inside a note. */
const rows = (text: string) => text.split('\r\n').slice(1, -1)

test('lists expenses oldest first, as plain numbers', () => {
  const text = spreadsheetText([
    expense('2026-12-28', 1234567.5, 'bills', 'Rent'),
    expense('2026-12-01', 15, 'transport'),
    expense('2026-12-01', 0.05, 'food', 'Candy'),
  ])
  expect(text).toBe(
    `\uFEFF${HEADINGS}\r\n` +
      '2026-12-01,Transport,15.00,,,\r\n' +
      '2026-12-01,Food,0.05,Candy,,\r\n' +
      '2026-12-28,Bills,1234567.50,Rent,,\r\n',
  )
})

test('a group expense counts only your share, beside the full bill', () => {
  const bill = groupExpense(100, [OWNER_ID, 'ben', 'carla'], { description: 'Dinner' })
  const spending = spendingOf([expense('2026-12-28', 150, 'food', 'Lunch')], [group({ expenses: [bill] })])
  expect(rows(spreadsheetText(spending))).toEqual([
    '2026-12-27,Food,33.34,Dinner,Baguio trip,100.00',
    '2026-12-28,Food,150.00,Lunch,,',
  ])
})

test('commas, quotes, line breaks and ñ in a note stay in one cell', () => {
  const text = spreadsheetText([expense('2026-12-01', 1, 'food', 'Piña, "large"\nand ice')])
  expect(text).toContain('1.00,"Piña, ""large""\nand ice",,\r\n')
})

test.each(['=1+1', '+63 load', '-5', '@home', ' =1+1', '\t=1+1'])(
  'a note or group name like %j cannot run as a formula',
  (words) => {
    const bill = groupExpense(3, [OWNER_ID, 'ben', 'carla'], { description: words })
    const spending = spendingOf([], [group({ name: words, expenses: [bill] })])
    expect(rows(spreadsheetText(spending))).toEqual([`2026-12-27,Food,1.00,'${words},'${words},3.00`])
  },
)

test('a month gets only its own expenses, and the file is named after it', async () => {
  const spending = [expense('2026-11-30', 1), expense('2026-12-01', 2), expense('2026-12-31', 3)]
  const file = makeSpreadsheet(spending, '2026-12-31', 'month')!
  expect(file.name).toBe('trace-expenses-2026-12.csv')
  expect(file.type).toBe('text/csv')
  expect(rows(await file.text())).toEqual(['2026-12-01,Food,2.00,,,', '2026-12-31,Food,3.00,,,'])
})

test('everything includes every month', async () => {
  const file = makeSpreadsheet([expense('2025-01-01', 1), expense('2026-12-01', 2)], '2026-12-31', 'all')!
  expect(file.name).toBe('trace-expenses-all-2026-12-31.csv')
  expect(rows(await file.text())).toHaveLength(2)
})

test('there is no file when there is nothing to put in it', () => {
  expect(makeSpreadsheet([], '2026-12-31', 'all')).toBeNull()
  expect(makeSpreadsheet([expense('2026-11-30', 1)], '2026-12-31', 'month')).toBeNull()
})
