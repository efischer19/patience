# Scaffold the build, tests and CI

Opened 2026-11-29. Needs: agent
Priority: now

## Why

Nothing builds yet. Every later issue needs `npm run build`, `npm test` and a CI check to land on.

## Done when

- `package.json` with `build`, `typecheck`, `test`, `serve` scripts; `typescript` and `@types/node` are the only (dev) dependencies.
- `tsconfig.json` (strict, `ES2022` modules, `lib: DOM`) compiles `src/` to `dist/`; a test config compiles `src/` + `test/` to `dist-test/`.
- `scripts/build.mjs` copies `public/` into `dist/` (Node standard library only).
- `scripts/serve.mjs`: a tiny static server for local play (standard library only).
- `.github/workflows/ci.yml` runs `npm ci`, typecheck, test and build on PRs.
- A placeholder `public/index.html` loads `main.js`.

## Notes
- Also brought in the seeded PRNG (`src/core/rng.ts`) from klondike-engine so the test runner has something real to run.
- `tsconfig.test.json` compiles `src/core` with no DOM lib, so the compiler enforces "core has no DOM".

Resolved: 2026-11-29, branch `agent/scaffold`: tsc build, node:test, local server, CI.

## For the reviewer

- **What:** the toolchain. `tsc` compiles `src/` to `dist/`, `scripts/build.mjs` copies `public/` in and stamps `__BUILD_ID__`, `scripts/serve.mjs` serves `dist/` locally, and CI runs typecheck, test and build.
- **Check:** `tsconfig.test.json:4`: core is compiled without the DOM lib, so a DOM call in `src/core` fails the typecheck. `scripts/serve.mjs:24`: the path-traversal guard. `package.json:10`: the test glob.
- **Tested:** `npm run typecheck`, `npm test` (4 passing), `npm run build`, and curl against `npm run serve` (200 for `/` and `/main.js`; 404 for `/../package.json`).
- **On merge:** nothing deploys yet (no deploy workflow). CI runs on `main`.
- **Left:** everything after scaffold. The PRNG landed early, here.
- Manual: none
