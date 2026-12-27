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

## Test site

Every change to `main` is tested and then published to `/trace/test/` on GitHub Pages. The test site is called "Trace Test" and keeps its own expenses, apart from the real app.

Rehearse it on your computer:

```bash
TRACE_SITE=test npm run e2e
```

Check the published one:

```bash
TRACE_SITE=test TRACE_URL=https://<account>.github.io/trace/test/ npm run e2e
```

## Install it on a phone

- **iPhone:** open the address in Safari, tap Share (it may be in the menu beside the address), then Add to Home Screen. Do this before adding expenses.
- **Android:** open the address in Chrome, tap the menu, then Add to Home screen.

## Feedback form

"Send feedback" in Settings opens the Google Form set in `src/config.ts`. Leave it empty to hide the button.
