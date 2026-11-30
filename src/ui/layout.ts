/**
 * Board geometry: where every card and pile sits for a given board size.
 * Pure numbers, no DOM, so it's unit-tested alongside the core.
 *
 * Layout (7 columns):  stock  waste  ·  F1  F2  F3  F4
 *                      T1     T2     T3 T4  T5  T6  T7
 */
import { type Card, cardId } from "../core/cards.js";
import { type KlondikeState, type PileRef, FOUNDATION_COUNT, TABLEAU_COUNT } from "../core/klondike.js";

export interface Geometry {
  readonly width: number;
  readonly height: number;
  readonly cardW: number;
  readonly cardH: number;
  readonly gap: number;
  /** x of column 0 */
  readonly left: number;
  readonly topY: number;
  readonly tableauY: number;
}

export interface Placed {
  readonly id: string;
  readonly card: Card;
  readonly pile: PileRef;
  /** Position in its pile, 0 = bottom. */
  readonly index: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export const CARD_RATIO = 1.4;
const MAX_CARD_W = 120;
/** Vertical fan, as a fraction of card height. */
const FAN_DOWN = 0.12;
const FAN_UP = 0.27;
/** Draw-three waste fan, as a fraction of card width. */
const FAN_WASTE = 0.22;

export function geometry(width: number, height: number): Geometry {
  const gap = width < 520 ? 4 : 12;
  const byWidth = (width - gap * (TABLEAU_COUNT + 1)) / TABLEAU_COUNT;
  // Room for the top row plus a tableau column of about 3 card heights.
  const byHeight = (height - gap * 3) / (CARD_RATIO * 4.2);
  const cardW = Math.max(24, Math.floor(Math.min(byWidth, byHeight, MAX_CARD_W)));
  const cardH = Math.round(cardW * CARD_RATIO);
  const rowWidth = TABLEAU_COUNT * cardW + (TABLEAU_COUNT - 1) * gap;
  return {
    width,
    height,
    cardW,
    cardH,
    gap,
    left: Math.max(gap, Math.floor((width - rowWidth) / 2)),
    topY: gap,
    tableauY: gap * 2 + cardH + Math.round(cardH * 0.12),
  };
}

export function columnX(geo: Geometry, column: number): number {
  return geo.left + column * (geo.cardW + geo.gap);
}

/** The column each pile's slot sits in. */
export function pileColumn(pile: PileRef): number {
  switch (pile.kind) {
    case "stock":
      return 0;
    case "waste":
      return 1;
    case "foundation":
      return 3 + pile.index;
    case "tableau":
      return pile.index;
  }
}

/** Top-left of a pile's slot (its bottom card). */
export function slotPosition(geo: Geometry, pile: PileRef): { x: number; y: number } {
  return { x: columnX(geo, pileColumn(pile)), y: pile.kind === "tableau" ? geo.tableauY : geo.topY };
}

/** Vertical offset of each card in a tableau column, squeezed to fit the board. */
export function tableauOffsets(geo: Geometry, column: readonly Card[]): number[] {
  const steps = column.slice(0, -1).map((c) => geo.cardH * (c.faceUp ? FAN_UP : FAN_DOWN));
  const room = geo.height - geo.tableauY - geo.cardH - geo.gap;
  const natural = steps.reduce((a, b) => a + b, 0);
  const squeeze = natural > room && natural > 0 ? Math.max(0.25, room / natural) : 1;
  const offsets = [0];
  for (const step of steps) offsets.push((offsets.at(-1) ?? 0) + step * squeeze);
  return offsets.map(Math.round);
}

/** Where every card goes. */
export function placeCards(state: KlondikeState, geo: Geometry): Placed[] {
  const out: Placed[] = [];
  const put = (cards: readonly Card[], pile: PileRef, offset: (i: number) => { dx: number; dy: number }) => {
    const slot = slotPosition(geo, pile);
    cards.forEach((card, index) => {
      const { dx, dy } = offset(index);
      out.push({ id: cardId(card), card, pile, index, x: slot.x + dx, y: slot.y + dy, z: index + 1 });
    });
  };

  put(state.stock, { kind: "stock" }, () => ({ dx: 0, dy: 0 }));
  const fanFrom = state.drawCount === 3 ? Math.max(0, state.waste.length - 3) : state.waste.length;
  put(state.waste, { kind: "waste" }, (i) => ({ dx: i >= fanFrom ? Math.round((i - fanFrom) * geo.cardW * FAN_WASTE) : 0, dy: 0 }));
  for (let index = 0; index < FOUNDATION_COUNT; index++) {
    put(state.foundations[index] ?? [], { kind: "foundation", index }, () => ({ dx: 0, dy: 0 }));
  }
  for (let index = 0; index < TABLEAU_COUNT; index++) {
    const column = state.tableau[index] ?? [];
    const offsets = tableauOffsets(geo, column);
    put(column, { kind: "tableau", index }, (i) => ({ dx: 0, dy: offsets[i] ?? 0 }));
  }
  return out;
}

/** Which pile a point on the board would drop onto, if any. */
export function dropTarget(geo: Geometry, x: number, y: number): PileRef | null {
  const column = Math.floor((x - geo.left + geo.gap / 2) / (geo.cardW + geo.gap));
  if (column < 0 || column >= TABLEAU_COUNT) return null;
  if (y >= geo.tableauY - geo.gap) return { kind: "tableau", index: column };
  if (column >= 3) return { kind: "foundation", index: column - 3 };
  return null;
}
