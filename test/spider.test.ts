import { test } from "node:test";
import assert from "node:assert/strict";
import { cardId } from "../src/core/cards.js";
import { isTableState } from "../src/core/guard.js";
import { mulberry32 } from "../src/core/rng.js";
import { applyMove, bestDestination, deal, spider, spiderDeck } from "../src/core/spider.js";
import type { Move, PileRef, TableState } from "../src/core/table.js";
import { legalMoves } from "../src/core/variant.js";
import { cs } from "./helpers.js";

function state(p: { stock?: string; foundations?: string[]; tableau?: string[] }): TableState {
  return {
    variant: "spider", seed: 0, drawCount: 1, suits: 4, stock: cs(p.stock ?? ""), waste: [], cells: [],
    foundations: Array.from({ length: 8 }, (_, i) => cs(p.foundations?.[i] ?? "")),
    tableau: Array.from({ length: 10 }, (_, i) => cs(p.tableau?.[i] ?? "C9")),
    moves: 0, recycles: 0, score: 0,
  };
}
const T = (index: number): PileRef => ({ kind: "tableau", index });
const mv = (from: PileRef, to: PileRef, count = 1): Move => ({ type: "move", from, to, count });
const ok = (s: TableState, m: Move) => {
  const r = applyMove(s, m);
  assert.ok(r.ok, r.ok ? "" : r.error);
  return r.state;
};
const no = (s: TableState, m: Move) => assert.equal(applyMove(s, m).ok, false);
/** "S13 S12 … S{to}" */
const kingDownTo = (suit: string, to: number) => Array.from({ length: 14 - to }, (_, i) => `${suit}${13 - i}`).join(" ");

test("decks hold 104 cards, each with its own id, in one, two or four suits", () => {
  for (const suits of [1, 2, 4] as const) {
    const deck = spiderDeck(suits);
    assert.equal(deck.length, 104);
    assert.equal(new Set(deck.map(cardId)).size, 104);
    assert.equal(new Set(deck.map((c) => c.suit)).size, suits);
  }
});

test("a deal is 6,6,6,6,5,5,5,5,5,5 with the tops up and 50 in the stock", () => {
  const s = deal(8, { suits: 2 });
  assert.deepEqual(s.tableau.map((c) => c.length), [6, 6, 6, 6, 5, 5, 5, 5, 5, 5]);
  assert.ok(s.tableau.every((c) => c.at(-1)?.faceUp && c.slice(0, -1).every((x) => !x.faceUp)));
  assert.equal(s.stock.length, 50);
  assert.ok(isTableState(s));
  assert.deepEqual(deal(8, { suits: 2 }), s);
});

test("any suit goes on one higher, but only one-suit runs move together", () => {
  ok(state({ tableau: ["H9", "S8"] }), mv(T(1), T(0)));
  no(state({ tableau: ["H9", "S7"] }), mv(T(1), T(0)));
  ok(state({ tableau: ["D10", "S9 S8"] }), mv(T(1), T(0), 2));
  no(state({ tableau: ["D10", "S9 H8"] }), mv(T(1), T(0), 2));
  ok(state({ tableau: ["", "S4"] }), mv(T(1), T(0)));
  no(state({ tableau: ["S5"] }), mv(T(0), { kind: "foundation", index: 0 }));
});

test("a finished king-to-ace run lifts off by itself and turns up the card under it", () => {
  const s = ok(state({ tableau: [`H2- ${kingDownTo("S", 2)}`, "S1"] }), mv(T(1), T(0)));
  assert.equal(s.foundations[0]?.length, 13);
  assert.deepEqual(s.tableau[0], cs("H2"));
  assert.equal(s.score, 105);
});

test("dealing a row needs every column filled, and puts one face-up card on each", () => {
  no(state({ stock: "S1- S2- S3- S4- S5- S6- S7- S8- S9- S10-", tableau: ["", "C9"] }), { type: "draw" });
  const s = ok(state({ stock: "S1- S2- S3- S4- S5- S6- S7- S8- S9- S10-" }), { type: "draw" });
  assert.equal(s.stock.length, 0);
  assert.ok(s.tableau.every((c) => c.at(-1)?.faceUp && c.length === 2));
  no(s, { type: "draw" });
});

test("tap-to-move prefers the same suit", () => {
  assert.deepEqual(bestDestination(state({ tableau: ["H9", "S9", "S8"] }), T(2)), mv(T(2), T(1)));
});

test("random play keeps all 104 cards in every difficulty", () => {
  for (const suits of [1, 2, 4] as const) {
    for (let seed = 0; seed < 10; seed++) {
      const random = mulberry32(seed + 11);
      let s = deal(seed, { suits });
      for (let step = 0; step < 150; step++) {
        const moves = legalMoves(spider, s);
        const move = moves[Math.floor(random() * moves.length)];
        if (!move) break;
        s = ok(s, move);
        assert.ok(isTableState(s), `suits ${suits} seed ${seed} step ${step}`);
      }
    }
  }
});
