/**
 * Klondike: seven columns built down in alternating colours, a stock turned
 * one or three at a time, and four foundations built up by suit.
 */
import { type Card, isRed, newDeck } from "./cards.js";
import { mulberry32, shuffled } from "./rng.js";
import {
  type DealOptions,
  type Move,
  type MoveResult,
  type PileRef,
  type TableState,
  emptyTable,
  fail,
  fitsFoundation,
  mutableCopy,
  pile,
  refs,
  samePile,
  transfer,
  turnUpTop,
  validRef,
} from "./table.js";
import { type Variant, autoCompleteToFoundations, firstLegal } from "./variant.js";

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

const PILES = { cells: 0, foundations: 4, tableau: 7 } as const;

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

/** Deal a new game. The same seed always gives the same deal. */
export function deal(seed: number, options: DealOptions = {}): TableState {
  const deck = shuffled(newDeck(), mulberry32(seed));
  const table = emptyTable("klondike", seed, PILES, { drawCount: options.drawCount ?? 1 });
  // Deal row by row, as you would at a table: one card to each column still being dealt.
  for (let row = 0; row < PILES.tableau; row++) {
    for (let col = row; col < PILES.tableau; col++) {
      const card = deck.pop();
      if (!card) throw new Error("deck ran out while dealing");
      table.tableau[col]?.push({ ...card, faceUp: row === col });
    }
  }
  table.stock = deck;
  return table;
}

/** Apply a move, returning a new state, or an error saying why it isn't allowed. */
export function applyMove(state: TableState, move: Move): MoveResult {
  if (move.type === "draw") return draw(state);

  const { from, to, count } = move;
  if (!validRef(state, from) || !validRef(state, to) || from.kind === "cell" || to.kind === "cell") return fail("no such pile");
  if (from.kind === "stock" || to.kind === "stock" || to.kind === "waste") return fail("cards can't be moved there");
  if (from.kind === "foundation" && to.kind === "foundation") return fail("cards don't move between foundations");
  if (samePile(from, to)) return fail("a card can't move onto its own pile");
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
  transfer(next, from, to, count);
  let points = 0;
  if (to.kind === "foundation") points += SCORING.toFoundation;
  else if (from.kind === "waste") points += SCORING.wasteToTableau;
  else if (from.kind === "foundation") points += SCORING.foundationToTableau;
  if (from.kind === "tableau" && turnUpTop(next.tableau[from.index] as Card[])) points += SCORING.turnUp;
  next.moves += 1;
  next.score = Math.max(0, next.score + points);
  return { ok: true, state: next };
}

function draw(state: TableState): MoveResult {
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

export function movableCount(state: TableState, from: PileRef, index: number): number {
  if (from.kind === "stock" || from.kind === "cell") return 0;
  const cards = pile(state, from);
  if (index < 0 || index >= cards.length) return 0;
  if (from.kind !== "tableau") return index === cards.length - 1 ? 1 : 0;
  return isRun(cards.slice(index)) ? cards.length - index : 0;
}

export function isWon(state: TableState): boolean {
  return state.foundations.every((p) => p.length === 13);
}

/** Nothing is hidden and nothing is left to draw: the rest plays itself. */
export function canAutoComplete(state: TableState): boolean {
  return !isWon(state) && state.stock.length === 0 && state.waste.length === 0 && state.tableau.every((p) => p.every((c) => c.faceUp));
}

export function autoCompleteMoves(state: TableState): Move[] {
  return autoCompleteToFoundations(klondike, state);
}

/**
 * The move a tap on `from` should make, moving the top `count` cards (for tap-to-move).
 * Prefers a foundation, then a tableau column with cards, then an empty column.
 * A king already at the bottom of its column is never moved to another empty column.
 */
export function bestDestination(state: TableState, from: PileRef, count = 1): Move | null {
  const src = pile(state, from);
  const startsColumn = from.kind === "tableau" && count === src.length;
  const columns = refs("tableau", PILES.tableau);
  const hasCards = (to: PileRef) => pile(state, to).length > 0;
  return firstLegal(klondike, state, from, count, [
    ...(count === 1 && from.kind !== "foundation" ? refs("foundation", PILES.foundations) : []),
    ...columns.filter(hasCards),
    ...(startsColumn ? [] : columns.filter((to) => !hasCards(to))),
  ]);
}

export const klondike: Variant = {
  id: "klondike",
  name: "Klondike",
  columns: 7,
  piles: PILES,
  topRow: [
    { pile: { kind: "stock" }, column: 0 },
    { pile: { kind: "waste" }, column: 1 },
    ...refs("foundation", 4).map((pile, i) => ({ pile, column: 3 + i })),
  ],
  deck: () => newDeck(),
  deal,
  applyMove,
  movableCount,
  isWon,
  canAutoComplete,
  autoCompleteMoves,
  bestDestination,
};
