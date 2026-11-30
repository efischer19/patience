# Scaffold the build, tests and CI

Opened 2026-11-29. Needs: agent
Priority: now

## Why

Nothing builds yet. Every later issue needs `npm run build`, `npm test` and a CI check to land on.

## Done when

- `package.json` with `build`, `typecheck`, `test`, `serve` scripts; `typescript` is the only dependency (dev).
- `tsconfig.json` (strict, `ES2022` modules, `lib: DOM`) compiles `src/` to `dist/`; a test config compiles `src/` + `test/` to `dist-test/`.
- `scripts/build.mjs` copies `public/` into `dist/` (Node standard library only).
- `scripts/serve.mjs`: a tiny static server for local play (standard library only).
- `.github/workflows/ci.yml` runs `npm ci`, typecheck, test and build on PRs.
- A placeholder `public/index.html` loads `main.js`.

## Notes
