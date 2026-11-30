import { test } from "node:test";
import assert from "node:assert/strict";
import { type Card, type Rank, type Suit, SUITS, newDeck } from "../src/core/cards.js";
import {
  type KlondikeState,
  type Move,
  type PileRef,
  applyMove,
  autoCompleteMoves,
  bestDestination,
  canAutoComplete,
  deal,
  isWon,
  legalMoves,
} from "../src/core/klondike.js";
import { isGame, isKlondikeState } from "../src/core/guard.js";
import { canUndo, newGame, play, undo } from "../src/core/history.js";
import { mulberry32 } from "../src/core/rng.js";

/** "H12" → queen of hearts, face up; "H12-" → face down. */
function c(spec: string): Card {
  const m = /^([SHDC])(\d+)(-?)$/.exec(spec);
  if (!m) throw new Error(`bad card ${spec}`);
  return { suit: m[1] as Suit, rank: Number(m[2]) as Rank, faceUp: m[3] !== "-" };
}
const cs = (specs: string) => (specs ? specs.split(" ").map(c) : []);

/** A state with only the given cards (not a full deck; fine for rule tests). */
function state(p: { stock?: string; waste?: string; foundations?: string[]; tableau?: string[]; drawCount?: 1 | 3 }): KlondikeState {
  return {
    variant: "klondike",
    seed: 0,
    drawCount: p.drawCount ?? 1,
    stock: cs(p.stock ?? ""),
    waste: cs(p.waste ?? ""),
    foundations: Array.from({ length: 4 }, (_, i) => cs(p.foundations?.[i] ?? "")),
    tableau: Array.from({ length: 7 }, (_, i) => cs(p.tableau?.[i] ?? "")),
    moves: 0,
    recycles: 0,
  };
}

const T = (index: number) => ({ kind: "tableau", index }) as const;
const F = (index: number) => ({ kind: "foundation", index }) as const;
const W = { kind: "waste" } as const;
const mv = (from: PileRef, to: PileRef, count = 1): Move => ({ type: "move", from, to, count });

function ok(s: KlondikeState, move: Move): KlondikeState {
  const r = applyMove(s, move);
  assert.ok(r.ok, r.ok ? "" : r.error);
  return r.state;
}
function rejected(s: KlondikeState, move: Move) {
  assert.equal(applyMove(s, move).ok, false);
}

test("a deal has 7 columns of 1..7 with only the top card up, and 24 in the stock", () => {
  const s = deal(42);
  s.tableau.forEach((col, i) => {
    assert.equal(col.length, i + 1);
    col.forEach((card, j) => assert.equal(card.faceUp, j === i));
  });
  assert.equal(s.stock.length, 24);
  assert.ok(s.stock.every((card) => !card.faceUp));
  assert.ok(isKlondikeState(s));
});

test("a deal number always gives the same deal, and different ones differ", () => {
  assert.deepEqual(deal(2026), deal(2026));
  assert.notDeepEqual(deal(1).tableau, deal(2).tableau);
});

test("draw one turns the top stock card face up onto the waste", () => {
  const s = ok(state({ stock: "S1- S2- S3-" }), { type: "draw" });
  assert.deepEqual(s.waste, cs("S3"));
  assert.deepEqual(s.stock, cs("S1- S2-"));
  assert.equal(s.moves, 1);
});

test("draw three turns up to three cards, the last drawn on top", () => {
  const s = ok(state({ stock: "S1- S2- S3- S4-", drawCount: 3 }), { type: "draw" });
  assert.deepEqual(s.waste, cs("S4 S3 S2"));
  const t = ok(s, { type: "draw" });
  assert.deepEqual(t.waste, cs("S4 S3 S2 S1"));
});

test("drawing from an empty stock recycles the waste in its original order", () => {
  const start = state({ stock: "S1- S2- S3-" });
  let s = start;
  for (let i = 0; i < 3; i++) s = ok(s, { type: "draw" });
  s = ok(s, { type: "draw" });
  assert.deepEqual(s.stock, start.stock);
  assert.equal(s.waste.length, 0);
  assert.equal(s.recycles, 1);
  rejected(state({}), { type: "draw" });
});

test("foundations take an ace, then the same suit in order", () => {
  let s = state({ waste: "H1", tableau: ["H2", "S2", "H3"] });
  s = ok(s, mv(W, F(0)));
  rejected(s, mv(T(1), F(0)));
  rejected(s, mv(T(2), F(0)));
  s = ok(s, mv(T(0), F(0)));
  assert.deepEqual(s.foundations[0], cs("H1 H2"));
  rejected(state({ tableau: ["S2"] }), mv(T(0), F(0)));
});

test("tableau takes alternating colours, one lower", () => {
  const s = state({ tableau: ["S9", "H8", "C8", "D10"] });
  ok(s, mv(T(1), T(0)));
  rejected(s, mv(T(2), T(0)));
  rejected(s, mv(T(0), T(1)));
  ok(s, mv(T(0), T(3)));
});

