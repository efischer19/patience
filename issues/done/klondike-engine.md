# Klondike game engine in src/core

Opened 2026-11-29. Needs: agent
Priority: now
Blocked by: [scaffold](../done/scaffold.md)

## Why

The game rules, independent of the UI, per [ADR-003](../../meta/adr/ADR-003-pure-core-seeded-deals.md).

## Done when

- Card, pile and state types; a seeded PRNG + Fisher–Yates; `deal(seed, { drawCount: 1 | 3 })`.
- `legalMoves(state)`, `applyMove(state, move)` (returns a new state or an error), for: draw from stock, recycle waste, waste→tableau/foundation, tableau→tableau (runs), tableau→foundation, foundation→tableau; auto-flip of exposed cards.
- `isWon`, `canAutoComplete`, `autoCompleteMoves`, and `bestDestination(state, from)` for tap-to-move.
- `isGameState(value)` guard for data from storage.
- Unit tests for each rule, reproducibility of a seed, and a full auto-completed game.

## Notes
- Undo is in `src/core/history.ts` (a capped stack of earlier states). Undo counts as a move.
- Moves between foundations are refused. Tap-to-move never moves a king from the bottom of one column to another empty one.

Resolved: 2026-11-29, branch `agent/klondike-engine`: rules, deal, undo, auto-complete, tap-to-move, storage guard; 22 tests.

## For the reviewer

- **What:** Klondike as pure functions over an immutable, JSON state (ADR-003). Covers `deal`, `applyMove`, `legalMoves`, `isWon`, `canAutoComplete`/`autoCompleteMoves`, `bestDestination` (tap-to-move), undo history, and `isGame` guards for saved games (ADR-002's stand-in for Zod).
- **Check:** `src/core/klondike.ts:118` is the move-validation order. `src/core/klondike.ts:183`: draw three puts the last-drawn card on top, and recycling restores the original stock order. `src/core/history.ts:29`: undo counts as a move, which is a judgement call. `src/core/guard.ts:38`: a saved state must hold each of the 52 cards exactly once.
- **Tested:** `npm test` gives 22 passing. That includes 50 seeds × 300 random legal moves, with every state re-checked by the guard.
- **On merge:** nothing visible yet. The UI comes next.
- **Left:** draw-3 UI and scoring (a later issue), and the variant interface (`more-variants`).
- Manual: none
