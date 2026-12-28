import { TEST_SITE } from '../config'
import { isDateKey } from '../domain/dates'
import {
  OWNER_ID,
  type Group,
  type GroupExpense,
  type GroupsData,
  type Item,
  type Member,
  type Part,
  type Payment,
  type Split,
  type Weight,
} from '../domain/groups'
import { checkExpense } from '../domain/split'
import { CATEGORIES } from '../domain/types'
import { isRecord } from './storage'

// Apart from personal data, because earlier versions of Trace would erase groups kept inside it.
export const GROUPS_KEY = TEST_SITE ? 'trace-groups-test' : 'trace-groups'

/** Far above any real payment. Without a limit, balances could pass what a number holds exactly. */
export const MAX_PAYMENT = 1_000_000_000_000

export type GroupsResult =
  | { state: 'ok'; data: GroupsData }
  | { state: 'unreadable'; raw: string }
  /** Saved by a later version of Trace. Reopening the app gets that version. */
  | { state: 'newer' }
  | { state: 'blocked' }

/** What is stored now, telling "nothing there" apart from having no groups. */
export function readStoredGroups(): GroupsResult | 'nothing' {
  let raw: string | null
  try {
    raw = localStorage.getItem(GROUPS_KEY)
  } catch {
    return { state: 'blocked' }
  }
  if (raw === null) return 'nothing'
  try {
    const value: unknown = JSON.parse(raw)
    if (isRecord(value) && typeof value.version === 'number' && value.version > 1) {
      return { state: 'newer' }
    }
    const data = validateGroups(value)
    if (data) return { state: 'ok', data }
  } catch {
    // Not JSON: reported below.
  }
  return { state: 'unreadable', raw }
}

export function readGroups(): GroupsResult {
  const stored = readStoredGroups()
  return stored === 'nothing' ? { state: 'ok', data: { version: 1, groups: [] } } : stored
}

export function saveGroups(data: GroupsData): boolean {
  // One bad group would make all of them unreadable the next time Trace opens.
  if (!validateGroups(data)) return false
  try {
    localStorage.setItem(GROUPS_KEY, JSON.stringify(data))
    return true
  } catch {
    return false
  }
}

const isText = (value: unknown): value is string => typeof value === 'string'
const isDate = (value: unknown) => isText(value) && isDateKey(value)

function isListOf<T>(value: unknown, check: (item: unknown) => item is T): value is T[] {
  return Array.isArray(value) && value.every(check)
}

function allDifferent(list: { id: string }[]): boolean {
  return new Set(list.map((x) => x.id)).size === list.length
}

function isMember(value: unknown): value is Member {
  return (
    isRecord(value) &&
    isText(value.id) &&
    isText(value.name) &&
    (value.unit === null || isText(value.unit)) &&
    typeof value.left === 'boolean'
  )
}

// These check only the shape. checkExpense then checks the amounts and people.
const isPart = (value: unknown): value is Part =>
  isRecord(value) && isText(value.memberId) && typeof value.amount === 'number'

const isWeight = (value: unknown): value is Weight =>
  isRecord(value) && isText(value.memberId) && typeof value.shares === 'number'

const isItem = (value: unknown): value is Item =>
  isRecord(value) &&
  isText(value.id) &&
  isText(value.name) &&
  typeof value.amount === 'number' &&
  isListOf(value.memberIds, isText)

function isSplit(value: unknown): value is Split {
  if (!isRecord(value)) return false
  switch (value.kind) {
    case 'equal':
      return isListOf(value.memberIds, isText)
    case 'exact':
      return isListOf(value.parts, isPart)
    case 'shares':
      return isListOf(value.weights, isWeight)
    case 'items':
      return isListOf(value.items, isItem) && allDifferent(value.items)
    default:
      return false
  }
}

function isGroupExpense(value: unknown): value is GroupExpense {
  return (
    isRecord(value) &&
    isText(value.id) &&
    isText(value.description) &&
    typeof value.amount === 'number' &&
    isDate(value.date) &&
    CATEGORIES.some((c) => c.id === value.category) &&
    isListOf(value.payers, isPart) &&
    isSplit(value.split) &&
    Number.isFinite(value.createdAt)
  )
}

function isPayment(value: unknown): value is Payment {
  return (
    isRecord(value) &&
    isText(value.id) &&
    isText(value.from) &&
    isText(value.to) &&
    value.from !== value.to &&
    // Not limited like an expense: what someone owes can add up from several.
    Number.isInteger(value.amount) &&
    (value.amount as number) > 0 &&
    (value.amount as number) <= MAX_PAYMENT &&
    isDate(value.date) &&
    Number.isFinite(value.createdAt)
  )
}

function isGroup(value: unknown): value is Group {
  if (!isRecord(value) || !isText(value.id) || !isText(value.name)) return false
  if (!Number.isFinite(value.createdAt)) return false
  const { members, expenses, payments } = value
  if (!isListOf(members, isMember) || !allDifferent(members)) return false
  const known = new Set(members.map((m) => m.id))
  if (!known.has(OWNER_ID)) return false
  if (!isListOf(expenses, isGroupExpense) || !isListOf(payments, isPayment)) return false
  return (
    expenses.every((e) => checkExpense(e, members) === null) &&
    payments.every((p) => known.has(p.from) && known.has(p.to)) &&
    allDifferent(payments)
  )
}

export function validateGroups(value: unknown): GroupsData | null {
  if (!isRecord(value) || value.version !== 1) return null
  const { groups } = value
  if (!isListOf(groups, isGroup) || !allDifferent(groups)) return null
  // Across all groups, because the ids of the owner's shares are made from them.
  if (!allDifferent(groups.flatMap((g) => g.expenses))) return null
  return { version: 1, groups }
}
