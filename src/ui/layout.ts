/**
 * Board geometry: where every card and pile sits for a given board size and
 * game variant. Pure numbers, no DOM, so it's unit-tested alongside the core.
 *
 * The tableau's columns set the grid; the variant puts its other piles in a
 * top row over those columns (Klondike: stock, waste, gap, four foundations).
 * Left-handed mirrors the top row.
 */
import { type Card, cardId } from "../core/cards.js";
import { type PileRef, type TableState, samePile } from "../core/table.js";
import type { TopSlot, Variant } from "../core/variant.js";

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
  readonly leftHanded: boolean;
  readonly columns: number;
  /** The top row, already mirrored if left-handed. */
  readonly top: readonly TopSlot[];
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
const MIN_TARGET = 24;
/** Draw-three waste fan, as a fraction of card width. */
const FAN_WASTE = 0.22;

export function geometry(width: number, height: number, variant: Pick<Variant, "columns" | "topRow">, leftHanded = false): Geometry {
  const columns = variant.columns;
  const gap = width < 520 ? 4 : columns > 8 ? 8 : 12;
  const byWidth = (width - gap * (columns + 1)) / columns;
  // Room for the top row plus a tableau column of about 3 card heights.
  const byHeight = (height - gap * 3) / (CARD_RATIO * 4.2);
  const cardW = Math.max(24, Math.floor(Math.min(byWidth, byHeight, MAX_CARD_W)));
  const cardH = Math.round(cardW * CARD_RATIO);
  const rowWidth = columns * cardW + (columns - 1) * gap;
  return {
    width,
    height,
    cardW,
    cardH,
    gap,
    left: Math.max(gap, Math.floor((width - rowWidth) / 2)),
    topY: gap,
    tableauY: gap * 2 + cardH + Math.round(cardH * 0.12),
    leftHanded,
    columns,
    top: leftHanded ? mirrorTopRow(variant.topRow, columns) : variant.topRow,
  };
}

/**
 * Mirror the top row for left-handed play, but keep each group of piles
 * (foundations, free cells) in reading order: F1 F2 F3 F4, not F4 F3 F2 F1.
 */
function mirrorTopRow(topRow: readonly TopSlot[], columns: number): TopSlot[] {
  const mirrored = topRow.map((s) => ({ pile: s.pile, column: columns - 1 - s.column }));
  for (const kind of ["cell", "foundation"] as const) {
    const group = mirrored.filter((s) => s.pile.kind === kind);
    const slots = group.map((s) => s.column).sort((x, y) => x - y);
    group
      .sort((x, y) => (x.pile.kind === kind && y.pile.kind === kind ? x.pile.index - y.pile.index : 0))
      .forEach((s, i) => (s.column = slots[i] ?? s.column));
  }
  return mirrored;
}

export function columnX(geo: Geometry, column: number): number {
  return geo.left + column * (geo.cardW + geo.gap);
}

/** The column a pile's slot sits in, or -1 if this variant doesn't show it. */
export function pileColumn(geo: Pick<Geometry, "top">, pile: PileRef): number {
  if (pile.kind === "tableau") return pile.index;
  return geo.top.find((s) => samePile(s.pile, pile))?.column ?? -1;
}

/** Top-left of a pile's slot (its bottom card). */
export function slotPosition(geo: Geometry, pile: PileRef): { x: number; y: number } {
  return { x: columnX(geo, Math.max(0, pileColumn(geo, pile))), y: pile.kind === "tableau" ? geo.tableauY : geo.topY };
}

/** Vertical offset of each card in a tableau column, squeezed to fit the board. */
export function tableauOffsets(geo: Geometry, column: readonly Card[]): number[] {
  // A face-up card's visible strip is a tap target: at least 24px (WCAG 2.5.8) unless squeezed.
  const steps = column.slice(0, -1).map((c) => (c.faceUp ? Math.max(geo.cardH * FAN_UP, MIN_TARGET) : geo.cardH * FAN_DOWN));
  const room = geo.height - geo.tableauY - geo.cardH - geo.gap;
  const natural = steps.reduce((a, b) => a + b, 0);
  const squeeze = natural > room && natural > 0 ? Math.max(0.2, room / natural) : 1;
  const offsets = [0];
  for (const step of steps) offsets.push((offsets.at(-1) ?? 0) + step * squeeze);
  return offsets.map(Math.round);
}

/** Where every card goes. */
export function placeCards(state: TableState, geo: Geometry): Placed[] {
  const out: Placed[] = [];
  const put = (cards: readonly Card[], pile: PileRef, offset: (i: number) => { dx: number; dy: number }) => {
    const slot = slotPosition(geo, pile);
    cards.forEach((card, index) => {
      const { dx, dy } = offset(index);
      out.push({ id: cardId(card), card, pile, index, x: slot.x + dx, y: slot.y + dy, z: index + 1 });
    });
  };
  const still = () => ({ dx: 0, dy: 0 });

  put(state.stock, { kind: "stock" }, still);
  const fanFrom = state.drawCount === 3 ? Math.max(0, state.waste.length - 3) : state.waste.length;
  // The draw-three fan opens towards the empty column beside the waste.
  const fanDirection = geo.leftHanded ? -1 : 1;
  put(state.waste, { kind: "waste" }, (i) => ({
    dx: i >= fanFrom ? fanDirection * Math.round((i - fanFrom) * geo.cardW * FAN_WASTE) : 0,
    dy: 0,
  }));
  state.cells.forEach((cell, index) => put(cell, { kind: "cell", index }, still));
  state.foundations.forEach((foundation, index) => put(foundation, { kind: "foundation", index }, still));
  state.tableau.forEach((column, index) => {
    const offsets = tableauOffsets(geo, column);
    put(column, { kind: "tableau", index }, (i) => ({ dx: 0, dy: offsets[i] ?? 0 }));
  });
  return out;
}

/** Which pile a point on the board would drop onto, if any. */
export function dropTarget(geo: Geometry, x: number, y: number): PileRef | null {
  const column = Math.floor((x - geo.left + geo.gap / 2) / (geo.cardW + geo.gap));
  if (column < 0 || column >= geo.columns) return null;
  if (y >= geo.tableauY - geo.gap) return { kind: "tableau", index: column };
  const slot = geo.top.find((s) => s.column === column);
  return slot && (slot.pile.kind === "foundation" || slot.pile.kind === "cell") ? slot.pile : null;
}
