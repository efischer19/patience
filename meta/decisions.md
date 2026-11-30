# Decision index

One line per decision in `meta/adr/`. They are history: read one only when a task touches it.

| ADR | Status | Summary |
| :--- | :--- | :--- |
| [ADR-001](adr/ADR-001-static-pwa-on-s3.md) | Accepted | A static, offline-first PWA at `patience.eric-fischer.codes`: S3 (private) behind CloudFront, deployed from GitHub Actions with OIDC. |
| [ADR-002](adr/ADR-002-vanilla-platform-stack.md) | Accepted | Strict TypeScript compiled by `tsc` to plain ES modules; no bundler, no framework, no runtime dependencies; `node:test`; Modern Web Guidance over older habits. |
| [ADR-003](adr/ADR-003-pure-core-seeded-deals.md) | Accepted | Pure game core (`src/core/`) as immutable state + moves, with our own seeded PRNG so a deal number reproduces a deal. |
| [ADR-004](adr/ADR-004-one-table-many-variants.md) | Proposed | One JSON table state for every game; each variant (Klondike, FreeCell, Spider) supplies its piles, deck and rules through a `Variant` interface. |
