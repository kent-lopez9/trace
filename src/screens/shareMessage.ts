import { unitBalances, type Unit } from '../domain/balances'
import { OWNER_ID, type Group, type Member } from '../domain/groups'
import { formatPesos } from '../domain/money'
import { suggestPayments } from '../domain/payments'
import { cleanName, sameName, settleTitle, unitName } from './groupWords'

/** How the owner is called where they act, as in "I owe", and where they don't, as in "pays me". */
interface OwnerWords {
  subject: string
  object: string
}

const FIRST_PERSON: OwnerWords = { subject: 'I', object: 'me' }

/** Readers don't have Trace, so the owner is never "you" and never mistaken for someone else. */
function ownerWords(ownerName: string, members: Member[]): OwnerWords {
  const others = members.filter((m) => m.id !== OWNER_ID)
  const taken = (name: string) => others.some((m) => sameName(m.name, name))
  const name = cleanName(ownerName)
  if (name === '' || sameName(name, 'You')) {
    return taken('me') || taken('I') ? { subject: 'The sender', object: 'the sender' } : FIRST_PERSON
  }
  const shown = taken(name) ? `${name} (me)` : name
  return { subject: shown, object: shown }
}

/** A group's result as plain text that makes sense to someone who has never seen Trace. */
export function shareMessage(group: Group, ownerName: string): string {
  const { name, members } = group
  const owner = ownerWords(ownerName, members)
  // "Ben & I" reads better than "I & Ben".
  const ordered =
    owner === FIRST_PERSON
      ? [...members.filter((m) => m.id !== OWNER_ID), ...members.filter((m) => m.id === OWNER_ID)]
      : members
  const nameOf = (unit: Unit, part: keyof OwnerWords) =>
    unitName(unit, ordered, (m) => (m.id === OWNER_ID ? owner[part] : m.name))
  /** The form of a verb after these people: for one person, for several, or for "I". */
  const verb = (unit: Unit, one: string, several: string, first: string) => {
    if (unit.memberIds.length > 1) return several
    return unit.id === OWNER_ID && owner === FIRST_PERSON ? first : one
  }

  const payments = suggestPayments(group)
  if (payments?.length === 0) return `${name}\n\n${settleTitle(0)}.`

  const balances = unitBalances(group)
    .sort((a, b) => b.amount - a.amount)
    .map(({ unit, amount }) => {
      const who = nameOf(unit, 'subject')
      if (amount === 0) return `${who} ${verb(unit, 'is', 'are', 'am')} settled up`
      const pesos = formatPesos(Math.abs(amount))
      return amount > 0
        ? `${who} ${verb(unit, 'is', 'are', 'am')} owed ${pesos}`
        : `${who} ${verb(unit, 'owes', 'owe', 'owe')} ${pesos}`
    })
  const plan = payments?.map(
    ({ from, to, amount }) =>
      `${nameOf(from, 'subject')} ${verb(from, 'pays', 'pay', 'pay')} ${nameOf(to, 'object')} ${formatPesos(amount)}`,
  )
  return [
    name,
    ...(plan ? ['', `${settleTitle(plan.length)}:`, ...plan] : []),
    '',
    'Balances:',
    ...balances,
  ].join('\n')
}
