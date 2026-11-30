# A playable Klondike board

Opened 2026-11-29. Needs: agent
Priority: now
Blocked by: [klondike-engine](klondike-engine.md)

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
