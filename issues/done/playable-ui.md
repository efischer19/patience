# A playable Klondike board

Opened 2026-11-29. Needs: agent
Priority: now
Blocked by: [klondike-engine](../done/klondike-engine.md)

## Why

Turn the engine into something you can play on a phone or a desktop.

## Done when

- Board layout: stock, waste, 4 foundations, 7 tableau columns, sized by container queries so a phone held upright fits all seven columns.
- Our own card faces (CSS + inline SVG suit marks), readable at small sizes; `light-dark()` theme.
- Moves by drag (Pointer Events, with a drag image that follows the finger), by tap (tap a card → `bestDestination`), and by keyboard (focusable cards, arrow keys, Enter/Space to pick up and drop).
- Toolbar: new deal, undo, move count. A win `<dialog>`.
- A polite live region announces moves for screen readers.
- Checked against the relevant Modern Web Guidance guides (natural interactions, form-factor adaptation, dialogs, motion).

## Notes
- Sizing is computed in `src/ui/layout.ts` from the board's size (a ResizeObserver), not with container queries. Fanning a column and squeezing it to fit needs numbers per column, and the drop hit-test needs the same geometry. CSS gets `--card-w`/`--card-h` from it.
- Cards are never re-parented: every card is one absolutely-positioned button, and a move only changes its `translate`. CSS animates it (only when reduced motion is off). That made View Transitions unnecessary.
- MWG guides followed: natural-interactions (focus-visible ring, hover/press feedback, 44px targets, keyboard reach), dialog (native `<dialog>` + `showModal()`, `closedby="any"`, `autofocus`, overscroll containment, no hand-rolled focus trap).
- Checked in headless Chrome over CDP at 390×844 and 1280×800: tap-to-move, a refused drag snapping back, a legal drag, draw, undo, keyboard pick-up/put-down and auto-move, live-region text, and the new-deal confirm with Esc.

Resolved: 2026-11-29, branch `agent/playable-ui`: playable Klondike board with drag, tap and keyboard.

## For the reviewer

- **What:** the first playable build. `src/ui/layout.ts` is the geometry (pure, unit-tested), `src/ui/board.ts` does rendering and input, `src/main.ts` wires the toolbar, dialogs and auto-complete, and `public/` holds the page, styles and our own SVG suit marks.
- **Check:** `src/ui/board.ts` `#onKeyDown`/`#activate`, the keyboard model (Enter picks up; Enter on a pile puts down; Enter on the same pile auto-moves). `src/ui/layout.ts` `geometry()`, the card sizing. `src/main.ts` `finish()`, auto-complete as one undoable move per card. `?deal=N` plays a given deal.
- **Tested:** `npm test` (26) plus the CDP run above. **Not exercised in a browser:** auto-complete and the win dialog (no way to reach a near-won state without persistence; the core is unit-tested). That's covered once `persistence-and-stats` lands.
- **On merge:** still no deploy (deploy workflow pending).
- **Left:** offline/install, saving, stats, draw-3 setting. On narrow phones the toolbar wraps to two lines, which is fine for now.
- Manual: none
