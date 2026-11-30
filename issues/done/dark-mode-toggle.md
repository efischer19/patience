# Dark-mode toggle in the toolbar

Opened 2026-11-29. Needs: agent
Priority: now

## Why

The owner asked for a dark-mode toggle. The theme could already be set in Settings (Match device / Light / Dark), but that's two taps deep, behind the menu.

## Done when

- A toolbar button switches between light and dark in one tap, and is remembered.
- The saved choice applies before first paint (no flash of the wrong theme).

## Notes

Built to Modern Web Guidance's dark-mode-toggle guide:
- **Two-state toolbar button.** The icon shows the scheme on screen (sun or moon); its hidden text names the action ("Switch to dark theme"). A press goes to the opposite of what's on screen. If that matches the device's own setting, the override is cleared (back to "Match device") instead of pinned, so the device's day/night switching keeps working. Settings keeps all three choices.
- **Through `<meta name="color-scheme">`**, which CSS maps to `color-scheme` with `:has()`. Before, a `data-theme` attribute was set by the app module. Without JS the page still follows the device.
- **No flash:** `public/theme.js` is a classic, non-deferred script right after the meta tag. It's a file rather than inline because the CSP allows only `'self'` scripts. It's precached like everything else.
- **Tabs stay in sync** through the `storage` event.
- Note that MWG advises most sites *not* to show a persistent toggle. This one was asked for: a card game played at night is a fair case for a quick comfort switch.

Resolved: 2026-11-29, branch `agent/dark-mode-toggle`.

## For the reviewer

- **What:** `#theme-toggle` in `public/index.html`; `public/theme.js`; `applyTheme`/`toggledTheme`/`fillSettings` in `src/ui/panels.ts`; the toggle and storage handlers in `src/main.ts`; the `:has()` mapping and icon rules in `public/styles.css`.
- **Check:** `src/ui/panels.ts` `toggledTheme`, where a press back to the device's own scheme clears the override.
- **Tested:** `npm test` (49) and `npm run e2e` (24). New: on a light device the toggle pins dark, which survives a reload (the meta tag is set by `theme.js`) and goes back to "Match device", and the Settings radio agrees; on a dark device it pins light. The keyboard test now tabs past the new button. I checked a phone screenshot.
- **On merge:** no deploy until aws-setup.
- **Left:** the `theme-color` meta tags still follow the device's scheme, not the override (only the browser chrome tint).
- Manual: none
