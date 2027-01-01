// Works out the final case from case.json alone and writes answers.json.
// Uses nothing from the app. All amounts are whole centavos.
// Run: node e2e/final-case/answers.mjs
import { readFileSync, writeFileSync } from 'node:fs'

const read = (name) => new URL(name, import.meta.url)
const data = JSON.parse(readFileSync(read('case.json'), 'utf8'))
const names = data.members.map((m) => m.name)
const owner = data.members.find((m) => m.owner).name

const sum = (list) => list.reduce((a, b) => a + b, 0)
const perPerson = (f) => Object.fromEntries(names.map((n) => [n, f(n)]))
function check(ok, message) {
  if (!ok) throw new Error(message)
}

// Each share is rounded down, then the leftover centavos go out one each in list order.
function divide(total, weights) {
  const all = BigInt(sum(Object.values(weights)))
  const people = names.filter((n) => (weights[n] ?? 0) > 0)
  const result = perPerson(() => 0)
  for (const n of people) result[n] = Number((BigInt(total) * BigInt(weights[n])) / all)
  const left = total - sum(Object.values(result))
  check(left >= 0 && left < people.length, 'Unexpected leftover')
  for (const n of people.slice(0, left)) result[n] += 1
  return result
}

const equally = (total, people) => divide(total, Object.fromEntries(people.map((n) => [n, 1])))

function itemSums(items) {
  const parts = items.map((item) => equally(item.amount, item.people))
  return perPerson((n) => sum(parts.map((p) => p[n])))
}

function sharesOf({ amount, split }) {
  if (split.kind === 'equal') return equally(amount, split.people)
  if (split.kind === 'shares') return divide(amount, split.shares)
  if (split.kind === 'exact') return perPerson((n) => split.amounts[n] ?? 0)
  if (split.kind === 'items') return divide(amount, itemSums(split.items))
  throw new Error(`Unknown split: ${split.kind}`)
}

const expenses = data.expenses.map((e) => {
  const shares = sharesOf(e)
  check(sum(e.payers.map((p) => p.amount)) === e.amount, `${e.description}: payers do not match the total`)
  check(sum(Object.values(shares)) === e.amount, `${e.description}: shares do not match the total`)
  const answer = { description: e.description, amount: e.amount, category: e.category, shares }
  if (e.split.kind === 'items') {
    answer.itemSums = itemSums(e.split.items)
    answer.serviceCharge = e.amount - sum(e.split.items.map((i) => i.amount))
  }
  return answer
})

const totalPaid = perPerson((n) =>
  sum(data.expenses.flatMap((e) => e.payers).filter((p) => p.name === n).map((p) => p.amount)),
)
const totalShare = perPerson((n) => sum(expenses.map((e) => e.shares[n])))

// The couple counts as one unit, in the place of its first member.
const units = names
  .filter((n) => n !== data.couple[1])
  .map((n) => (n === data.couple[0] ? data.couple : [n]))
const unitName = (members) => members.join(' & ')

// Every way to choose `size` entries from a list.
function* choose(list, size, start = 0) {
  if (size === 0) return yield []
  for (let i = start; i <= list.length - size; i++)
    for (const rest of choose(list, size - 1, i + 1)) yield [list[i], ...rest]
}

// Given which units pay each other, work out the amounts, or return null if it can't settle.
// A unit with only one remaining link must clear its whole balance over that link.
// Links that form a loop are skipped: one link of a loop can always be dropped, so the
// same result would already have been found with fewer payments.
function settleOver(links, balances) {
  const left = { ...balances }
  let open = [...links]
  const payments = []
  while (open.length) {
    const end = Object.keys(left).find((u) => open.filter((l) => l.includes(u)).length === 1)
    if (!end) return null
    const link = open.find((l) => l.includes(end))
    const other = link.find((u) => u !== end)
    const amount = left[end]
    if (amount === 0) return null
    payments.push(
      amount < 0 ? { from: end, to: other, amount: -amount } : { from: other, to: end, amount },
    )
    left[other] += amount
    left[end] = 0
    open = open.filter((l) => l !== link)
  }
  return Object.values(left).every((v) => v === 0) ? payments : null
}

// Try no payments, then every possible single payment, every pair of payments, and so on.
function fewestPayments(balances) {
  const links = [...choose(Object.keys(balances), 2)]
  for (let count = 0; count <= links.length; count++) {
    const found = [...choose(links, count)].map((l) => settleOver(l, balances)).filter(Boolean)
    if (found.length) return { fewestPayments: count, waysToDoIt: found.length, payments: found[0] }
  }
  throw new Error('Balances do not add up to zero')
}

function standings(payments) {
  const moved = (n, side) => sum(payments.filter((p) => p[side] === n).map((p) => p.amount))
  const people = perPerson((n) => totalPaid[n] - totalShare[n] + moved(n, 'from') - moved(n, 'to'))
  const byUnit = Object.fromEntries(units.map((u) => [unitName(u), sum(u.map((n) => people[n]))]))
  check(sum(Object.values(people)) === 0, 'Balances do not add up to zero')
  return { balances: { people, units: byUnit }, ...fewestPayments(byUnit) }
}

const byCategory = {}
for (const e of expenses)
  if (e.shares[owner]) byCategory[e.category] = (byCategory[e.category] ?? 0) + e.shares[owner]

const answers = {
  expenses,
  totalPaid,
  totalShare,
  ...standings([]),
  ownerSpending: { name: owner, total: totalShare[owner], byCategory },
  afterPartPayment: { partPayment: data.partPayment, ...standings([data.partPayment]) },
}
writeFileSync(read('answers.json'), JSON.stringify(answers, null, 2) + '\n')
