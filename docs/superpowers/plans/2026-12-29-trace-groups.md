# Trace groups: plan

Approved 2026-12-29. What to build: [scope](../specs/2026-12-29-trace-groups-design.md). Pictures: [mockups](../../mockups/trace-groups.html). Where things stand: [progress](../../progress.md).

Only the main session edits this file. No new dependencies.

## How parts connect

These names are fixed. If one is wrong or unclear, report it instead of inventing another.

### Types: `src/domain/groups.ts`

```ts
export const OWNER_ID = 'me'

export interface Member {
  id: string            // OWNER_ID for the phone's owner, whose name is '' and is shown as "You"
  name: string
  unit: string | null   // members with the same value settle together
  left: boolean         // true once removed with history
}

export interface Part { memberId: string; amount: number }      // whole centavos, above zero
export interface Weight { memberId: string; shares: number }     // whole number, 1 to 99
export interface Item { id: string; name: string; amount: number; memberIds: string[] }

export type Split =
  | { kind: 'equal'; memberIds: string[] }
  | { kind: 'exact'; parts: Part[] }
  | { kind: 'shares'; weights: Weight[] }
  | { kind: 'items'; items: Item[] }

export interface GroupExpense {
  id: string
  description: string   // '' shows the category instead
  amount: number
  date: string          // YYYY-MM-DD
  category: CategoryId
  payers: Part[]        // adds up to amount
  split: Split
  createdAt: number
}

export interface Payment {
  id: string
  from: string          // member ids, so later changes to couples never break history
  to: string
  amount: number
  date: string
  createdAt: number
}

export interface Group {
  id: string
  name: string
  members: Member[]     // list order decides who gets leftover centavos
  expenses: GroupExpense[]
  payments: Payment[]
  createdAt: number
}

export interface GroupsData { version: 1; groups: Group[] }
```

### Rules: `src/domain`

| File | Exports |
|---|---|
| `split.ts` | `allocate(total: number, weights: number[]): number[]`; `sharesOf(expense, members): Map<string, number>`; `checkExpense(expense, members): ExpenseProblem \| null` |
| `balances.ts` | `unitsOf(group): Unit[]` where `Unit = { id: string; memberIds: string[] }` and `id` is its first member; `memberBalances(group): Map<string, number>`; `unitBalances(group): { unit: Unit; amount: number }[]`; `explain(group, unitId)`: `balance` is a number; `shares`, `paid`, `sent` and `received` are each `{ total, lines }`, with lines of `{ expense, amount }` or `{ payment, amount }` |
| `settle.ts` | `settle(balances: { id: string; amount: number }[]): { from: string; to: string; amount: number }[]` |
| `spending.ts` | `SpendingEntry = Expense & { share?: { groupId, groupName, expenseId, total } }`; `spendingOf(expenses: Expense[], groups: Group[]): SpendingEntry[]`; `shareId(expenseId): string` returning `share-<expenseId>` |

- A positive balance is owed money; a negative one owes. Balance = paid - share + sent - received.
- `allocate` rounds each share down, then gives leftover centavos one at a time in list order to people whose weight is above zero. It multiplies with `BigInt`: a large bill times a large weight passes `Number.MAX_SAFE_INTEGER`.
- `sharesOf` always works in the group's member order, whatever order the split lists people in.
- Items: split each item equally, add up each person's items, then `allocate` the receipt total by those sums. This spreads any service charge or discount in proportion.
- `settle` is exact for up to 10 non-zero balances: split them into as many zero-sum sets as possible, then use one payment fewer than each set's size. Above 10, match the largest amounts, never using more than n - 1. Results never depend on the input order of equal answers beyond list order.
- `spendingOf` skips a zero share. While a group expense exists, its live share counts and a personal expense with its `shareId` is left out, so it is never counted twice or out of date.
- The rules in `budget.ts` and `periods.ts` do not change. Callers pass them `spendingOf(...)`. Only their types may widen, so `newestFirst` and `summarizePeriod` keep the `share` details.

### Saving: `src/data`

