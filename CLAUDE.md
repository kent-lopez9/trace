# Trace

## Overview
A simple expense tracker that installs to a phone's home screen and opens like an app. It answers "how much can I still spend this month?" at a glance. Personal project; anyone who opens it gets their own separate data on their own phone.

## Key docs
- Design: docs/superpowers/specs/2026-12-28-trace-design.md
- Plan: docs/superpowers/plans/2026-12-28-trace.md
- Screens: docs/mockups/trace-screens.html, docs/mockups/trace-additions.html (additions win where they differ)
- Groups: docs/superpowers/specs/2026-12-29-trace-groups-design.md, its plan, and docs/mockups/trace-groups.html
- Where things stand: docs/progress.md (read first)

## Stack
React, TypeScript, Vite, vite-plugin-pwa, Vitest, Playwright. No server.

## Commands
- Install: `npm install`
- Run: `npm run dev`
- Unit tests: `npm test`
- Build: `npm run build`
- Whole-app tests: `npm run e2e` (once: `npx playwright install chromium`)
- Test-site rehearsal: `TRACE_SITE=test npm run e2e` (builds to `_site/trace/test`)
- Redraw icons after changing `public/logo.svg`: `npm run icons`

## Structure
- `src/domain`: money, date and budget rules. Pure functions, no React.
- `src/data`: saving, backup and shared state.
- `src/screens`, `src/components`: what people see. No calculations here.
- `site`: the promotion page at the main address. The real build puts the app in `/app/` beside it.

## Hard constraints
- Store amounts as whole centavos, never decimals.
- Use local dates (`YYYY-MM-DD`). Never use `toISOString()` for them.
- Never overwrite unreadable saved data without asking.
- No network requests, analytics or logins. Expenses stay on the phone.
- Colours come from `src/styles/tokens.css` and must work in light and dark.
- All sites on one github.io account share local storage. Keep the test site's storage key separate.
- Effects must not return the result of browser calls like `scrollTo`: it can be a promise, which crashes React.
- Status is always written in words, not shown by colour alone.
- `trace-data` stays at version 1: older copies of the app offer to erase any other version. Groups are saved under their own key.
- Your share of a group expense is worked out by `spendingOf`, never saved as an expense, except when a deleted group's share is kept.
- Shares must match the total and group balances must add up to zero. Leftover centavos follow the group's list order.

## How to work in this repo
- Work one plan task at a time, tests first.
- Run the tests before saying something is done.
- Ask before adding a dependency, publishing, or changing the design.
- Commit after each working step.
- Work on a branch. Pushing to `main` publishes the GitHub Pages test site.
- Credit commits only to the owner, with no Claude co-author line.
- Use made-up names in tests and examples: the repo is public.
- For groups work, a builder from .claude/agents builds and trace-checker tests.
