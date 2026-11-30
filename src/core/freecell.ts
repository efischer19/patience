/**
 * FreeCell: all 52 cards face up in eight columns, built down in alternating
 * colours; four free cells hold one card each; four foundations by suit.
 * Runs move as far as free space allows (the usual "supermove" count).
 */
import { type Card, isRed, newDeck } from "./cards.js";
import { isRun } from "./klondike.js";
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
  validRef,
} from "./table.js";
import { type Variant, autoCompleteToFoundations, firstLegal } from "./variant.js";

export const SCORING = { toFoundation: 10, offFoundation: -15 } as const;

const PILES = { cells: 4, foundations: 4, tableau: 8 } as const;

/** An empty column takes any card; otherwise alternating colour, one lower. */
export function fitsColumn(card: Card, onto: readonly Card[]): boolean {
  const top = onto.at(-1);
  return !top || (isRed(top.suit) !== isRed(card.suit) && card.rank === top.rank - 1);
}

/**
 * How many cards can move as one, given the free cells and empty columns:
 * (free cells + 1) × 2^(empty columns), not counting the target if it's empty.
 */
export function moveCapacity(state: TableState, toEmptyColumn: boolean): number {
  const freeCells = state.cells.filter((c) => c.length === 0).length;
  const emptyColumns = state.tableau.filter((c) => c.length === 0).length - (toEmptyColumn ? 1 : 0);
  return (freeCells + 1) * 2 ** Math.max(0, emptyColumns);
}

export function deal(seed: number, _options: DealOptions = {}): TableState {
  const deck = shuffled(newDeck(), mulberry32(seed)).map((c) => ({ ...c, faceUp: true }));
  const table = emptyTable("freecell", seed, PILES);
  // Round the columns like a dealer: 7, 7, 7, 7, 6, 6, 6, 6.
  deck.forEach((card, i) => table.tableau[i % PILES.tableau]?.push(card));
  return table;
}

export function applyMove(state: TableState, move: Move): MoveResult {
  if (move.type === "draw") return fail("there's no stock in FreeCell");
  const { from, to, count } = move;
  if (!validRef(state, from) || !validRef(state, to)) return fail("no such pile");
  if (from.kind === "stock" || from.kind === "waste" || to.kind === "stock" || to.kind === "waste") return fail("no such pile");
  if (from.kind === "foundation" && to.kind === "foundation") return fail("cards don't move between foundations");
  if (samePile(from, to)) return fail("a card can't move onto its own pile");
  if (!Number.isInteger(count) || count < 1) return fail("nothing to move");
  if (from.kind !== "tableau" && count !== 1) return fail("only one card can move from there");

  const source = pile(state, from);
  if (count > source.length) return fail("not that many cards there");
  const moving = source.slice(source.length - count);
  const first = moving[0];
  if (!first || !isRun(moving)) return fail("only runs of alternating colours can move together");

  const target = pile(state, to);
  if (to.kind === "cell") {
    if (count !== 1) return fail("a free cell holds one card");
    if (target.length) return fail("that free cell is taken");
  } else if (to.kind === "foundation") {
    if (count !== 1) return fail("one card at a time to a foundation");
    if (!fitsFoundation(first, target)) return fail("that card doesn't go on that foundation");
  } else {
    if (!fitsColumn(first, target)) return fail("that doesn't go there");
    const capacity = moveCapacity(state, target.length === 0);
    if (count > capacity) return fail(`there's only room to move ${capacity} ${capacity === 1 ? "card" : "cards"} at once`);
  }

  const next = mutableCopy(state);
  transfer(next, from, to, count);
  const points = to.kind === "foundation" ? SCORING.toFoundation : from.kind === "foundation" ? SCORING.offFoundation : 0;
  next.moves += 1;
  next.score = Math.max(0, next.score + points);
  return { ok: true, state: next };
}

export function movableCount(state: TableState, from: PileRef, index: number): number {
  if (from.kind === "stock" || from.kind === "waste") return 0;
  const cards = pile(state, from);
  if (index < 0 || index >= cards.length) return 0;
  if (from.kind !== "tableau") return index === cards.length - 1 ? 1 : 0;
  const count = cards.length - index;
  return isRun(cards.slice(index)) && count <= moveCapacity(state, false) ? count : 0;
}

export function isWon(state: TableState): boolean {
  return state.foundations.every((p) => p.length === 13);
}

/**
 * Every column runs high to low towards its top, so the lowest card left is
 * always on top somewhere (or in a cell): the rest plays itself.
 */
export function canAutoComplete(state: TableState): boolean {
  return !isWon(state) && state.tableau.every((column) => column.every((card, i) => i === 0 || card.rank <= (column[i - 1]?.rank ?? 0)));
}

export function autoCompleteMoves(state: TableState): Move[] {
  return autoCompleteToFoundations(freecell, state);
}

/** Tap-to-move: a foundation, a column with cards, an empty column, then a free cell. */
export function bestDestination(state: TableState, from: PileRef, count = 1): Move | null {
  const startsColumn = from.kind === "tableau" && count === pile(state, from).length;
  const columns = refs("tableau", PILES.tableau);
  const hasCards = (to: PileRef) => pile(state, to).length > 0;
  return firstLegal(freecell, state, from, count, [
    ...(count === 1 && from.kind !== "foundation" ? refs("foundation", PILES.foundations) : []),
    ...columns.filter(hasCards),
    ...(startsColumn ? [] : columns.filter((to) => !hasCards(to))),
    ...(count === 1 && from.kind !== "cell" ? refs("cell", PILES.cells) : []),
  ]);
}

export const freecell: Variant = {
  id: "freecell",
  name: "FreeCell",
  columns: 8,
  piles: PILES,
  topRow: [
    ...refs("cell", 4).map((pile, i) => ({ pile, column: i })),
    ...refs("foundation", 4).map((pile, i) => ({ pile, column: 4 + i })),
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