| Item | Detail |
|---|---|
| Key | `GROUPS_KEY`: `trace-groups`, or `trace-groups-test` on the test site. Created on the first save, never before |
| `groupStorage.ts` | `readGroups(): { state: 'ok'; data } \| { state: 'unreadable'; raw } \| { state: 'newer' } \| { state: 'blocked' }`; `saveGroups(data): boolean`; `validateGroups(value): GroupsData \| null` |
| `GroupsProvider.tsx` | Inside `DataProvider`. `useGroups()` gives `{ state, groups, addGroup(group), changeGroup(id, edit: (group: Group) => Group), removeGroup(id, keepShare), startFresh(), replaceGroups(data) }`. Every action returns false when it could not be saved, starts from what is stored now, and hears changes from other tabs |
| `useSpending()` | `spendingOf` for the current data. Home, History and Insights read this |

- `trace-data` stays at version 1 and its code in `storage.ts` keeps its behaviour.
- `changeGroup` runs `edit` on the group as stored now, so a form that has been open for a while can't undo another tab's work. If another tab deleted the group, it is first saved back as it was, then changed; one deleted in this tab stays gone. Deleting an expense also clears its personal copy. `edit` must change only what the person changed, never return a copy held since the form opened. New ids come from `newId()`.
- `startFresh` erases only unreadable groups, never newer or blocked ones. Restoring version 2 is refused, with a reason, unless the current groups can be read.
- `removeGroup(id, true)` first saves the owner's shares as personal expenses with `shareId` ids, replacing older copies, then removes the group. If removing fails, those copies are taken back. `removeGroup(id, false)` also clears any such copies.
- Backup without groups: exactly today's version 1 file. With groups: `{ app: 'trace', data: { ...data, version: 2, groups: Group[] } }`, which the published app answers with "newer version".
- Restoring version 1 keeps current groups and says so. Restoring version 2 replaces both; if the second write fails, the first is put back.
- `validateGroups` refuses payers or exact parts that don't add up, unknown members, repeated ids, bad dates, categories or payments, and amounts that aren't whole centavos. A payment can be at most 1,000,000,000,000 centavos, so sums stay exact. Use `checkExpense` for the amount, payers and split. Items may differ from the total: the difference is a service charge or discount.

### Addresses

`groups`, `group/new`, `group/<id>`, `group/<id>/add`, `group/<id>/edit/<expenseId>`, `group/<id>/person/<unitId>`, `group/<id>/people`. An unknown one goes to `groups`.

### Look

Use the classes in `app.css` and the colours in `tokens.css`. Match the mockups. Who owes and who is owed is always in words. Touch targets are at least 44px. Every group screen needs an empty state and a "couldn't save" message (`SAVE_FAILED`).

## Risks

| Risk | How we find out early |
|---|---|
| An update loses someone's data | T2 tests against the published code, commit `138650f` |
| Splits or balances off by a centavo | Random tests in T1, separate answers in T10 |
| The add form gets slow or crowded | Equal split ships first, in T3, and the owner times it |

## Milestones

### M1: a simple group works from start to finish

Done when: a person can create a group, add an equal expense, see who owes whom, and see only their share on Home, History and Insights.

#### T1: splitting and balance rules
- Covers: R3, R4, R5, R6
- Agent: trace-rules
- Owns: `src/domain/{groups,split,balances,spending}.ts` and their tests
- Needs: none
- Done when: `npm test` passes with ₱100 three ways as 3334, 3333, 3333; ₱9,999,999.99 split by large weights exactly; and at least 2,000 random expenses of every kind whose shares match their totals and whose balances add up to zero

#### T2: group saving, backup and restore
- Covers: R11
- Agent: trace-data
- Owns: `src/data/`, `src/test-data.ts`, the restore dialog and wording in `src/screens/Settings.tsx` and its test
- Needs: T1
- Done when: tests cover old data, version 1 and 2 backups, unreadable, newer and blocked groups, failed saves and two tabs; and the code at `138650f`, run in a scratch copy, opens the new data, leaves `trace-groups` alone and refuses a version 2 backup

