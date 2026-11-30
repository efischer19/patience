/**
 * Klondike rules as pure functions over an immutable, JSON-serialisable
 * state (ADR-003). No DOM, no browser globals.
 */
import { type Card, type Rank, isRed, newDeck } from "./cards.js";
import { mulberry32, shuffled } from "./rng.js";

export type DrawCount = 1 | 3;

export interface KlondikeState {
  readonly variant: "klondike";
  readonly seed: number;
  readonly drawCount: DrawCount;
  /** Face down; the last element is the top card. */
  readonly stock: readonly Card[];
  /** Face up; the last element is the top (playable) card. */
  readonly waste: readonly Card[];
  readonly foundations: readonly (readonly Card[])[];
  readonly tableau: readonly (readonly Card[])[];
  readonly moves: number;
  /** How many times the waste has been turned back into the stock. */
  readonly recycles: number;
  /** Points under SCORING. Never below zero. Shown only if the player turns scoring on. */
  readonly score: number;
}

/**
 * Points per event. Our own table, in the spirit of the usual solitaire
 * scoring: building on foundations pays, taking cards back off them costs,
 * and turning the waste over costs more in draw one than in draw three.
 */
export const SCORING = {
  toFoundation: 10,
  wasteToTableau: 5,
  turnUp: 5,
  foundationToTableau: -15,
  recycleDrawOne: -100,
  recycleDrawThree: -20,
} as const;

export type PileRef =
  | { readonly kind: "stock" }
  | { readonly kind: "waste" }
  | { readonly kind: "foundation"; readonly index: number }
  | { readonly kind: "tableau"; readonly index: number };

export type Move =
  /** Turn cards from the stock to the waste, or recycle the waste when the stock is empty. */
  | { readonly type: "draw" }
  /** Move the top `count` cards of `from` onto `to`. Only a tableau source may move more than one. */
  | { readonly type: "move"; readonly from: PileRef; readonly to: PileRef; readonly count: number };

export type MoveResult =
  | { readonly ok: true; readonly state: KlondikeState }
  | { readonly ok: false; readonly error: string };

export const FOUNDATION_COUNT = 4;
export const TABLEAU_COUNT = 7;

/** Deal a new game. The same seed always gives the same deal. */
export function deal(seed: number, options: { drawCount?: DrawCount } = {}): KlondikeState {
  const deck = shuffled(newDeck(), mulberry32(seed));
  const tableau: Card[][] = Array.from({ length: TABLEAU_COUNT }, () => []);
  // Deal row by row, as you would at a table: one card to each column still being dealt.
  for (let row = 0; row < TABLEAU_COUNT; row++) {
    for (let col = row; col < TABLEAU_COUNT; col++) {
      const card = deck.pop();
      if (!card) throw new Error("deck ran out while dealing");
      tableau[col]?.push({ ...card, faceUp: row === col });
    }
  }
  return {
    variant: "klondike",
    seed: seed >>> 0,
    drawCount: options.drawCount ?? 1,
    stock: deck,
    waste: [],
    foundations: Array.from({ length: FOUNDATION_COUNT }, () => []),
    tableau,
    moves: 0,
    recycles: 0,
    score: 0,
  };
}

export function pile(state: KlondikeState, ref: PileRef): readonly Card[] {
  switch (ref.kind) {
    case "stock":
      return state.stock;
    case "waste":
      return state.waste;
    case "foundation":
      return state.foundations[ref.index] ?? [];
    case "tableau":
      return state.tableau[ref.index] ?? [];
  }
}

function validRef(ref: PileRef): boolean {
  if (ref.kind === "foundation") return Number.isInteger(ref.index) && ref.index >= 0 && ref.index < FOUNDATION_COUNT;
  if (ref.kind === "tableau") return Number.isInteger(ref.index) && ref.index >= 0 && ref.index < TABLEAU_COUNT;
  return true;
}

/** Can `card` go on top of foundation pile `onto`? */
export function fitsFoundation(card: Card, onto: readonly Card[]): boolean {
  const top = onto.at(-1);
  if (!top) return card.rank === 1;
  return top.suit === card.suit && card.rank === top.rank + 1;
}

