# ADR-003: A pure game core with seeded deals

Status: Accepted (2026-11-29)

## Context
Undo, saving, auto-complete, tests, and (later) other variants are all simpler when the game is plain data plus pure functions, as scrymat's core showed. Sharing "deal #1234" needs the shuffle to be reproducible.

## Decision
- `src/core/` holds the game: cards, the deal, legal moves, applying a move, win detection, auto-complete. It has no DOM or browser globals.
- State is an immutable, JSON-serialisable object. `applyMove(state, move)` returns a new state or an error; undo is a stack of earlier states.
- Deals come from our own seeded PRNG (mulberry32) plus Fisher–Yates, keyed by a 32-bit deal number. We don't reuse any product's deal numbering.

## Consequences
- The UI only renders state and turns input into moves.
- Changing the PRNG or shuffle changes every deal number's meaning, so it needs a new ADR.
