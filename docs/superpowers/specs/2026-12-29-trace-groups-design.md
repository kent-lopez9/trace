# Trace groups: scope

Status: scope, navigation (option B) and [build plan](../plans/2026-12-29-trace-groups.md) approved 2026-12-29.

Pictures: [group mockups](../../mockups/trace-groups.html).

Adds to [the Trace design](2026-12-28-trace-design.md), which still applies.

## Intent

After trips, meals and shared shopping, one or two people pay for everyone. Trace should show who owes whom, and why, without a spreadsheet. One person keeps the group's record on their phone and shares the result.

## Requirements

| ID | Requirement | Observable result |
|---|---|---|
| R1 | Create, rename and delete groups; add people by name | The owner is included automatically. Empty and duplicate names are explained |
| R2 | Add, edit and delete shared expenses | Each has a description, amount, date, category, payers and sharers. Several payers must add up to the total |
| R3 | Split equally, by exact amounts or by shares | ₱100 three ways gives ₱33.34, ₱33.33, ₱33.33. Leftover centavos follow the group's list order |
| R4 | Split item by item | Each item has its own people, and the receipt matches its total. A service charge or discount is shown and spread in proportion to what each person ordered |
| R5 | Couples and families as one unit | They have one balance and settle together. In an equal split each person counts, so a couple counts as two |
| R6 | Balances with the expenses behind them | Each balance opens the list that produces it. The group adds up to zero |
| R7 | Fewest payments | The true minimum for up to 10 people or units; above that, never more than the number minus one |
| R8 | Mark payments done, in part or in full, and undo | Balances update. Overpaying is explained |
| R9 | Share the result | Opens the share sheet, or copies the text where there isn't one |
| R10 | Only the owner's share is their spending | It counts on Home, History and Insights. Paying back or being paid back changes nothing there |
| R11 | Safe upgrade | See below. Tested with old data, old backups and the app as published on 2026-12-29 |
| R12 | Safe removal | A person with expenses or a balance gets a warning, then is marked as having left. Their history stays, so totals still hold |
| R13 | Safe group deletion | Trace warns, and offers to keep the owner's share as ordinary expenses so past months don't change |
| R14 | Fast entry | In a group: amount, description, Save. The owner paid, everyone shares and today are preset. The owner times it at under 20 seconds |
| R15 | Still Trace | Works offline, installs, fits a 320px screen, supports light and dark |
| R16 | Final proof | 5 people, 6 expenses, 3 payers, one itemised receipt, one couple and one uneven amount, worked out separately from the app's code, match |

## Decisions

- An equal split counts people, not units. For a ₱1,000 dinner with 5 people including a couple, everyone's share is ₱200 and the couple settles ₱400 together.
- If the owner is in a couple, their spending is their own share only.
- Every shared expense has a category, preset to the group's last choice, so Insights can place the owner's share.

- Groups takes the Settings spot in the bottom bar. Settings becomes a button beside the logo on the main screens.
- The + button adds to the group being viewed. Everywhere else it adds a personal expense.
- Suggested payments are worked out again after every change. The same balances always give the same suggestions.
- A payment can't be larger than the amount suggested. Trace says how much is left.
- Shares are whole numbers from 1 to 99.
- Every share is rounded down, then leftover centavos go out one each in the group's list order. On an itemised receipt this happens for each item first, then once more when the whole bill is spread by what each person ordered.
- If groups can't be read, Home says group shares aren't being counted.
- If an older copy of Trace meets newer group data, it asks the person to reopen the app and never offers to erase it.

## Safe upgrade

The published app handles newer data badly. Tested 2026-12-29:

| Change | What the published app does |
|---|---|
| Saved data becomes version 2 | Says it can't read the data and offers to erase it |
| Groups added inside version 1 | Silently deletes them on its next save |
| Groups saved under a separate key | Works normally and leaves them alone |

An older copy can still open after an update, such as in a second tab, or on phones that first used Trace at the main link. So:

- `trace-data` stays at version 1. Groups are saved under their own key with their own version number. The test site gets its own key too.
- The owner's share is worked out from groups, not saved a second time as an expense.
- Old backups still restore. They contain no groups, so current groups stay, and Trace says so first.
- Backups with groups are marked version 2, so an older app refuses them instead of dropping the groups. Backups without groups stay at version 1.
- Unreadable groups never block personal expenses and are never erased without asking.

## Not included

Accounts, a server or live sharing. Later: shared live groups, receipt scanning, several currencies, GCash links.
