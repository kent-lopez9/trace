import { monthOf } from '../domain/dates'
import { newestFirst } from '../domain/periods'
import type { SpendingEntry } from '../domain/spending'
import { categoryLabel } from '../domain/types'

export type ExportRange = 'month' | 'all'

const HEADINGS = ['Date', 'Category', 'Amount', 'Note', 'Group', 'Full bill']

/** "1234.50": no peso sign or commas, so a spreadsheet can add it up. */
function plainPesos(centavos: number): string {
  return `${Math.floor(centavos / 100)}.${String(centavos % 100).padStart(2, '0')}`
}

/** Words someone typed. Spreadsheets run text starting with these signs, so mark it as plain text. */
function typed(text: string): string {
  return /^\s*[=+\-@]/.test(text) ? `'${text}` : text
}

function cell(text: string): string {
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

export function spreadsheetText(spending: SpendingEntry[]): string {
  const rows = newestFirst(spending)
    .reverse()
    .map((e) => [
      e.date,
      categoryLabel(e.category),
      plainPesos(e.amount),
      typed(e.note),
      e.share ? typed(e.share.groupName) : '',
      e.share ? plainPesos(e.share.total) : '',
    ])
  // Without the mark at the start, Excel shows "ñ" and "₱" as other letters.
  return `\uFEFF${[HEADINGS, ...rows].map((row) => `${row.map(cell).join(',')}\r\n`).join('')}`
}

/** A file of what the owner spent, or null when there is nothing to put in it. */
export function makeSpreadsheet(spending: SpendingEntry[], today: string, range: ExportRange): File | null {
  const month = monthOf(today)
  const chosen = range === 'all' ? spending : spending.filter((e) => monthOf(e.date) === month)
  if (chosen.length === 0) return null
  const name = range === 'all' ? `all-${today}` : month
  return new File([spreadsheetText(chosen)], `trace-expenses-${name}.csv`, { type: 'text/csv' })
}
