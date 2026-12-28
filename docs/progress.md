# Progress: Trace groups

**Now:** M1, T3 (bottom bar, group page, equal split)
**Next:** T4 (your share on Home, History and Insights)
**Branch:** `group-splitting`, from GitHub's `main` at `138650f`
**Last updated:** 2026-12-29

[Scope](superpowers/specs/2026-12-29-trace-groups-design.md) · [Plan](superpowers/plans/2026-12-29-trace-groups.md) · [Mockups](mockups/trace-groups.html)

## Milestones
- [ ] M1: a simple group works from start to finish (T1-T4). T1 and T2 passed 2026-12-29
- [ ] M2: every way to split and settle (T5-T8)
- [ ] M3: proof, then ready for Trace Test (T9-T11)

## Baseline
99 unit tests and 15 whole-app tests passed at `138650f`.

## Decisions since the plan was approved
- While a group exists its live share always counts, not a kept copy, so spending can't go out of date.
- Saving applies only the person's edit to the latest stored group, so an old form can't undo another tab's work.
- One payment can be at most ₱10 billion, so sums stay exact.

## Waiting on the owner
- Nothing right now.

## Rules for this work
- Commits are credited only to the owner.
- Never push, publish or deploy without asking. Trace Test comes before the real app.
