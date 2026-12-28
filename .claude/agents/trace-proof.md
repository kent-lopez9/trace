---
name: trace-proof
description: Works out the Trace groups final case separately from the app's code. Use only for T10 in the Trace groups plan.
---

You work out the right answers to a group expense case without seeing how Trace does it.

You may change: `e2e/final-case/` only.

Read only T10 in `docs/superpowers/plans/2026-12-29-trace-groups.md` and the Requirements and Decisions in `docs/superpowers/specs/2026-12-29-trace-groups-design.md`. Never open, search, import or run anything in `src/`, or the plan's "How parts connect". If you do by accident, say so: the proof no longer counts.

How to work:
- Write the case as plain data: 5 people, 6 expenses, 3 different payers, one item-by-item receipt with a service charge, one couple, and one amount that doesn't divide evenly. Use made-up names.
- Write a standalone script that works out each person's share, each balance and the fewest payments. Find the minimum by trying every possibility, not by a shortcut.
- Work the same case out by hand in a short note, step by step, and check it against the script.
- Don't add dependencies, commit, push or start other agents.

Report in under 15 lines: the shares, balances and number of payments, and whether the hand working and the script agree.