test("only a king goes in an empty column", () => {
  const s = state({ tableau: ["", "S13", "H12"] });
  ok(s, mv(T(1), T(0)));
  rejected(s, mv(T(2), T(0)));
});

test("a face-up run moves together and the card it uncovers turns up", () => {
  let s = state({ tableau: ["C5- S9 H8 C7", "D10"] });
  s = ok(s, mv(T(0), T(1), 3));
  assert.deepEqual(s.tableau[1], cs("D10 S9 H8 C7"));
  assert.deepEqual(s.tableau[0], cs("C5"));
});

test("face-down cards and broken runs can't move", () => {
  rejected(state({ tableau: ["C5- S9", "D6"] }), mv(T(0), T(1), 2));
  rejected(state({ tableau: ["S9 S8", "D10"] }), mv(T(0), T(1), 2));
});

test("one card at a time from the waste or a foundation, and foundations don't swap", () => {
  rejected(state({ waste: "H1 S2", tableau: ["D3"] }), mv(W, T(0), 2));
  const s = state({ foundations: ["S1 S2"], tableau: ["H3"] });
  ok(s, mv(F(0), T(0)));
  rejected(state({ foundations: ["S1"] }), mv(F(0), F(1)));
});

test("moving onto the stock or waste, or onto the same pile, is refused", () => {
  const s = state({ tableau: ["S13"], waste: "H1" });
  rejected(s, mv(T(0), W));
  rejected(s, mv(T(0), { kind: "stock" }));
  rejected(s, mv(T(0), T(0)));
  rejected(s, mv(T(0), T(9)));
});

test("applyMove never changes the state it was given", () => {
  const s = deal(7);
  const before = structuredClone(s);
  for (const move of legalMoves(s)) applyMove(s, move);
  assert.deepEqual(s, before);
});

test("tap-to-move prefers a foundation, then a column with cards", () => {
  assert.deepEqual(bestDestination(state({ waste: "H1", tableau: ["S2"] }), W), mv(W, F(0)));
  assert.deepEqual(bestDestination(state({ tableau: ["", "S13", "H12"] }), T(2)), mv(T(2), T(1)));
  assert.equal(bestDestination(state({ tableau: ["", "S13"] }), T(1)), null, "a king at the bottom stays put");
  assert.deepEqual(bestDestination(state({ tableau: ["", "C2- S13"] }), T(1)), mv(T(1), T(0)));
  assert.equal(bestDestination(state({ tableau: ["S9"] }), T(0)), null);
});

test("auto-complete finishes a game with everything face up", () => {
  const tableau = SUITS.map((suit) =>
    Array.from({ length: 13 }, (_, i) => `${suit}${13 - i}`).join(" "),
  );
  const s = state({ tableau });
  assert.ok(canAutoComplete(s));
  let end = s;
  for (const move of autoCompleteMoves(s)) end = ok(end, move);
  assert.ok(isWon(end));
  assert.equal(canAutoComplete(end), false);
  assert.equal(canAutoComplete(state({ stock: "S1-", tableau })), false);
});

test("random play from many deals keeps all 52 cards and stays valid", () => {
  for (let seed = 0; seed < 50; seed++) {
    const random = mulberry32(seed + 1000);
    let s = deal(seed, { drawCount: seed % 2 ? 3 : 1 });
    for (let step = 0; step < 300; step++) {
      const moves = legalMoves(s);
      const move = moves[Math.floor(random() * moves.length)];
      if (!move) break;
      s = ok(s, move);
      assert.ok(isKlondikeState(s), `seed ${seed} step ${step}`);
    }
  }
});

test("undo goes back one state and counts as a move", () => {
  let g = newGame(3);
  assert.equal(canUndo(g), false);
  const r = play(g, { type: "draw" });
  assert.ok(r.ok);
  g = undo(r.game);
  assert.deepEqual(g.state.waste, []);
  assert.equal(g.state.moves, 2);
  assert.equal(canUndo(g), false);
  assert.equal(play(g, mv(T(0), W)).ok, false);
});

test("the storage guard accepts real games and rejects tampered ones", () => {
  const g = newGame(11);
  assert.ok(isGame(JSON.parse(JSON.stringify(g))));
  assert.equal(isGame(null), false);
  assert.equal(isGame({ state: g.state }), false);
  const missing = { ...g.state, stock: g.state.stock.slice(1) };
  assert.equal(isKlondikeState(missing), false);
  const dup = { ...g.state, stock: [...g.state.stock.slice(1), g.state.waste[0] ?? g.state.tableau[0]?.[0]] };
  assert.equal(isKlondikeState(dup), false);
  const badCard = { ...g.state, stock: [{ suit: "X", rank: 1, faceUp: false }, ...g.state.stock.slice(1)] };
  assert.equal(isKlondikeState(badCard), false);
  assert.equal(newDeck().length, 52);
});
