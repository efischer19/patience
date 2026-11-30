# Accessibility audit

Opened 2026-11-29. Needs: either
Priority: now
Blocked by: [playable-ui](../done/playable-ui.md)

## Why

A card game is easy to make mouse-only. Check that it isn't.

## Done when

- A full game is playable with keyboard alone and with a screen reader (VoiceOver), and with forced colours.
- Focus is visible everywhere; contrast passes; reduced motion is respected.
- Findings fixed or filed.

## Notes
Audited 2026-11-29 against Modern Web Guidance's accessibility guides (accessibility, respect-os-text-scale, natural-interactions, dialog, toast), with WCAG ratios computed for every colour pair.

**Found and fixed**
- **A screen reader's activate command did nothing on a card.** Cards were driven by my own Enter/Space keydown handler and nothing listened for `click`, but VoiceOver on a Mac (VO+Space) sends a click with no pointer or key events. Now activation comes through `click`, as for any native button (MWG: no key handlers on native buttons). Enter acts on keydown and Space on keyup, natively. Pointer clicks (`detail >= 1`) are left to the pointer handlers; the stock draws on any click.
- **Empty-pile outlines were 1.5:1** against the felt. They're buttons, so they need 3:1 (1.4.11): now 3.1:1 light, 3.5:1 dark.
- **The focus ring was 1.4:1 against card faces** (yellow on cream) where cards overlap. It's now two-tone: yellow outline (4.6:1 on the felt) plus a dark inner ring (16:1 on a card).
- **Toolbar labels were 4.1:1** in light mode (small text needs 4.5). Now 4.8:1.
- **In forced colours, face-down cards looked like blank face-up ones.** The back keeps its pattern now (`forced-color-adjust: none`).
- **Face-up strips in a column could be under 24px** on a phone (2.5.8). Now at least 24px unless the column must squeeze to fit.
- The toolbar was a `<nav>` holding buttons. Now a plain container.
- Added `<meta name="text-scale" content="scale">`. Toolbar text is in rem; card glyphs scale with the card, which scales with the screen.

**Checked and fine**
- One `<h1>`; `<header>` and `<main>`; dialogs are native, named and autofocus their safe action; there's one polite live region.
- Red on a card face is 5.7:1 (light) and 4.7:1 (dark), and black is 13:1 or more. Dialog text is 12.9:1 or more.
- The board is one tab stop (roving tabindex); there are no positive tabindex values. Reduced motion turns off card movement, dialog and menu animation, and the auto-complete delay.

**Left:** [voiceover-check](../todo/voiceover-check.md) (Needs: you). Suits are told apart by shape and name, not colour alone, but a four-colour deck option could still help some players; not filed.

Resolved: 2026-11-29, branch `agent/accessibility-audit`: fixes above, plus `e2e/accessibility.spec.ts`.

## For the reviewer

- **What:** click-driven activation in `src/ui/board.ts` (`#onClick`; the Enter/Space keydown cases are gone), contrast and focus styles in `public/styles.css`, a 24px minimum in `src/ui/layout.ts` `tableauOffsets`, and `e2e/accessibility.spec.ts`.
- **Check:** `src/ui/board.ts` `#onClick`, the `detail === 0` rule. A pointer tap must not also activate.
- **Tested:** `npm test` (33) and `npm run e2e` (12, desktop and phone). They include every kind of move by keyboard alone from a seeded position, screen-reader-style clicks with no pointer, and forced colours. I also checked screenshots of the focus ring and forced colours.
- **On merge:** no deploy until aws-setup.
- **Left:** VoiceOver by ear (`voiceover-check`, yours).
- Manual: none
