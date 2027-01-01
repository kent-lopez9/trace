import { addDays, fromDateKey, monthOf } from './domain/dates'

/** "1 expense", "3 expenses". */
export const count = (n: number, thing: string) => `${n} ${thing}${n === 1 ? '' : 's'}`

const format = (date: string, options: Intl.DateTimeFormatOptions) =>
  fromDateKey(date).toLocaleDateString('en-US', options)

export const longDay = (date: string) =>
  format(date, { weekday: 'long', month: 'long', day: 'numeric' })

export const shortWeekday = (date: string) => format(date, { weekday: 'short' })

/** "Dec 28", with the year only when it isn't this one. */
export function shortDate(date: string, today: string): string {
  const year = date.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric'
  return format(date, { month: 'short', day: 'numeric', year })
}

export function dayLabel(date: string, today: string): string {
  if (date === today) return 'Today'
  if (date === addDays(today, -1)) return 'Yesterday'
  return shortDate(date, today)
}

/** "December", with the year only when it isn't this one. */
export function monthLabel(month: string, today: string): string {
  const year = month.slice(0, 4) === monthOf(today).slice(0, 4) ? undefined : 'numeric'
  return format(`${month}-01`, { month: 'long', year })
}

export const shortMonth = (month: string) => format(`${month}-01`, { month: 'short' })
