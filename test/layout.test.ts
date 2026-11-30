import { test } from "node:test";
import assert from "node:assert/strict";
import { deal, klondike } from "../src/core/klondike.js";
import { columnX, dropTarget, geometry, placeCards, tableauOffsets } from "../src/ui/layout.js";
import { cs } from "./helpers.js";

test("seven columns fit across a small phone and a wide desktop", () => {
  for (const [w, h] of [[320, 560], [390, 760], [1280, 740], [2560, 1300]] as const) {
    const g = geometry(w, h, klondike);
    assert.ok(columnX(g, 6) + g.cardW <= w, `${w}x${h}`);
    assert.ok(columnX(g, 0) >= 0);
    assert.ok(g.cardW <= 120);
  }
});

test("every card is placed exactly once", () => {
  const placed = placeCards(deal(5), geometry(800, 600, klondike));
  assert.equal(placed.length, 52);
  assert.equal(new Set(placed.map((p) => p.id)).size, 52);
});

test("long columns are squeezed to fit the board", () => {
  const g = geometry(390, 500, klondike);
  const column = cs("S13 H12 S11 H10 S9 H8 C7 D6 C5 D4 C3 D2 C1");
  const offsets = tableauOffsets(g, column);
  assert.ok(g.tableauY + (offsets.at(-1) ?? 0) + g.cardH <= g.height);
  assert.deepEqual(offsets, offsets.toSorted((a, b) => a - b));
});

test("drop targets map points to piles", () => {
  const g = geometry(1000, 800, klondike);
  const mid = (col: number) => columnX(g, col) + g.cardW / 2;
  assert.deepEqual(dropTarget(g, mid(4), g.tableauY + 200), { kind: "tableau", index: 4 });
  assert.deepEqual(dropTarget(g, mid(5), g.topY + 10), { kind: "foundation", index: 2 });
  assert.equal(dropTarget(g, mid(1), g.topY + 10), null, "the waste is not a drop target");
  assert.equal(dropTarget(g, 2, g.tableauY), null);
});