/** Can `card` (the bottom of a moving run) go on top of tableau pile `onto`? */
export function fitsTableau(card: Card, onto: readonly Card[]): boolean {
  const top = onto.at(-1);
  if (!top) return card.rank === 13;
  return top.faceUp && isRed(top.suit) !== isRed(card.suit) && card.rank === top.rank - 1;
}

/** Is `cards` a face-up run of alternating colours, each one lower than the one before? */
export function isRun(cards: readonly Card[]): boolean {
  return cards.every((card, i) => {
    if (!card.faceUp) return false;
    const prev = cards[i - 1];
    return !prev || (isRed(prev.suit) !== isRed(card.suit) && card.rank === prev.rank - 1);
  });
}

function mutableCopy(state: KlondikeState) {
  return {
    ...state,
    stock: state.stock.slice(),
    waste: state.waste.slice(),
    foundations: state.foundations.map((p) => p.slice()),
    tableau: state.tableau.map((p) => p.slice()),
  };
}

function fail(error: string): MoveResult {
  return { ok: false, error };
}

/** Apply a move, returning a new state, or an error saying why it isn't allowed. */
export function applyMove(state: KlondikeState, move: Move): MoveResult {
  if (move.type === "draw") return draw(state);

  const { from, to, count } = move;
  if (!validRef(from) || !validRef(to)) return fail("no such pile");
  if (from.kind === "stock" || to.kind === "stock" || to.kind === "waste") return fail("cards can't be moved there");
  if (from.kind === "foundation" && to.kind === "foundation") return fail("cards don't move between foundations");
  if (from.kind === to.kind && from.index === to.index) return fail("a card can't move onto its own pile");
  if (!Number.isInteger(count) || count < 1) return fail("nothing to move");
  if (from.kind !== "tableau" && count !== 1) return fail("only one card can move from there");

  const source = pile(state, from);
  if (count > source.length) return fail("not that many cards there");
  const moving = source.slice(source.length - count);
  const first = moving[0];
  if (!first || !isRun(moving)) return fail("only face-up runs can move together");

  const target = pile(state, to);
  if (to.kind === "foundation") {
    if (count !== 1) return fail("one card at a time to a foundation");
    if (!fitsFoundation(first, target)) return fail("that card doesn't go on that foundation");
  } else if (!fitsTableau(first, target)) {
    return fail(target.length === 0 ? "only a king can go in an empty column" : "that doesn't go there");
  }

  const next = mutableCopy(state);
  const src = refArray(next, from);
  src.splice(src.length - count, count);
  refArray(next, to).push(...moving);
  let points = 0;
  if (to.kind === "foundation") points += SCORING.toFoundation;
  else if (from.kind === "waste") points += SCORING.wasteToTableau;
  else if (from.kind === "foundation") points += SCORING.foundationToTableau;
  if (from.kind === "tableau") {
    const top = src.at(-1);
    if (top && !top.faceUp) {
      src[src.length - 1] = { ...top, faceUp: true };
      points += SCORING.turnUp;
    }
  }
  next.moves += 1;
  next.score = Math.max(0, next.score + points);
  return { ok: true, state: next };
}

function refArray(next: ReturnType<typeof mutableCopy>, ref: PileRef): Card[] {
  switch (ref.kind) {
    case "stock":
      return next.stock;
    case "waste":
      return next.waste;
    case "foundation":
      return next.foundations[ref.index] as Card[];
    case "tableau":
      return next.tableau[ref.index] as Card[];
  }
}

function draw(state: KlondikeState): MoveResult {
  const next = mutableCopy(state);
  if (next.stock.length === 0) {
    if (next.waste.length === 0) return fail("the stock and waste are both empty");
    next.stock = next.waste.toReversed().map((c) => ({ ...c, faceUp: false }));
    next.waste = [];
    next.recycles += 1;
    next.score = Math.max(0, next.score + (state.drawCount === 3 ? SCORING.recycleDrawThree : SCORING.recycleDrawOne));
  } else {
    for (let i = 0; i < state.drawCount; i++) {
      const card = next.stock.pop();
      if (!card) break;
      next.waste.push({ ...card, faceUp: true });
    }
  }
  next.moves += 1;
  return { ok: true, state: next };
}

