# Playwright smoke test

Opened 2026-11-29. Needs: agent
Priority: now
Blocked by: [playable-ui](../done/playable-ui.md)

## Why

Unit tests cover the rules, not whether the page loads and a card can be moved.

## Done when

- `@playwright/test` as a dev dependency (the reason goes in the commit), one test: load, make a tap move and a keyboard move, undo, reload offline.
- Runs in CI.

## Notes
- `@playwright/test` is the reason for the third dev dependency: unit tests can't show that the page loads, takes input and works offline. Locally it drives the installed Chrome (`channel: "chrome"`); CI installs Playwright's Chromium.
- Three tests × two projects (desktop 1280×800, phone 390×844 with touch): tap + keyboard + undo + resume; offline reload; and a nearly-won game injected into storage that one tap auto-completes into the win dialog. That last one closes the gap left by playable-ui.

Resolved: 2026-11-29, branch `agent/e2e-smoke`: Playwright smoke tests, run in CI as their own job.

## For the reviewer

- **What:** `playwright.config.ts`, `e2e/smoke.spec.ts`, `tsconfig.e2e.json` (part of `npm run typecheck`), and an `e2e` job in `.github/workflows/ci.yml` that uploads traces on failure.
- **Check:** `e2e/smoke.spec.ts`, the injected near-won state, which must pass `isSavedGame`.
- **Tested:** `npm run e2e`, 6 passed locally; CI result on the PR.
- **On merge:** CI runs e2e on every PR (about a minute more).
- **Left:** a full-game keyboard-only run belongs to accessibility-audit.
- Manual: none
