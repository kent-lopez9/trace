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

## Put it online

`npm run build` creates a `dist` folder. Upload it to any static host with an `https` address.

## Install it on a phone

- **iPhone:** open the address in Safari, tap Share (it may be in the menu beside the address), then Add to Home Screen. Do this before adding expenses.
- **Android:** open the address in Chrome, tap the menu, then Add to Home screen.

## Feedback form

"Send feedback" in Settings opens the Google Form set in `src/config.ts`. Leave it empty to hide the button.
