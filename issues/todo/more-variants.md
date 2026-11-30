# More games: FreeCell, Spider

Opened 2026-11-29. Needs: agent
Priority: now
Blocked by: [persistence-and-stats](../done/persistence-and-stats.md)
Status: in-progress (2026-11-29, agent/variant-interface, then agent/freecell and agent/spider)

## Why

"Patience" is the whole genre; the core is meant to hold more than Klondike.

## Done when

- A variant interface in `src/core/`, with Klondike moved onto it.
- FreeCell, then Spider (1/2/4 suits), each with tests.
- A game picker.

## Notes

Deals come from our own seeded PRNG, not any product's deal numbers.
