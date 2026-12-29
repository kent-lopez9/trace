interface Balance {
  id: string
  amount: number
}

interface Transfer {
  from: string
  to: string
  amount: number
}

/** The exact answer doubles in work with each person, so larger groups skip it. */
const MAX_EXACT = 10

/** The position of the highest amount, the earliest one if several are equal. */
function largest(amounts: number[]): number {
  return amounts.reduce((best, amount, i) => (amount > amounts[best]! ? i : best), 0)
}

/**
 * The largest debt pays the largest amount owed until nothing is left. Every payment settles
 * someone and the last settles two, so this never needs more than one fewer than the people.
 */
function largestFirst(balances: Balance[]): Transfer[] {
  const debtors = balances.filter((b) => b.amount < 0)
  const creditors = balances.filter((b) => b.amount > 0)
  const owes = debtors.map((b) => -b.amount)
  const owed = creditors.map((b) => b.amount)
  const transfers: Transfer[] = []
  while (owes.some((n) => n > 0)) {
    const d = largest(owes)
    const c = largest(owed)
    const amount = Math.min(owes[d]!, owed[c]!)
    transfers.push({ from: debtors[d]!.id, to: creditors[c]!.id, amount })
    owes[d]! -= amount
    owed[c]! -= amount
  }
  return transfers
}

/**
 * Splits people into as many sets as possible that each add up to zero, since each set saves
 * a payment. A set of people is a number whose bits are their places in the list.
 *
 * When several answers are equally good, the first person left in the list picks their set:
 * the one that doesn't need the latest person in the list, then the next latest, and so on.
 */
function zeroSumSets(balances: Balance[]): Balance[][] {
  const everyone = (1 << balances.length) - 1
  const sums = [0n]
  const most = [0] // the most zero-sum sets that fit in each set of people
  for (let set = 1; set <= everyone; set++) {
    let fit = 0
    balances.forEach((b, i) => {
      const bit = 1 << i
      if (!(set & bit)) return
      sums[set] = sums[set ^ bit]! + BigInt(b.amount)
      fit = Math.max(fit, most[set ^ bit]!)
    })
    most[set] = sums[set] === 0n ? fit + 1 : fit
  }

  const sets: Balance[][] = []
  let left = everyone
  while (left) {
    const first = left & -left
    let set = first
    // Counting up reaches the sets without later people first. `left` itself always fits.
    while (
      (set & left) !== set ||
      !(set & first) ||
      sums[set] !== 0n ||
      most[left ^ set] !== most[left]! - 1
    ) {
      set++
    }
    sets.push(balances.filter((_, i) => set & (1 << i)))
    left ^= set
  }
  return sets
}

/**
 * The payments that bring every balance to zero. Above zero is owed money, below zero owes.
 * It is the fewest possible for up to 10 people who aren't settled yet, and at most one fewer
 * than the people above that. The same list always gives the same payments.
 */
export function settle(balances: Balance[]): Transfer[] {
  if (!balances.every((b) => Number.isSafeInteger(b.amount))) {
    throw new RangeError('Balances must be whole centavos')
  }
  // BigInt because many large balances can add up past what a number holds exactly.
  if (balances.reduce((total, b) => total + BigInt(b.amount), 0n) !== 0n) {
    throw new RangeError('Balances must add up to zero')
  }
  const unsettled = balances.filter((b) => b.amount !== 0)
  if (unsettled.length > MAX_EXACT) return largestFirst(unsettled)
  return zeroSumSets(unsettled).flatMap(largestFirst)
}
