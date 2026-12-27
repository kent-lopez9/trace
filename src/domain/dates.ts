const pad = (n: number) => String(n).padStart(2, '0')

export function toDateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Noon avoids clock changes ever moving a date to its neighbour. */
export function fromDateKey(date: string): Date {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y!, m! - 1, d, 12)
}

export function isDateKey(text: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(text) && toDateKey(fromDateKey(text)) === text
}

export function monthOf(date: string): string {
  return date.slice(0, 7)
}

export function addDays(date: string, n: number): string {
  const d = fromDateKey(date)
  d.setDate(d.getDate() + n)
  return toDateKey(d)
}

export function addMonths(month: string, n: number): string {
  const d = fromDateKey(`${month}-01`)
  d.setMonth(d.getMonth() + n)
  return monthOf(toDateKey(d))
}

export function daysInMonth(month: string): number {
  return dayOfMonth(addDays(`${addMonths(month, 1)}-01`, -1))
}

export function dayOfMonth(date: string): number {
  return Number(date.slice(8))
}

export function weekStart(date: string): string {
  return addDays(date, -((fromDateKey(date).getDay() + 6) % 7))
}
