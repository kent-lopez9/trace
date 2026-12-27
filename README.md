# Trace

A simple expense tracker that shows what you have left this month. It installs to a phone's home screen, works offline, and keeps your expenses on your phone.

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

The promotion page is `site/index.html`. The app used to be at the main address, so `site/sw.js` moves phones that opened it there over to `/app/`. Keep that file.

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
