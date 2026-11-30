/**
 * The table every game is played on: one JSON-serialisable state shape with
 * all the kinds of pile any variant uses, plus the plumbing variants share.
 * A variant (klondike.ts, freecell.ts, spider.ts) decides which piles it uses
 * and what moves are legal. No DOM, no browser globals (ADR-003).
 */
import type { Card } from "./cards.js";

export type VariantId = "klondike" | "freecell" | "spider";
export type DrawCount = 1 | 3;
/** Spider's difficulty: how many suits are in its two decks. */
export type SuitCount = 1 | 2 | 4;

export interface TableState {
  readonly variant: VariantId;
  readonly seed: number;
  /** Klondike only; 1 elsewhere. */
  readonly drawCount: DrawCount;
  /** Spider only; 4 elsewhere. */
  readonly suits: SuitCount;
  /** Face down; the last element is the top card. */
  readonly stock: readonly Card[];
  /** Face up; the last element is the top (playable) card. */
  readonly waste: readonly Card[];
  /** FreeCell's free cells, each holding at most one card. */
  readonly cells: readonly (readonly Card[])[];
  readonly foundations: readonly (readonly Card[])[];
  readonly tableau: readonly (readonly Card[])[];
  readonly moves: number;
  /** How many times the waste has been turned back into the stock. */
  readonly recycles: number;
  /** Points under the variant's scoring. Never below zero. Shown only if the player turns scoring on. */
  readonly score: number;
}

export interface DealOptions {
  readonly drawCount?: DrawCount;
  readonly suits?: SuitCount;
}

export type PileRef =
  | { readonly kind: "stock" }
  | { readonly kind: "waste" }
  | { readonly kind: "cell"; readonly index: number }
  | { readonly kind: "foundation"; readonly index: number }
  | { readonly kind: "tableau"; readonly index: number };

export type Move =
  /** Klondike: turn cards from the stock (or recycle the waste). Spider: deal a row. */
  | { readonly type: "draw" }
  /** Move the top `count` cards of `from` onto `to`. */
  | { readonly type: "move"; readonly from: PileRef; readonly to: PileRef; readonly count: number };

export type MoveResult =
  | { readonly ok: true; readonly state: TableState }
  | { readonly ok: false; readonly error: string };

export function fail(error: string): MoveResult {
  return { ok: false, error };
}

export function pile(state: TableState, ref: PileRef): readonly Card[] {
  switch (ref.kind) {
    case "stock":
      return state.stock;
    case "waste":
      return state.waste;
    case "cell":
      return state.cells[ref.index] ?? [];
    case "foundation":
      return state.foundations[ref.index] ?? [];
    case "tableau":
      return state.tableau[ref.index] ?? [];
  }
}

/** Does this pile exist in this state? (Stock and waste always exist, possibly unused.) */
export function validRef(state: TableState, ref: PileRef): boolean {
  if (ref.kind === "stock" || ref.kind === "waste") return true;
  const count = ref.kind === "cell" ? state.cells.length : ref.kind === "foundation" ? state.foundations.length : state.tableau.length;
  return Number.isInteger(ref.index) && ref.index >= 0 && ref.index < count;
}

export const samePile = (a: PileRef, b: PileRef): boolean =>
  a.kind === b.kind && (a.kind === "stock" || a.kind === "waste" || a.index === (b as { index: number }).index);

export type MutableTable = {
  -readonly [K in keyof TableState]: TableState[K] extends readonly (readonly Card[])[]
    ? Card[][]
    : TableState[K] extends readonly Card[]
      ? Card[]
      : TableState[K];
};

export function mutableCopy(state: TableState): MutableTable {
  return {
    ...state,
    stock: state.stock.slice(),
    waste: state.waste.slice(),
    cells: state.cells.map((p) => p.slice()),
    foundations: state.foundations.map((p) => p.slice()),
    tableau: state.tableau.map((p) => p.slice()),
  };
}

export function refArray(next: MutableTable, ref: PileRef): Card[] {
  switch (ref.kind) {
    case "stock":
      return next.stock;
    case "waste":
      return next.waste;
    case "cell":
      return next.cells[ref.index] as Card[];
    case "foundation":
      return next.foundations[ref.index] as Card[];
    case "tableau":
      return next.tableau[ref.index] as Card[];
  }
}

/** Move the top `count` cards of `from` onto `to` in a mutable copy; returns them. */
export function transfer(next: MutableTable, from: PileRef, to: PileRef, count: number): Card[] {
  const src = refArray(next, from);
  const moving = src.splice(src.length - count, count);
  refArray(next, to).push(...moving);
  return moving;
}

/** Turn the top card of a pile face up if it's face down. Returns whether it turned. */
export function turnUpTop(cards: Card[]): boolean {
  const top = cards.at(-1);
  if (!top || top.faceUp) return false;
  cards[cards.length - 1] = { ...top, faceUp: true };
  return true;
}

/** Can `card` go on top of foundation pile `onto` (same suit, ace upwards)? */
export function fitsFoundation(card: Card, onto: readonly Card[]): boolean {
  const top = onto.at(-1);
  if (!top) return card.rank === 1;
  return top.suit === card.suit && card.rank === top.rank + 1;
}

export const refs = (kind: "cell" | "foundation" | "tableau", count: number): PileRef[] =>
  Array.from({ length: count }, (_, index): PileRef => ({ kind, index }));

/** Every pile a state has, in a fixed order. */
export function allPiles(state: TableState): PileRef[] {
  return [
    { kind: "stock" },
    { kind: "waste" },
    ...refs("cell", state.cells.length),
    ...refs("foundation", state.foundations.length),
    ...refs("tableau", state.tableau.length),
  ];
}

/** A fresh, empty table for a variant; its deal fills it. */
export function emptyTable(variant: VariantId, seed: number, piles: { cells: number; foundations: number; tableau: number }, options: DealOptions = {}): MutableTable {
  return {
    variant,
    seed: seed >>> 0,
    drawCount: options.drawCount ?? 1,
    suits: options.suits ?? 4,
    stock: [],
    waste: [],
    cells: Array.from({ length: piles.cells }, () => []),
    foundations: Array.from({ length: piles.foundations }, () => []),
    tableau: Array.from({ length: piles.tableau }, () => []),
    moves: 0,
    recycles: 0,
    score: 0,
  };
}
