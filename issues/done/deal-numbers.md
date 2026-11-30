# Make deal numbers useful: restart, play by number, share

Opened 2026-11-29. Needs: agent
Priority: now

## Why

The owner asked what the deal number on screen is for, when the only way to use it was hand-editing the URL (`?deal=N`). The usual uses (replay a deal, play a known number, share one) had no UI.

## Done when

- The menu has Restart this deal, Play deal #…, and Share this deal; the win dialog has Replay this deal.
- The address bar always holds a link to the deal in play.

## Notes

- **Links** carry the game and only the options that change it: `?game=klondike&deal=7&draw=3`, `?game=spider&deal=9&suits=2`. Built and parsed in `src/core/deal-link.ts` (unit-tested). A link resumes the saved game if it's the same deal, and otherwise starts that deal.
- **Restart** keeps the deal's own game and options. **Play deal #…** uses the game chosen in Settings, the same as New deal, and the dialog says which. Both ask first if a game is in progress, and giving up a game in play ends the streak, as New deal does. The confirm dialog is now shared (`confirmThen`).
- **The number field** is a text input with `inputmode="numeric"` and a pattern, accepting "1234" or "#1234" from 0 to 4294967295. Out-of-range input gets a custom validity message, and `:user-invalid` styling shows it.
- **Share** uses the Web Share sheet where there is one. Otherwise, or if sharing fails for another reason, it copies the link and announces "Link to this deal copied." Cancelling the share sheet does nothing.
- Deal numbers come from our own generator. They don't match any other solitaire product's numbering.

Resolved: 2026-11-29, branch `agent/deal-numbers`.

## For the reviewer

- **What:** `src/core/deal-link.ts`; in `src/main.ts`, `startGame`/`restart`/`playDeal`/`confirmThen`/`shareDeal`/`showDealInUrl` and `startingGame` reading links; the menu items, the play-deal dialog, the win button and the help text in `public/index.html`; the form styles.
- **Check:** `src/main.ts` `startingGame`, which resumes unless the link names a different deal. Also `settingsDeal`, which is a function declaration on purpose: `startingGame` runs during `saved`'s initialiser, so a `const` there was a temporal-dead-zone crash caught by e2e.
- **Tested:** `npm test` (52) and `npm run e2e` (34). New: URL sync, restart with confirm, out-of-range then valid deal numbers, share falling back to the clipboard, the win dialog's replay button. I checked screenshots of the menu and dialog at phone size.
- **On merge:** deploys to patience.eric-fischer.codes.
- **Left:** nothing.
- Manual: none
