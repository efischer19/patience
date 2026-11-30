/** What every game variant provides, and helpers built only on that. */
import type { Card, Rank } from "./cards.js";
import {
  type DealOptions,
  type Move,
  type MoveResult,
  type PileRef,
  type TableState,
  type VariantId,
  allPiles,
  fitsFoundation,
  refs,
} from "./table.js";

/** A pile shown in the top row, and the board column it sits over (right-handed). */
export interface TopSlot {
  readonly pile: PileRef;
  readonly column: number;
}

export interface Variant {
  readonly id: VariantId;
  readonly name: string;
  /** Board width in columns: the number of tableau columns. */
  readonly columns: number;
  readonly topRow: readonly TopSlot[];
  readonly piles: { readonly cells: number; readonly foundations: number; readonly tableau: number };
  /** The cards a game of this variant holds (face-down), for checking saved games. */
  deck(options: DealOptions): Card[];
  deal(seed: number, options?: DealOptions): TableState;
  applyMove(state: TableState, move: Move): MoveResult;
  /** How many cards move if the player picks up the card at `index` of `from` (0 = it can't move). */
  movableCount(state: TableState, from: PileRef, index: number): number;
  isWon(state: TableState): boolean;
  /** Nothing can go wrong any more: the rest can play itself. */
  canAutoComplete(state: TableState): boolean;
  autoCompleteMoves(state: TableState): Move[];
  /** The move a tap on `from` should make with its top `count` cards, if any. */
  bestDestination(state: TableState, from: PileRef, count: number): Move | null;
}

/** Every legal move, drawing included. */
export function legalMoves(variant: Variant, state: TableState): Move[] {
  const moves: Move[] = [];
  if (variant.applyMove(state, { type: "draw" }).ok) moves.push({ type: "draw" });
  const piles = allPiles(state);
  for (const from of piles) {
    const cards = (from.kind === "stock" ? [] : sourceCards(state, from));
    for (let index = cards.length - 1; index >= 0; index--) {
      const count = variant.movableCount(state, from, index);
      if (!count) break;
      for (const to of piles) {
        const move: Move = { type: "move", from, to, count };
        if (variant.applyMove(state, move).ok) moves.push(move);
      }
    }
  }
  return moves;
}

function sourceCards(state: TableState, from: PileRef): readonly Card[] {
  switch (from.kind) {
    case "stock":
      return state.stock;
    case "waste":
      return state.waste;
    case "cell":
      return state.cells[from.index] ?? [];
    case "foundation":
      return state.foundations[from.index] ?? [];
    case "tableau":
      return state.tableau[from.index] ?? [];
  }
}

/** The first of `targets` that `from`'s top `count` cards can legally move to. */
export function firstLegal(variant: Variant, state: TableState, from: PileRef, count: number, targets: readonly PileRef[]): Move | null {
  for (const to of targets) {
    const move: Move = { type: "move", from, to, count };
    if (variant.applyMove(state, move).ok) return move;
  }
  return null;
}

/**
 * Finish a game by moving cards to the foundations, lowest first, from the
 * tops of columns, the free cells and the waste. Stops when nothing fits.
 */
export function autoCompleteToFoundations(variant: Variant, state: TableState): Move[] {
  const moves: Move[] = [];
  let current = state;
  while (!variant.isWon(current)) {
    let best: { move: Move; rank: Rank } | undefined;
    const sources: PileRef[] = [{ kind: "waste" }, ...refs("cell", current.cells.length), ...refs("tableau", current.tableau.length)];
    for (const from of sources) {
      const card = sourceCards(current, from).at(-1);
      if (!card || (best && best.rank <= card.rank)) continue;
      const to = current.foundations.findIndex((f) => fitsFoundation(card, f));
      if (to >= 0) best = { move: { type: "move", from, to: { kind: "foundation", index: to }, count: 1 }, rank: card.rank };
    }
    if (!best) break;
    const result = variant.applyMove(current, best.move);
    if (!result.ok) break;
    moves.push(best.move);
    current = result.state;
  }
  return moves;
}
