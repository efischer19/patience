# Patience

A free, offline-first solitaire game that runs in your browser and installs to your home screen: Klondike (draw one or three), FreeCell, and Spider (one, two or four suits).

**Play:** <https://patience.eric-fischer.codes> *(not live yet)*

- No account, no ads, no tracking.
- Works offline after the first visit.
- Drag, tap or keyboard: every move can be made without a mouse, and with a screen reader.
- Saves your game as you play; keeps statistics per game on your device.
- Our own card designs. The rules of solitaire games are traditional; this project copies no existing product's art or look.

## Develop

```sh
npm ci
npm run build      # compile to dist/
npm test           # unit tests (node:test)
npm run serve      # http://localhost:8000
```

No runtime dependencies, no bundler: see [ADR-002](meta/adr/ADR-002-vanilla-platform-stack.md). Decisions are indexed in [meta/decisions.md](meta/decisions.md), and the work queue is in [issues/](issues/).

## Licence

[MIT](LICENSE).