const sources = (): PileRef[] => [
  { kind: "waste" },
  ...Array.from({ length: TABLEAU_COUNT }, (_, index): PileRef => ({ kind: "tableau", index })),
  ...Array.from({ length: FOUNDATION_COUNT }, (_, index): PileRef => ({ kind: "foundation", index })),
];
const targets = (): PileRef[] => [
  ...Array.from({ length: FOUNDATION_COUNT }, (_, index): PileRef => ({ kind: "foundation", index })),
  ...Array.from({ length: TABLEAU_COUNT }, (_, index): PileRef => ({ kind: "tableau", index })),
];

/** Every legal move from this state, drawing included. */
export function legalMoves(state: KlondikeState): Move[] {
  const moves: Move[] = [];
  if (state.stock.length > 0 || state.waste.length > 0) moves.push({ type: "draw" });
  for (const from of sources()) {
    const src = pile(state, from);
    const maxCount = from.kind === "tableau" ? src.length : Math.min(1, src.length);
    for (let count = 1; count <= maxCount; count++) {
      if (!isRun(src.slice(src.length - count))) break;
      for (const to of targets()) {
        const move: Move = { type: "move", from, to, count };
        if (applyMove(state, move).ok) moves.push(move);
      }
    }
  }
  return moves;
}

export function isWon(state: KlondikeState): boolean {
  return state.foundations.every((p) => p.length === 13);
}

/** Nothing is hidden and nothing is left to draw: the rest plays itself. */
export function canAutoComplete(state: KlondikeState): boolean {
  return (
    !isWon(state) &&
    state.stock.length === 0 &&
    state.waste.length === 0 &&
    state.tableau.every((p) => p.every((c) => c.faceUp))
  );
}

/** The moves that finish a game for which `canAutoComplete` is true, lowest cards first. */
export function autoCompleteMoves(state: KlondikeState): Move[] {
  const moves: Move[] = [];
  let current = state;
  while (!isWon(current)) {
    let best: { move: Move; rank: Rank } | undefined;
    for (let index = 0; index < TABLEAU_COUNT; index++) {
      const card = current.tableau[index]?.at(-1);
      if (!card || (best && best.rank <= card.rank)) continue;
      const to = current.foundations.findIndex((f) => fitsFoundation(card, f));
      if (to >= 0) {
        best = { move: { type: "move", from: { kind: "tableau", index }, to: { kind: "foundation", index: to }, count: 1 }, rank: card.rank };
      }
    }
    if (!best) break;
    const result = applyMove(current, best.move);
    if (!result.ok) break;
    moves.push(best.move);
    current = result.state;
  }
  return moves;
}

/**
 * The move a tap on `from` should make, moving the top `count` cards (for tap-to-move).
 * Prefers a foundation, then a tableau column with cards, then an empty column.
 * A king already at the bottom of its column is never moved to another empty column.
 */
export function bestDestination(state: KlondikeState, from: PileRef, count = 1): Move | null {
  const src = pile(state, from);
  const startsColumn = from.kind === "tableau" && count === src.length;
  const ordered: PileRef[] = [
    ...(count === 1 && from.kind !== "foundation"
      ? Array.from({ length: FOUNDATION_COUNT }, (_, index): PileRef => ({ kind: "foundation", index }))
      : []),
    ...Array.from({ length: TABLEAU_COUNT }, (_, index): PileRef => ({ kind: "tableau", index })).filter(
      (to) => to.kind === "tableau" && (state.tableau[to.index]?.length ?? 0) > 0,
    ),
    ...(startsColumn
      ? []
      : Array.from({ length: TABLEAU_COUNT }, (_, index): PileRef => ({ kind: "tableau", index })).filter(
          (to) => to.kind === "tableau" && (state.tableau[to.index]?.length ?? 0) === 0,
        )),
  ];
  for (const to of ordered) {
    const move: Move = { type: "move", from, to, count };
    if (applyMove(state, move).ok) return move;
  }
  return null;
}
