# More games: FreeCell, Spider

Opened 2026-11-29. Needs: agent
Priority: now
Blocked by: [persistence-and-stats](../done/persistence-and-stats.md)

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
- 2026-11-29, part 3 (`agent/spider`): Spider. 104 cards (one, two or four suits, each card numbered by copy so ids stay unique), ten columns, any card on one higher, one-suit runs move together, finished K→A runs lift off by themselves. The stock deals a row only when every column has a card. Our own scoring: +5 for turning a card up, +100 per run. Suits is a setting (shown only when Spider is picked); stats per suit count.

Resolved: 2026-11-29, in three PRs: #11 (Variant interface), #12 (FreeCell, game picker, per-mode stats), and `agent/spider`.

## For the reviewer

- **What:** `src/core/spider.ts`; Spider and its suit count in Settings and help; Spider's foundations lose the "A" placeholder (`.board[data-variant]`). The earlier parts are explained above.
- **Check:** `src/core/spider.ts` `collectRun`, which runs after every move and every dealt row, and `dealRow` (refused while any column is empty).
- **Tested:** `npm test` (49; Spider rules plus 10 seeds × 3 difficulties of random play, every state re-checked by the guard) and `npm run e2e` (20). Screenshots of Spider at 1280×800 and 390×844 (34px cards, no overflow).
- **On merge:** no deploy until aws-setup.
- **Left:** ADR-004 is Proposed, waiting on you. On a phone, Spider's 34px cards are small; a landscape hint or pinch-free zoom could follow if it plays badly in practice. Not filed.
- Manual: none
