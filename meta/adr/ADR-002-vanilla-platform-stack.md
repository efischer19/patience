# ADR-002: Vanilla web platform, TypeScript via tsc, no runtime dependencies

Status: Accepted (2026-11-29)

## Context
The maintainer wants few or no dependencies, and prefers [Modern Web Guidance](https://github.com/GoogleChrome/modern-web-guidance-src) over earlier habits where they differ. Earlier TypeScript repos (scrymat) used Preact, Vite, Zod and Vitest. A card game's UI is a few dozen elements; today's platform (`<dialog>`, popover, Pointer Events, View Transitions, container queries, `light-dark()`) covers what a framework was used for.

## Decision
- Strict TypeScript, compiled by `tsc` straight to ES modules that the browser loads as-is. No bundler, no UI framework.
- **No runtime dependencies.** Dev dependencies: `typescript`, `@types/node` for the tests (and `@playwright/test` when E2E lands).
- Unit tests with `node:test` against the compiled output, instead of Vitest.
- Data from storage is checked by small hand-written type guards in `src/core/`, instead of Zod. The guard and the type sit side by side in one file so they're reviewed together.
- Look up UI patterns in Modern Web Guidance before writing them. Browser support: Baseline widely available freely; newly available only feature-detected with a fallback of 20 lines or fewer, no polyfills.

## Consequences
- `npm ci` installs one package; there's nothing to update at runtime and little for Dependabot to do.
- Hand-written guards can drift from their types; keeping them in the same file and testing them is the mitigation.
- The TypeScript fragment's Vitest and Zod lines don't apply here; `AGENTS.md` says so.
