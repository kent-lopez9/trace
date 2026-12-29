import { OWNER_ID, type Group } from '../domain/groups'
import { group, groupExpense, member } from '../test-data'

/** The trip in the mockups, for tests: five people, one couple, three expenses. */
export function baguio(changes: Partial<Group> = {}): Group {
  const everyone = [OWNER_ID, 'ben', 'carla', 'dana', 'eli']
  const paidBy = (memberId: string, pesos: number) => [{ memberId, amount: pesos * 100 }]
  return group({
    id: 'trip',
    members: [
      member(OWNER_ID),
      member('ben', { name: 'Ben' }),
      member('carla', { name: 'Carla' }),
      member('dana', { name: 'Dana', unit: 'couple' }),
      member('eli', { name: 'Eli', unit: 'couple' }),
    ],
    expenses: [
      groupExpense(2500, everyone, {
        id: 'bus',
        description: 'Bus tickets',
        category: 'transport',
        date: '2026-12-26',
        payers: paidBy('ben', 2500),
      }),
      groupExpense(100, [OWNER_ID, 'ben', 'carla'], {
        id: 'strawberries',
        description: 'Strawberries',
        date: '2026-12-26',
        payers: paidBy('carla', 100),
      }),
      groupExpense(1000, everyone, { id: 'market', description: 'Dinner at the market' }),
    ],
    ...changes,
  })
}
