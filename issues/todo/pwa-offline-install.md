# Installable and offline (manifest, service worker)

Opened 2026-11-29. Needs: agent
Priority: next
Blocked by: [playable-ui](playable-ui.md)

## Why

It should install to a home screen and open with no network, like scrymat.

## Done when

- `manifest.webmanifest` with `id`, name, icons (our own, including maskable), `display: standalone`, theme colours.
- A hand-written `sw.js`: precache the app shell with a cache name stamped by the build; network-first for navigations falling back to the cached shell; old caches removed on `activate`.
- A "new version ready" prompt that never interrupts a game in progress.
- Follows MWG `pwa`, `installable-web-app-metadata` and `offline-loading-and-updates`.

## Notes
