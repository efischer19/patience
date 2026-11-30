# Draw-three mode and scoring options

Opened 2026-11-29. Needs: agent
Priority: now
Blocked by: [persistence-and-stats](../done/persistence-and-stats.md)

## Why

The engine supports draw 3; the UI and the settings should too, with optional standard and timed scoring.

## Done when

- Draw 3 is selectable and the waste shows three fanned cards.
- An optional score (standard points) and timer, off by default.

## Notes
- Draw three itself shipped with persistence-and-stats (the setting, plus the fanned waste from playable-ui). This adds the score and timer.
- The scoring table is our own, in `SCORING` (`src/core/klondike.ts`), and also listed in How to play. `score` is part of the game state, so undo restores it. It never goes below zero.
- `withSettingDefaults` fills missing fields from the defaults before the guard runs, so settings saved by an older version survive new options. Saved *games* from before this change (no `score`) fail the guard and start fresh. Nobody has one yet, since the site isn't deployed.

Resolved: 2026-11-29, branch `agent/draw-three-and-scoring`: optional score and timer, off by default.

## For the reviewer

- **What:** `SCORING` and the score in `applyMove`/`draw`, two settings (Show score, Show timer), the header display, the win text, and the rules in How to play.
- **Check:** `src/core/klondike.ts` `SCORING` (the values are a judgement call). `src/core/records.ts` `withSettingDefaults` (the upgrade path).
- **Tested:** `npm test` (33). CDP: old settings loaded, score shown after a foundation move (15), the timer ticking, undo restoring the score.
- **On merge:** no deploy until aws-setup.
- **Left:** a time bonus, and best score in stats, if wanted.
- Manual: none
