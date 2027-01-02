# Progress: Trace groups

**Now:** all 11 tasks are done and every requirement passed its final check
**On Trace Test:** groups published to Cloudflare 2027-01-01, the double tap fix 2027-01-02
**Owner's phone check:** works well on Trace Test, 2027-01-01
**On the real app:** groups published to Cloudflare 2027-01-01, the double tap fix 2027-01-02, both with the owner's approval. To undo only the fix: `npx wrangler@4.177.0 rollback ed74aa17-13c7-4bf1-882d-ded6de4296d0 --env=""`. To go back to before groups, use `7b61965d-bd96-4969-9506-2ece2e7d6954` instead
**On GitHub:** groups added to `main` 2027-01-01, the double tap fix 2027-01-02, both with the owner's approval. Each push also publishes the GitHub Pages test site
**Promotion page:** headline and tab title "Yours and ours, traced.", with groups shown as three animated features and the spreadsheet export as a fourth, published 2027-01-02 with the owner's approval. To remove only the spreadsheet feature box: `npx wrangler@4.177.0 rollback 49186268-906b-413f-a0ca-0781778eb006 --env=""`. To bring the old headline back: `npx wrangler@4.177.0 rollback 8c09793b-e620-4585-8496-5dc00a0b96ff --env=""`
**Welcome screen:** now says "Yours and ours, traced" and mentions splitting bills, published to Trace Test, the real app and `main` 2027-01-02 with the owner's approval. To undo only this: `npx wrangler@4.177.0 rollback ac45b280-17ee-44d6-816b-b87506145fec --env=""`. The older versions above undo this too
**Spreadsheet export:** in Settings, works well on the owner's phone. Published to Trace Test, the real app and `main` 2027-01-02 with the owner's approval. To undo only this: `npx wrangler@4.177.0 rollback d2057b77-1104-4bd5-a8b5-0ee9e1f71862 --env=""`. The older versions above undo this too
**Next:** try the double tap fix on a real phone, then the small choices under "Waiting on the owner"
**Branch:** all work is in `main`
**Last updated:** 2027-01-02

[Scope](superpowers/specs/2026-12-29-trace-groups-design.md) · [Plan](superpowers/plans/2026-12-29-trace-groups.md) · [Mockups](mockups/trace-groups.html)

## Milestones
- [x] M1: a simple group works from start to finish, checked 2026-12-29
- [x] M2: every way to split and settle, checked 2027-01-01
- [x] M3: proof, then ready for Trace Test, checked 2027-01-01

## Baseline
99 unit tests and 15 whole-app tests passed at `138650f`.

## Decisions since the plan was approved
- While a group exists its live share always counts, not a kept copy, so spending can't go out of date.
- Saving applies only the person's edit to the latest stored group, so an old form can't undo another tab's work.
- One payment can be at most ₱10 billion, so sums stay exact.
- Someone who leaves stays in their couple until separated. Deleting a group offers Undo.
- Two original whole-app tests failed on a month's last day, when "left" equals "per day". They now read the card itself.
- A shared message uses the owner's name from Settings, or "me", never "you". Undoing the removal of a payment always restores it, even if that is now too much; Trace then shows the extra as owed back.
- Amounts that don't match the bill can be kept in the form, but Save refuses and says the difference. A bill never follows its items unless the person ticks the box.
- Above 10 people or units, a part payment can make the suggested list longer, though never above n - 1. T7 must not promise otherwise.
- GitHub runs the unit tests with `TRACE_SITE=test`. Before pushing, run `TRACE_SITE=test npm test` as well as `npm test`.
- The double tap protection is shared by every screen and form, so a second tap can't reach the screen that opens after Save, Delete or Close.
- After a reload, closing a form returns to the previous screen instead of always Home.

## Waiting on the owner
- Confirm the one exception to "a payment can't be larger than suggested": undoing the removal of a payment always puts it back.
- Decide whether GitHub's checks should download the full history (`fetch-depth: 0` in `test-site.yml`). Without it, the update-in-place test is skipped there.
- Time adding a group expense, and try Back, Close, the share sheet and the phone keyboard on a real iPhone.

## Rules for this work
- Commits are credited only to the owner.
- Never push, publish or deploy without asking. Trace Test comes before the real app.
