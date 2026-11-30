# Save the game in progress, and keep stats

Opened 2026-11-29. Needs: agent
Priority: next
Blocked by: [playable-ui](playable-ui.md)

## Why

Closing the tab or the phone killing the app shouldn't lose a game.

## Done when

- The current game and undo stack are saved under `patience:game` on every move and restored on load (validated with `isGameState`; bad data starts a new deal).
- Stats under `patience:stats`: played, won, streaks, best moves/time, per draw mode.
- Settings under `patience:settings`: draw 1/3, theme override, left-handed layout.
- A stats `<dialog>` and a settings `<dialog>`.

## Notes
