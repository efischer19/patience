# ADR-004: One table state, many variants

Status: Proposed (2026-11-29)

## Context
Patience started as Klondike only, with a state shaped for Klondike (stock, waste, four foundations, seven columns). FreeCell needs free cells and eight columns; Spider needs two decks, eight foundations and ten columns. The UI, storage, undo and stats should not fork per game.

## Decision
- One JSON state shape for every game, `TableState` (`src/core/table.ts`), holding all pile kinds any variant uses (stock, waste, cells, foundations, tableau). A variant leaves the piles it doesn't use empty.
- Each game is a `Variant` (`src/core/variant.ts`): its pile counts, which piles sit in the top row over which columns, its deck, deal, `applyMove`, `movableCount`, win and auto-complete rules, and tap-to-move. The registry is `src/core/variants.ts`.
- Cards from games with more than one deck carry a `copy` number, so every physical card has a unique id (`cardId`).
- The saved-game guard checks a state against its variant: pile counts, and exactly that variant's cards, each once.
- Every variant deals from our own seeded PRNG (ADR-003). No product's deal numbering is reused.

## Consequences
- The board, undo, saving, stats and tap-to-move work for any variant without changes.
- The state carries a few always-empty piles per game (a few bytes).
- Saved games from before this change (no `cells`/`suits`) fail the guard and start fresh. Nobody has one yet: the site has never been deployed.
