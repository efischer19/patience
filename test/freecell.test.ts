import { test } from "node:test";
import assert from "node:assert/strict";
import { applyMove, bestDestination, canAutoComplete, deal, freecell, moveCapacity } from "../src/core/freecell.js";
import { isTableState } from "../src/core/guard.js";
import { mulberry32 } from "../src/core/rng.js";
import type { Move, PileRef, TableState } from "../src/core/table.js";
import { legalMoves } from "../src/core/variant.js";
import { cs } from "./helpers.js";

function state(p: { cells?: string[]; foundations?: string[]; tableau?: string[] }): TableState {
  return {
    variant: "freecell", seed: 0, drawCount: 1, suits: 4, stock: [], waste: [],
    cells: Array.from({ length: 4 }, (_, i) => cs(p.cells?.[i] ?? "")),
    foundations: Array.from({ length: 4 }, (_, i) => cs(p.foundations?.[i] ?? "")),
    tableau: Array.from({ length: 8 }, (_, i) => cs(p.tableau?.[i] ?? "")),
    moves: 0, recycles: 0, score: 0,
  };
}
const T = (index: number): PileRef => ({ kind: "tableau", index });
const C = (index: number): PileRef => ({ kind: "cell", index });
const F = (index: number): PileRef => ({ kind: "foundation", index });
const mv = (from: PileRef, to: PileRef, count = 1): Move => ({ type: "move", from, to, count });
const ok = (s: TableState, m: Move) => {
  const r = applyMove(s, m);
  assert.ok(r.ok, r.ok ? "" : r.error);
  return r.state;
};
const no = (s: TableState, m: Move) => assert.equal(applyMove(s, m).ok, false);
// Fill columns so they aren't empty (empty columns raise the move capacity).
const filler = ["C2", "C3", "C4", "C5", "C6", "C7", "C8", "C9"];

test("a deal puts all 52 cards face up in columns of 7,7,7,7,6,6,6,6", () => {
  const s = deal(3);
  assert.deepEqual(s.tableau.map((c) => c.length), [7, 7, 7, 7, 6, 6, 6, 6]);
  assert.ok(s.tableau.flat().every((c) => c.faceUp));
  assert.ok(isTableState(s));
  assert.deepEqual(deal(3), s);
  assert.equal(applyMove(s, { type: "draw" }).ok, false);
});

test("free cells hold one card each, and give it back", () => {
  let s = state({ tableau: ["S9", "H10", ...filler.slice(2)] });
  s = ok(s, mv(T(0), C(0)));
  no(s, mv(T(1), C(0)));
  s = ok(s, mv(C(0), T(1)));
  assert.deepEqual(s.tableau[1], cs("H10 S9"));
});

test("any card can go in an empty column", () => {
  ok(state({ tableau: ["", "H7", ...filler.slice(2)] }), mv(T(1), T(0)));
});

test("run length is capped by free cells and empty columns", () => {
  const full = state({ cells: ["D1", "D2", "D3", "D4"], tableau: ["S9", "H8", "C10", ...filler.slice(3)] });
  assert.equal(moveCapacity(full, false), 1);
  const run = state({ cells: ["D1", "D2", "D3"], tableau: ["H10 S9 H8", "C11", ...filler.slice(2)] });
  assert.equal(moveCapacity(run, false), 2);
  no(run, mv(T(0), T(1), 3));
  const roomier = state({ cells: ["D1", "D2"], tableau: ["H10 S9 H8", "C11", ...filler.slice(2)] });
  ok(roomier, mv(T(0), T(1), 3));
  const withEmpty = state({ cells: ["D1", "D2", "D3", "D4"], tableau: ["H10 S9 H8 C7", "C11", "", ...filler.slice(3)] });
  assert.equal(moveCapacity(withEmpty, false), 2);
  assert.equal(moveCapacity(withEmpty, true), 1);
});

test("auto-complete is offered once every column runs high to low", () => {
  assert.ok(canAutoComplete(state({ tableau: ["S13 H12 S2", "H1"] })));
  assert.equal(canAutoComplete(state({ tableau: ["S2 H12"] })), false);
});

test("tap-to-move tries a foundation, then columns, then a free cell", () => {
  assert.deepEqual(bestDestination(state({ tableau: ["H1", ...filler.slice(1)] }), T(0)), mv(T(0), F(0)));
  assert.deepEqual(bestDestination(state({ tableau: ["S5", ...filler.slice(1)] }), T(0)), mv(T(0), C(0)));
});

test("random play from many deals keeps all 52 cards", () => {
  for (let seed = 0; seed < 30; seed++) {
    const random = mulberry32(seed + 77);
    let s = deal(seed);
    for (let step = 0; step < 200; step++) {
      const moves = legalMoves(freecell, s);
      const move = moves[Math.floor(random() * moves.length)];
      if (!move) break;
      s = ok(s, move);
      assert.ok(isTableState(s), `seed ${seed} step ${step}`);
    }
  }
});
