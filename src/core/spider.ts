/**
 * Spider: two decks in ten columns. Any card goes on one a rank higher, but
 * only same-suit runs move together. A complete king-to-ace run of one suit
 * is lifted off to the foundations by itself. The stock deals a row of ten.
 * One, two or four suits set the difficulty.
 */
import { type Card, RANKS, SUITS, type Suit } from "./cards.js";
import { mulberry32, shuffled } from "./rng.js";
import {
  type DealOptions,
  type Move,
  type MoveResult,
  type MutableTable,
  type PileRef,
  type SuitCount,
  type TableState,
  emptyTable,
  fail,
  mutableCopy,
  pile,
  refs,
  samePile,
  transfer,
  turnUpTop,
  validRef,
} from "./table.js";
import { type Variant, firstLegal } from "./variant.js";

/** Our own points: turning a card up pays a little, finishing a suit run pays a lot. */
export const SCORING = { turnUp: 5, completedRun: 100 } as const;

const PILES = { cells: 0, foundations: 8, tableau: 10 } as const;

export function suitsFor(count: SuitCount): readonly Suit[] {
  return count === 1 ? ["S"] : count === 2 ? ["S", "H"] : SUITS;
}

/** 104 cards: eight full suits drawn from the chosen ones, each card numbered by copy. */
export function spiderDeck(count: SuitCount): Card[] {
  const suits = suitsFor(count);
  const copies = 8 / suits.length;
  return Array.from({ length: copies }, (_, copy) => suits.flatMap((suit) => RANKS.map((rank) => ({ suit, rank, faceUp: false, copy })))).flat();
}

/** Face up, one suit, each card one lower than the one before. */
export function isSuitRun(cards: readonly Card[]): boolean {
  return cards.every((card, i) => {
    const prev = cards[i - 1];
    return card.faceUp && (!prev || (prev.suit === card.suit && card.rank === prev.rank - 1));
  });
}

export function deal(seed: number, options: DealOptions = {}): TableState {
  const suits = options.suits ?? 1;
  const deck = shuffled(spiderDeck(suits), mulberry32(seed));
  const table = emptyTable("spider", seed, PILES, { suits });
  // 54 cards: six in the first four columns, five in the rest; the last of each face up.
  for (let col = 0; col < PILES.tableau; col++) {
    const size = col < 4 ? 6 : 5;
    for (let i = 0; i < size; i++) {
      const card = deck.pop();
      if (!card) throw new Error("deck ran out while dealing");
      table.tableau[col]?.push({ ...card, faceUp: i === size - 1 });
    }
  }
  table.stock = deck;
  return table;
}

/** Lift a finished king-to-ace run off the top of a column; returns the points earned. */
function collectRun(next: MutableTable, column: number): number {
  const cards = next.tableau[column] as Card[];
  const run = cards.slice(-13);
  if (run.length < 13 || run[0]?.rank !== 13 || !isSuitRun(run)) return 0;
  const to = next.foundations.findIndex((f) => f.length === 0);
  if (to < 0) return 0;
  transfer(next, { kind: "tableau", index: column }, { kind: "foundation", index: to }, 13);
  return SCORING.completedRun + (turnUpTop(cards) ? SCORING.turnUp : 0);
}

function dealRow(state: TableState): MoveResult {
  if (state.stock.length === 0) return fail("the stock is empty");
  if (state.tableau.some((c) => c.length === 0)) return fail("every column needs a card before you deal a row");
  const next = mutableCopy(state);
  let points = 0;
  for (let col = 0; col < PILES.tableau; col++) {
    const card = next.stock.pop();
    if (card) next.tableau[col]?.push({ ...card, faceUp: true });
  }
  for (let col = 0; col < PILES.tableau; col++) points += collectRun(next, col);
  next.moves += 1;
  next.score = Math.max(0, next.score + points);
  return { ok: true, state: next };
}

export function applyMove(state: TableState, move: Move): MoveResult {
  if (move.type === "draw") return dealRow(state);
  const { from, to, count } = move;
  if (!validRef(state, from) || !validRef(state, to)) return fail("no such pile");
  if (to.kind === "foundation") return fail("finished runs go to the foundations by themselves");
  if (from.kind !== "tableau" || to.kind !== "tableau") return fail("cards can't be moved there");
  if (samePile(from, to)) return fail("a card can't move onto its own pile");
  if (!Number.isInteger(count) || count < 1) return fail("nothing to move");

  const source = pile(state, from);
  if (count > source.length) return fail("not that many cards there");
  const moving = source.slice(source.length - count);
  const first = moving[0];
  if (!first || !isSuitRun(moving)) return fail("only runs of one suit can move together");
  const top = pile(state, to).at(-1);
  if (top && !(top.faceUp && top.rank === first.rank + 1)) return fail("that doesn't go there");

  const next = mutableCopy(state);
  transfer(next, from, to, count);
  let points = turnUpTop(next.tableau[from.index] as Card[]) ? SCORING.turnUp : 0;
  points += collectRun(next, to.index);
  next.moves += 1;
  next.score = Math.max(0, next.score + points);
  return { ok: true, state: next };
}

export function movableCount(state: TableState, from: PileRef, index: number): number {
  if (from.kind !== "tableau") return 0;
  const cards = pile(state, from);
  if (index < 0 || index >= cards.length) return 0;
  return isSuitRun(cards.slice(index)) ? cards.length - index : 0;
}

export function isWon(state: TableState): boolean {
  return state.foundations.every((f) => f.length === 13);
}

/** Tap-to-move: onto the same suit first, then any suit, then an empty column. */
export function bestDestination(state: TableState, from: PileRef, count = 1): Move | null {
  const cards = pile(state, from);
  const first = cards[cards.length - count];
  if (!first || from.kind !== "tableau") return null;
  const startsColumn = count === cards.length;
  const columns = refs("tableau", PILES.tableau).filter((to) => !samePile(to, from));
  const topOf = (to: PileRef) => pile(state, to).at(-1);
  return firstLegal(spider, state, from, count, [
    ...columns.filter((to) => topOf(to)?.suit === first.suit),
    ...columns.filter((to) => topOf(to) !== undefined && topOf(to)?.suit !== first.suit),
    ...(startsColumn ? [] : columns.filter((to) => topOf(to) === undefined)),
  ]);
}

export const spider: Variant = {
  id: "spider",
  name: "Spider",
  columns: 10,
  piles: PILES,
  topRow: [{ pile: { kind: "stock" }, column: 0 }, ...refs("foundation", 8).map((pile, i) => ({ pile, column: 2 + i }))],
  deck: (options) => spiderDeck(options.suits ?? 1),
  deal,
  applyMove,
  movableCount,
  isWon,
  canAutoComplete: () => false,
  autoCompleteMoves: () => [],
  bestDestination,
};
