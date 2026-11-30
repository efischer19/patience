# Installable and offline (manifest, service worker)

Opened 2026-11-29. Needs: agent
Priority: now
Blocked by: [playable-ui](../done/playable-ui.md)

## Why

It should install to a home screen and open with no network, like scrymat.

## Done when

- `manifest.webmanifest` with `id`, name, icons (our own, including maskable), `display: standalone`, theme colours.
- A hand-written `sw.js`: precache the app shell with a cache name stamped by the build; network-first for navigations falling back to the cached shell; old caches removed on `activate`.
- A "new version ready" prompt that never interrupts a game in progress.
- Follows MWG `pwa`, `installable-web-app-metadata` and `offline-loading-and-updates`.

## Notes
- The service worker serves everything cache-first from a cache named per build, so a page never mixes two versions. Every navigation in scope (`./?deal=7`) gets the cached `index.html`.
- **An update waits for the next deal.** "New deal" applies a waiting update (the page reloads into it with a fresh deal). The notice is a `popover="manual"` toast (MWG persistent-toast) whose button is a shortcut for that same New deal action, so it still asks to confirm mid-game. `ariaNotify` is used when present, otherwise the page's live region. Without popover support it falls back to `hidden` (about 5 lines).
- The first install's `clients.claim()` doesn't reload the page: only an update the page asked for does (`src/ui/updates.ts`).
- A CSP meta tag (`'self'` only) went in now that there's no inline style left.
- The icons are our own SVGs. The PNGs were rendered from them once in headless Chrome and resized with `sips`. A custom install button (the Web Install API) is left out: it isn't Baseline, and browsers offer their own install UI.

Resolved: 2026-11-29, branch `agent/pwa-offline-install`: manifest, icons, service worker, update-on-next-deal.

## For the reviewer

- **What:** installable and offline. `public/manifest.webmanifest`, `public/icons/`, `public/sw.js` (with `__BUILD_ID__` and `__PRECACHE__` stamped by `scripts/build.mjs`), `src/ui/updates.ts`, CSP and links in `public/index.html`.
- **Check:** `src/ui/updates.ts`, the `controllerchange` handler (reloads only when `applying`). `public/sw.js`, the fetch handler (cache-first; navigations → `index.html`). `src/main.ts` `startNew()`, which applies a waiting update instead of dealing.
- **Tested:** `npm test` (26). Headless Chrome over CDP: first visit (SW controls, one cache, no reload), offline reload with `?deal=7` (renders), a new build shipped mid-game (toast shown, game untouched, two caches), then New deal (confirm, reload into the new version, old cache deleted). No console or CSP errors.
- **On merge:** no deploy until aws-setup. Then: install on a phone and check the icon mask.
- **Left:** saving the game across reloads (`persistence-and-stats`), so that "update" and "app killed" don't lose a game.
- Manual: none
