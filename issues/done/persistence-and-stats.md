# Save the game in progress, and keep stats

Opened 2026-11-29. Needs: agent
Priority: now
Blocked by: [playable-ui](../done/playable-ui.md)

## Why

Closing the tab or the phone killing the app shouldn't lose a game.

## Done when

- The current game and undo stack are saved under `patience:game` on every move and restored on load (validated with `isGameState`; bad data starts a new deal).
- Stats under `patience:stats`: played, won, streaks, best moves/time, per draw mode.
- Settings under `patience:settings`: draw 1/3, theme override, left-handed layout.
- A stats `<dialog>` and a settings `<dialog>`.

## Notes
- The record shapes and their guards are in `src/core/records.ts` (unit-tested). The keys are in `src/ui/storage.ts`, where any read failure falls back to the default.
- A deal counts as *played* at its first move; giving it up (a new deal before winning) ends the streak. Time counts only while the page is visible.
- `?deal=N` resumes the saved game if it's the same deal, and otherwise starts deal N. `?new` (the manifest shortcut) always deals fresh.
- Stats, settings and help moved into a `popover` menu (MWG: a menu of actions is not a dialog). It sits at a fixed position, so no anchor positioning is needed. Without popover support it toggles `hidden`.
- Because games now survive reloads, applying an update at "New deal" saves the new deal first, then reloads into it.

Resolved: 2026-11-29, branch `agent/persistence-and-stats`: saved game, stats per draw mode, settings (draw 1/3, theme, left-handed).

## For the reviewer

- **What:** saving and resuming, stats, and settings. Code is in `src/core/records.ts`, `src/ui/storage.ts`, `src/ui/panels.ts`, `src/main.ts` (rewritten around `saved: SavedGame`), and left-handed support in `src/ui/layout.ts` and `src/ui/board.ts`.
- **Check:** in `src/main.ts`, `startingGame()` (resume vs `?deal`/`?new`), `commit()` (played at the first move), `startNew()` (abandon, then the update hand-off) and `syncClock()`. In `src/ui/board.ts`, `#onKeyDown`: arrow keys follow the mirrored top row.
- **Tested:** `npm test` (29). Headless Chrome over CDP: resume after reload, stats written at the first move, settings saved (draw 3, light, left-handed) with the board mirrored, the new-deal confirm abandoning the game, draw 3 from the right-hand stock, the stats table, and corrupt storage injected before load (fresh game, no crash).
- **On merge:** no deploy until aws-setup.
- **Left:** there's no way to reset stats yet. Scoring and a visible timer come in `draw-three-and-scoring`.
- Manual: none
