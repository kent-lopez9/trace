import type { Item, Member, Part, Split } from '../domain/groups'
import { formatPesos, MAX_CENTAVOS, parsePesos } from '../domain/money'
import { MAX_SHARES, sharersOf } from '../domain/split'
import { editableAmount } from '../components/useAmount'
import { memberName } from './groupWords'

/** What is typed for each person, by member id. */
export type Texts = Record<string, string>

export interface Problem {
  problem: string
}

export const isProblem = (value: object): value is Problem => 'problem' in value

/** Why typed pesos can't be used, or null. Blank and zero are fine: they leave someone out. */
export function amountProblem(text: string, max = MAX_CENTAVOS): string | null {
  const plain = text.replaceAll(/[₱,\s]/g, '')
  if (text.trim() === '') return null
  if (/^-/.test(plain)) return "Amounts can't be below zero."
  if (!/^\d+(\.\d*)?$/.test(plain)) return 'Type numbers only, such as 120.50.'
  if (/\.\d{3}/.test(plain)) return 'Use at most two decimals.'
  // Some phones type a comma for decimals, which would be read as thousands.
  if (/,(?!\d{3}(\D|$))/.test(text)) return 'Use a point for centavos, such as 120.50.'
  if (/^0+(\.0*)?$/.test(plain) || parsePesos(text, max) !== null) return null
  return `Use at most ${formatPesos(max)}.`
}

/** The amounts typed for each person, leaving out anyone blank. */
export function readParts(texts: Texts, members: Member[]): Part[] | Problem {
  const bad = members.find((m) => amountProblem(texts[m.id] ?? '') !== null)
  if (bad) return { problem: `Check the amount for ${memberName(bad)}.` }
  return members.flatMap((m) => {
    const amount = parsePesos(texts[m.id] ?? '')
    return amount === null ? [] : [{ memberId: m.id, amount }]
  })
}

export const textsOf = (parts: Part[]): Texts =>
  Object.fromEntries(parts.map((p) => [p.memberId, editableAmount(p.amount)]))

/** A typed number of shares, or null when it can't be used. Blank is none. */
export function readShares(text: string): number | null {
  const plain = text.trim()
  if (!/^\d*$/.test(plain)) return null
  return Number(plain) <= MAX_SHARES ? Number(plain) : null
}

/** What the split dialog holds. Each kind keeps its own part, so switching loses nothing. */
export interface SplitFields {
  kind: Split['kind']
  sharers: string[]
  exact: Texts
  shares: Texts
  items: Item[]
}

export function fieldsOf(split: Split): SplitFields {
  const sharers = sharersOf(split)
  return {
    kind: split.kind,
    sharers,
    exact: split.kind === 'exact' ? textsOf(split.parts) : {},
    shares: Object.fromEntries(
      split.kind === 'shares'
        ? split.weights.map((w) => [w.memberId, String(w.shares)])
        : sharers.map((id) => [id, '1']),
    ),
    items: split.kind === 'items' ? split.items : [],
  }
}

/** The people the chosen kind of split counts. */
export function chosenIn({ kind, sharers, exact, shares, items }: SplitFields): string[] {
  const filled = (texts: Texts, empty: RegExp) =>
    Object.keys(texts).filter((id) => !empty.test(texts[id]!.trim()))
  switch (kind) {
    case 'equal':
      return sharers
    case 'exact':
      return filled(exact, /^$/)
    case 'shares':
      return filled(shares, /^0*$/)
    case 'items':
      return [...new Set(items.flatMap((item) => item.memberIds))]
  }
}

/** Items without anyone who has been removed from the group since they were chosen. */
export function itemsAmong(items: Item[], members: Member[]): Item[] {
  const here = (id: string) => members.some((m) => m.id === id)
  return items.map((item) =>
    item.memberIds.every(here) ? item : { ...item, memberIds: item.memberIds.filter(here) },
  )
}

/** The split as chosen, or what is wrong with it. */
export function readSplit(fields: SplitFields, members: Member[]): Split | Problem {
  switch (fields.kind) {
    case 'equal': {
      const memberIds = members.map((m) => m.id).filter((id) => fields.sharers.includes(id))
      if (memberIds.length === 0) return { problem: 'Choose at least one person.' }
      return { kind: 'equal', memberIds }
    }
    case 'exact': {
      const parts = readParts(fields.exact, members)
      if (isProblem(parts)) return parts
      if (parts.length === 0) return { problem: 'Type an amount for at least one person.' }
      return { kind: 'exact', parts }
    }
    case 'shares': {
      const typed = members.map((m) => ({ m, shares: readShares(fields.shares[m.id] ?? '') }))
      const bad = typed.find(({ shares }) => shares === null)
      if (bad) return { problem: `Check the shares for ${memberName(bad.m)}.` }
      const weights = typed.flatMap(({ m, shares }) => (shares ? [{ memberId: m.id, shares }] : []))
      if (weights.length === 0) return { problem: 'Give at least one person a share.' }
      return { kind: 'shares', weights }
    }
    case 'items': {
      const items = itemsAmong(fields.items, members)
      if (items.length === 0) return { problem: 'Add at least one item.' }
      const nobody = items.findIndex((item) => item.memberIds.length === 0)
      if (nobody >= 0) {
        return { problem: `Choose who shared ${items[nobody]!.name || `item ${nobody + 1}`}.` }
      }
      return { kind: 'items', items }
    }
  }
}

/** Compares choices by what they hold. */
export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