#### T3: groups in the bottom bar, group page and equal split
- Covers: R1, R2, R14, R15
- Agent: trace-screens
- Owns: `src/App.tsx`, `src/route.ts`, `src/components/`, `src/styles/app.css`, `src/screens/` and their tests
- Needs: T2
- Done when: tests create a group, explain empty and repeated names, add a dinner with only an amount, a description and Save, then edit and delete it with Undo; Settings opens from the button beside the logo; at 320px and in both themes nothing is cut off; and the Groups screen explains unreadable, newer and blocked groups, offering a download and a confirmed start-fresh only for unreadable ones

#### T4: your share on Home, History and Insights
- Covers: R10
- Agent: trace-screens
- Owns: `src/screens/{Home,History,Insights}.tsx`, `src/components/ExpenseRow.tsx` and tests
- Needs: T3
- Done when: a ₱1,000 dinner for 5 adds exactly ₱200 on all three, a payment changes none of them, a share row opens its group expense, and unreadable groups show the notice on Home

### M2: every way to split and settle

Done when: any split can be added, explained, settled and shared.

#### T5: fewest payments
- Covers: R7
- Agent: trace-rules
- Owns: `src/domain/settle.ts` and its test
- Needs: T1
- Done when: it matches a brute-force minimum written separately in the test on random groups of up to 7, 10 units settle in under 100 ms, 11 to 30 units never use more than n - 1, and every plan brings all balances to zero

#### T6: several payers and the other splits
- Covers: R2, R3, R4
- Agent: trace-screens
- Owns: the group expense form and its parts, tests, `app.css`
- Needs: T3. Can run beside T5
- Done when: tests save several payers, exact, shares and item-by-item splits; each mismatch says how much is missing or over; a service charge and a discount are shown and spread; editing brings every choice back

#### T7: balance details, payments, undo and sharing
- Covers: R6, R7, R8, R9
- Agent: trace-screens
- Owns: the group page, person page, payment dialog, share message, tests, `app.css`
- Needs: T5, T6
- Done when: tests mark a payment part paid and fully paid, refuse an overpayment with the amount left, undo each, show the expenses and payments that make up a balance, and share the message or copy it where sharing isn't available

#### T8: couples, people leaving and deleting groups
- Covers: R1, R5, R12, R13
- Agent: trace-screens
- Owns: the people page, group settings, tests, `app.css`
- Needs: T7
- Done when: tests pair and separate a couple, warn before removing someone with history and keep them as left, delete someone without history, rename a group, and delete a group with and without keeping your share while past months stay the same when it is kept; and an open split dialog stays truthful when another tab marks a sharer as left, and an open payment dialog does when someone in it joins or leaves a couple

### M3: proof, then ready for Trace Test

Done when: every requirement is met with proof, or needs the owner's own phone.

#### T9: whole-app tests
- Covers: R11, R14, R15
- Agent: trace-screens
- Owns: `e2e/`
- Needs: T8
- Done when: `npm run e2e` and `TRACE_SITE=test npm run e2e` pass, including groups offline, after a reload, at 320px, in both themes, through backup and restore, and with separate storage on the test site; and the published app updates in place to the new version with its data kept

#### T10: the final case
- Covers: R16
- Agent: trace-proof writes the case and answers; trace-screens enters it through the app
- Owns: trace-proof `e2e/final-case/`; trace-screens `e2e/final-case.spec.ts`
- Needs: T9
- Done when: the case has 5 people, 6 expenses, 3 payers, one itemised receipt, one couple and one uneven amount; the answers come from a script that never uses or reads `src/`; and the app shows the same shares, balances and number of payments

#### T11: README and design docs
- Covers: setup
- Agent: trace-screens
- Owns: `README.md`, `docs/superpowers/specs/2026-12-28-trace-design.md`
- Needs: T10
- Done when: they describe groups, the new backup rules and where Settings moved

## Coverage

| Requirement | Tasks |
|---|---|
| R1 | T3, T8 |
| R2 | T3, T6 |
| R3 | T1, T6 |
| R4 | T1, T6 |
| R5 | T1, T8 |
| R6 | T1, T7 |
| R7 | T5, T7 |
| R8, R9 | T7 |
| R10 | T4 |
| R11 | T2, T9 |
| R12, R13 | T8 |
| R14 | T3, T9 |
| R15 | T3, T9 |
| R16 | T10 |
