# Trace

A simple expense tracker that shows what you have left this month and splits shared costs with a group. It installs to a phone's home screen, works offline, and keeps everything on your phone.

## Groups

After a trip or a meal, one or two people have often paid for everyone. Make a group, add people by name, then add what each person paid for. Trace shows who owes whom and suggests who should pay whom.

- **Split your way:** equally, by exact amounts, by shares, or item by item for a receipt. Couples can settle as one.
- **One person keeps the record.** The others don't need Trace. Tap the share button to send them the result as a message.
- **Everything stays on your phone.** The others see only what you send them.
- **Only your own share counts as your spending.** If you pay ₱1,000 and five people split it equally, ₱200 comes off your budget. Paying someone back, or being paid back, changes nothing there.

## Backups

"Back up" in Settings saves one file with your expenses, budget, name, appearance and groups.

- An older Trace refuses a backup that has groups, and says it is from a newer version. Without groups, the backup still works there.
- Restoring a backup that has groups replaces everything on the phone, including its groups.
- Backups made before groups existed still restore. They replace your personal expenses and settings, and leave your current groups alone.

## Spreadsheet export

"Export to spreadsheet" in Settings saves this month's expenses, or all of them, as a CSV file for Excel or Google Sheets. Group expenses count only your share, with the full bill beside it. This file can't be restored into Trace, so keep using "Back up" to protect your data.

## Run it

Needs [Node.js](https://nodejs.org).

```bash
npm install
npm run dev
```

## Test it

```bash
npm test
npx playwright install chromium
npm run e2e
```

`npm run e2e` tests the whole app in a browser. Two of its tests need explaining:

- **The final case** enters a full group trip and compares every result with answers worked out without the app's code. The files are in `e2e/final-case`, and `working.md` there shows the working.
- **The update-in-place test** builds the version from before groups, then updates it. It needs the full git history, so it is skipped in a shallow clone, such as the one GitHub's checks use.

## Test site on GitHub Pages

Every change to `main` is tested and then published to `/trace/test/` on GitHub Pages. The test site is called "Trace Test" and keeps its own expenses, apart from the real app.

Rehearse it on your computer:

```bash
TRACE_SITE=test npm run e2e
```

Check the published one:

```bash
TRACE_SITE=test TRACE_URL=https://<account>.github.io/trace/test/ npm run e2e
```

## Publish to Cloudflare

Two sites, published by hand from your computer to a free Cloudflare account. Pushing to `main` does not update them. Each keeps its own expenses, apart from each other and from the GitHub Pages one. The settings are in `wrangler.jsonc`.

- **Trace**: https://trace.kent-lopez.workers.dev/ is the promotion page, and the app is at https://trace.kent-lopez.workers.dev/app/
- **Trace Test**, for trying changes first: https://trace-test.kent-lopez.workers.dev/

Sign in once. This asks only for the access it needs, and you approve it in the browser:

```bash
npx wrangler@4.177.0 login --device --scopes account:read user:read workers:write workers_scripts:write
```

Publish or update Trace Test:

```bash
npm test
TRACE_SITE=test npm run e2e
npx wrangler@4.177.0 deploy --env test
```

Publish or update the real Trace:

```bash
npm test
npm run e2e
npx wrangler@4.177.0 deploy --env=""
```

The promotion page is `site/index.html`. When a release adds something people will notice, show it as a feature box there. The app used to be at the main address, so `site/sw.js` moves phones that opened it there over to `/app/`. Keep that file.

The `e2e` command also builds the version that `deploy` uploads. Stop if a test fails. Check the published sites:

```bash
TRACE_SITE=test TRACE_URL=https://trace-test.kent-lopez.workers.dev/ npm run e2e
TRACE_URL=https://trace.kent-lopez.workers.dev/app/ npm run e2e
```

If signing in or uploading times out, try another internet connection.

Phones that already have it installed pick up the new version the next time or two they open it online.

## Install it on a phone

- **iPhone:** open the address in Safari, tap Share (it may be in the menu beside the address), then Add to Home Screen. Do this before adding expenses.
- **Android:** open the address in Chrome, tap the menu, then Add to Home screen.

## Feedback form

"Send feedback" in Settings opens the Google Form set in `src/config.ts`. Leave it empty to hide the button.
