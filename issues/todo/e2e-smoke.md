# Playwright smoke test

Opened 2026-11-29. Needs: agent
Priority: later
Blocked by: [playable-ui](playable-ui.md)

## Why

Unit tests cover the rules, not whether the page loads and a card can be moved.

## Done when

- `@playwright/test` as a dev dependency (the reason goes in the commit), one test: load, make a tap move and a keyboard move, undo, reload offline.
- Runs in CI.

## Notes
