# Trace: design

Status: approved 2026-12-28, including the additions (logo, name, feedback, dark mode, day/week views).

Updated 2027-01-01 for groups: the bottom bar, Settings button, Home, Add, History, Insights, closing a form, backup, data safety and the logo's place. Everything else about groups is in [the groups design](2026-12-29-trace-groups-design.md).

Pictures: [first six screens](../../mockups/trace-screens.html), [additions](../../mockups/trace-additions.html). The additions page wins where they differ. For the bottom bar and the Settings button, the [group mockups](../../mockups/trace-groups.html) (option B) win over both.

Items marked **(proposed)** are Claude's calls, open to correction. The rest was decided by the owner.

## Intent

Trace is a simple, friendly expense tracker for one person. Opening it should answer "how much can I still spend this month?" at a glance. Installed on a phone's home screen, it should look and behave like an app.

## Goals

- Show what is left of the monthly budget first.
- Make adding an expense quick: amount, category, save.
- Open full screen from the home screen, with its own icon, and work offline.
- Keep expenses on the phone. No login, no server. Anyone else who opens Trace gets their own separate data on their own phone.

## Not included (proposed)

Income, bank connections, reminders, multiple users (a group is one person's record, and the others are only names in it), sync between devices, multiple currencies.

## What would make it a failure (proposed)

- Adding an expense feels like filling in a form.
- Expenses are lost without warning.
- The status is hard to understand or wrong.

## Approaches considered

| Approach | Trade-off |
|---|---|
| Plain web files | Least to maintain, but harder to manage as features grow |
| **React (chosen by the owner)** | Easier to extend, but more setup and libraries to update |

## Screens

A bottom bar holds Home, History, a central Add button, Insights and Groups. Settings is a button beside the logo on those four screens, but not inside a group.

**Welcome (first open only)**
- Three short steps: what Trace does, "What should we call you?", then the monthly budget. Name and budget can each be skipped.
- The name is used in the Home greeting, stays on the phone, and can be changed in Settings. Without one, the greeting has no name.

**Home**
- A greeting and today's date.
- A green card: amount left this month, status label, and a bar showing spent against budget.
- Safe amount to spend per day.
- The most recent expenses, with a link to History.
- Your share of group expenses counts in these amounts and appears among the recent expenses. If groups can't be read, Home says your share isn't being counted.
- With no budget set, the card asks for one. Expenses can still be added.

**Add / edit expense**
- Amount on a built-in number pad with a rounded key for each number (option A on the [keypad page](../../mockups/trace-keypad.html)), category, date (today by default), optional note.
- Save stays usable; pressing it with no amount or category explains what is missing.
- Inside a group, the Add button adds to that group. Everywhere else it adds a personal expense.
- Closing a form returns to the screen it was opened from, even after a reload. If it was opened directly from its address, a personal expense closes to Home and a group expense to its group.

**History**
- Expenses grouped by day, newest first, one month at a time.
- Tap one to edit or delete it. Deleting offers Undo.
- Your share of a group expense is listed too, with the group's name and the full bill. Tapping it opens the group expense.

**Insights**
- A Day / Week / Month switch, with arrows to move between periods. Future periods cannot be opened.
- Day: total, this month's daily average, and that day's expenses.
- Week: total, average per day, a bar for each day, and category amounts. Tapping a bar opens that day (proposed).
- Month: donut chart with the total, category amounts, and bars comparing recent months.
- Your share of group expenses is included in every period. Month also shows how much came from groups.

**Groups**
- Split shared expenses and see who owes whom. See [the groups design](2026-12-29-trace-groups-design.md).

**Settings**
- Name and monthly budget.
- Appearance: Use phone (default), Light or Dark.
- Backup and restore.
- Export to spreadsheet: this month or everything, as a CSV file for Excel or Google Sheets. Amounts are what counts as your spending, so a group expense has your share, with the group and full bill beside it. It can't be restored into Trace.
- Send feedback, and how to add Trace to the home screen.

**Feedback**
- "Send feedback" opens a short Google Form. Answers collect in a Google Sheet that only the owner can see unless they share it.
- Questions (proposed): star rating (required), "What's working well?", "What should be better?", and an optional contact.
- The form does not require sign-in or collect email addresses automatically.
- Trace sends nothing itself: no name, budget or expenses. Opening the form needs internet.
- The form is live. Its link is in `src/config.ts`.

## Rules (proposed)

- **Left** = budget minus this month's expenses.
- **Per day** = left divided by days remaining, counting today, rounded down. Hidden when nothing is left.
- **Steady pace** = budget x day of month / days in month.
- **On track:** spent is at or below steady pace.
- **Careful:** spent is above steady pace but not above the budget.
- **Over budget:** spent is above the budget. Shows how much over.
- A budget carries into later months until changed. Changing it does not alter past months.
- Weeks run Monday to Sunday and may cross months.
- Averages divide by days elapsed, counting today, not by the full period.
- The budget stays monthly. Day and Week show spending, not separate budgets.
- Months follow the phone's local calendar. Future dates are not allowed.
- Amounts are pesos, stored as whole centavos to avoid rounding errors. They must be above zero.
- Categories are fixed: Food, Transport, Bills, Shopping, Health, Fun, Other.

## Data safety (proposed)

- Data lives in the browser's local storage, in a versioned format.
- If saving fails, the app says so and keeps what was typed.
- Backup downloads one file. Restore checks the file, shows how many expenses and groups it holds, and asks before replacing current data.
- Name and appearance are included in the backup.
- Groups are included too. Older versions of Trace refuse a backup with groups and say it is from a newer version. A backup without groups works in both.
- Restoring a backup without groups leaves the current groups alone, and Trace says so first.
- Groups are saved under their own key, apart from personal data. Unreadable groups never block personal expenses.
- Unreadable stored data is never silently overwritten.
- On iPhone, the installed app may not share data with Safari, so the install instructions say to install before adding expenses.

## Look

Direction chosen by the owner from a reference image: modern, clean, deep green on soft off-white, a bold balance card, rounded shapes and a donut chart. It is inspiration, not a copy: no Send, Convert, Cards or brand logos. Exact values below are proposed.

| Name | Colour | Use |
|---|---|---|
| Forest | `#12402F` | Balance card, main actions, selected tab |
| Leaf | `#4B9A6C` | Charts |
| Mint | `#BFDDB5` | On track label and progress on green |
| Sage | `#E3EDE1` | Quiet panels, icon backgrounds |
| Off-white | `#F7F7F2` | Background |
| White | `#FFFFFF` | Lists, bottom bar |
| Ink | `#14231C` | Text |
| Moss grey | `#58675E` | Secondary text |
| Amber | `#8A4B00` | Careful |
| Red | `#B3243C` | Over budget |

- Careful and Over budget labels sit on a pale tint so they stay readable on the green card.
- Typeface: Plus Jakarta Sans, bundled for offline use. Figtree, used in the mockups, has no peso sign.
- Chart categories are always labelled with names and amounts, never by colour alone.
- Status is always written in words, never shown by colour alone.
- Touch targets are at least 44px. Reduced motion and phone safe areas are respected.
- Dark appearance: near-black green background, dark green card, mint for actions. Follows the phone while running when set to Use phone.

## Logo

The owner chose option C, the bar: a bold T whose top is part filled, like the budget bar. It is drawn on the additions page. It becomes the home-screen icon and appears on the first-open screens and at the upper right of Home, History, Insights, Groups and Settings.

## Technology (proposed)

- React with TypeScript and Vite.
- `vite-plugin-pwa` for installing and offline use.
- Vitest and Testing Library for tests.
- No chart or component library; the donut and bars are simple drawings.
- Works on any free static host with a secure address. Host to be chosen before publishing.

## Done when

- Automated tests cover the budget rules, month boundaries, storage and restore.
- Adding, editing, deleting, undoing, backing up and restoring all work at phone size.
- The built app reloads with the network off.
- The owner installs it on their own phone and it opens full screen.
