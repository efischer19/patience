# Klondike game engine in src/core

Opened 2026-11-29. Needs: agent
Priority: now
Blocked by: [scaffold](scaffold.md)

## Why

The game rules, independent of the UI, per [ADR-003](../../meta/adr/ADR-003-pure-core-seeded-deals.md).

## Done when

- Card, pile and state types; a seeded PRNG + Fisher–Yates; `deal(seed, { drawCount: 1 | 3 })`.
- `legalMoves(state)`, `applyMove(state, move)` (returns a new state or an error), for: draw from stock, recycle waste, waste→tableau/foundation, tableau→tableau (runs), tableau→foundation, foundation→tableau; auto-flip of exposed cards.
- `isWon`, `canAutoComplete`, `autoCompleteMoves`, and `bestDestination(state, from)` for tap-to-move.
- `isGameState(value)` guard for data from storage.
- Unit tests for each rule, reproducibility of a seed, and a full auto-completed game.

## Notes
