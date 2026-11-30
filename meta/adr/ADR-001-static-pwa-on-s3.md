# ADR-001: A static PWA on S3 behind CloudFront

Status: Accepted (2026-11-29)

## Context
Patience is a single-player card game. It needs no server: everything happens in the browser, and it should work offline once loaded. The maintainer already runs a static PWA (scrymat) on S3 + CloudFront deployed from GitHub Actions, and owns `eric-fischer.codes`.

## Decision
- Serve `dist/` from a **private** S3 bucket through CloudFront with Origin Access Control, at `patience.eric-fischer.codes` (ACM certificate in `us-east-1`).
- Deploy from `.github/workflows/deploy.yml` on push to `main`, using GitHub OIDC to assume a narrowly-scoped IAM role. No long-lived AWS keys.
- Cache: `index.html`, `sw.js` and `manifest.webmanifest` short or no-cache; everything else long-lived, with the service worker's cache name stamped per build.
- The repo is public on GitHub (MIT), since it doesn't run at home.

## Consequences
- No backend to keep up, and hosting costs cents.
- No cross-device sync: saved games and stats are per browser.
- The AWS and DNS setup is done by hand once; `docs/deployment.md` has the steps.
