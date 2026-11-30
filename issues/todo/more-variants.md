# More games: FreeCell, Spider

Opened 2026-11-29. Needs: agent
Priority: now
Blocked by: [persistence-and-stats](../done/persistence-and-stats.md)
Status: in-progress (2026-11-29, agent/variant-interface, then agent/freecell and agent/spider)

## Why

"Patience" is the whole genre; the core is meant to hold more than Klondike.

## Done when

- A variant interface in `src/core/`, with Klondike moved onto it.
- FreeCell, then Spider (1/2/4 suits), each with tests.
- A game picker.

## Notes

Deals come from our own seeded PRNG, not any product's deal numbers.

- 2026-11-29, part 1 (#11): `Variant` interface and shared `TableState` (ADR-004, Proposed). Klondike moved onto it with no visible change.
- 2026-11-29, part 2 (`agent/freecell`): FreeCell. Eight face-up columns, four free cells, and run moves capped at (free cells + 1) × 2^(empty columns), with the target column not counted if it's empty. Auto-complete starts once every column runs high to low. Tap order is foundation, column, empty column, free cell. Adds a Game choice in Settings (an untouched deal switches straight away; a game in progress keeps going), `?game=freecell&deal=N` links, and stats per mode (`klondike-1`, `klondike-3`, `freecell`, `spider-*`), with version 1 stats migrated into Klondike's modes.
