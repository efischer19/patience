/**
 * The board: renders a game's table and turns pointer and keyboard input
 * into moves. Every card is one absolutely-positioned element that is never
 * re-parented, so moving a card is just a change of position (animated by CSS).
 */
import { type Card, RANK_LABELS, cardId, cardName } from "../core/cards.js";
import { klondike } from "../core/klondike.js";
import { type Move, type PileRef, type TableState, pile, refs, samePile } from "../core/table.js";
import type { Variant } from "../core/variant.js";
import { variantOf } from "../core/variants.js";
import { type Geometry, type Placed, dropTarget, geometry, pileColumn, placeCards, slotPosition } from "./layout.js";

export interface BoardCallbacks {
  /** Try a move; returns an error message if it isn't allowed. */
  play(move: Move): string | null;
  announce(message: string): void;
}

interface Cursor {
  pile: PileRef;
  /** Index in the pile; for an empty pile, 0. */
  index: number;
}

interface Held {
  from: PileRef;
  count: number;
}

interface Drag {
  pointerId: number;
  from: PileRef;
  count: number;
  startX: number;
  startY: number;
  moved: boolean;
  elements: HTMLElement[];
}

const DRAG_THRESHOLD = 6;
const SVG_NS = "http://www.w3.org/2000/svg";

const pileKey = (p: PileRef) => (p.kind === "stock" || p.kind === "waste" ? p.kind : `${p.kind}-${p.index}`);

export function pileName(p: PileRef): string {
  switch (p.kind) {
    case "stock":
      return "stock";
    case "waste":
      return "waste";
    case "cell":
      return `free cell ${p.index + 1}`;
    case "foundation":
      return `foundation ${p.index + 1}`;
    case "tableau":
      return `column ${p.index + 1}`;
  }
}

export class Board {
  readonly #root: HTMLElement;
  readonly #cb: BoardCallbacks;
  readonly #cards = new Map<string, HTMLButtonElement>();
  readonly #slots = new Map<string, HTMLButtonElement>();
  #state: TableState | null = null;
  #variant: Variant = klondike;
  #geo: Geometry;
  #placed = new Map<string, Placed>();
  #cursor: Cursor = { pile: { kind: "stock" }, index: 0 };
  #held: Held | null = null;
  #drag: Drag | null = null;
  #leftHanded = false;

  constructor(root: HTMLElement, callbacks: BoardCallbacks) {
    this.#root = root;
    this.#cb = callbacks;
    this.#geo = geometry(root.clientWidth, root.clientHeight, this.#variant, this.#leftHanded);
    root.dataset["variant"] = this.#variant.id;
    this.#makeSlots();
    new ResizeObserver(() => this.#relayout()).observe(root);
    root.addEventListener("pointerdown", (e) => this.#onPointerDown(e));
    root.addEventListener("pointermove", (e) => this.#onPointerMove(e));
    root.addEventListener("pointerup", (e) => this.#onPointerUp(e));
    root.addEventListener("pointercancel", () => this.#cancelDrag());
    root.addEventListener("keydown", (e) => this.#onKeyDown(e));
    root.addEventListener("focusin", (e) => this.#cursorFromElement(e.target as HTMLElement));
    root.addEventListener("click", (e) => this.#onClick(e));
  }

  render(state: TableState): void {
    const hadFocus = this.#root.contains(document.activeElement);
    if (state.variant !== this.#variant.id) this.#setVariant(variantOf(state));
    this.#state = state;
    this.#held = null;
    // The cursor stays on its pile (now showing that pile's new top card).
    this.#cursor = this.#clampCursor({ pile: this.#cursor.pile, index: Number.MAX_SAFE_INTEGER });
    this.#draw();
    if (hadFocus) this.#focusCursor();
  }

  /** Mirror the top row (stock and waste on the right). */
  setLeftHanded(leftHanded: boolean): void {
    if (leftHanded === this.#leftHanded) return;
    this.#leftHanded = leftHanded;
    this.#relayout();
  }

  /** Put keyboard focus on the board. */
  focus(): void {
    this.#focusCursor();
  }

  #relayout(): void {
    this.#geo = geometry(this.#root.clientWidth, this.#root.clientHeight, this.#variant, this.#leftHanded);
    this.#draw();
  }

  /** A different game: new piles, new cards, new grid. */
  #setVariant(variant: Variant): void {
    this.#variant = variant;
    this.#root.dataset["variant"] = variant.id;
    for (const el of [...this.#cards.values(), ...this.#slots.values()]) el.remove();
    this.#cards.clear();
    this.#slots.clear();
    this.#placed.clear();
    this.#makeSlots();
    this.#cursor = { pile: this.#topPiles()[0] ?? { kind: "tableau", index: 0 }, index: 0 };
    this.#geo = geometry(this.#root.clientWidth, this.#root.clientHeight, variant, this.#leftHanded);
  }

  #topPiles(): PileRef[] {
    return this.#variant.topRow.map((s) => s.pile);
  }

  #tableauPiles(): PileRef[] {
    return refs("tableau", this.#variant.columns);
  }

  #allPiles(): PileRef[] {
    return [...this.#topPiles(), ...this.#tableauPiles()];
  }

  #makeSlots(): void {
    for (const p of this.#allPiles()) this.#slots.set(pileKey(p), this.#makeSlot(p));
  }

  #makeSlot(p: PileRef): HTMLButtonElement {
    const slot = document.createElement("button");
    slot.type = "button";
    slot.className = `slot slot-${p.kind}`;
    slot.dataset["pile"] = pileKey(p);
    slot.tabIndex = -1;
    this.#root.append(slot);
    return slot;
  }

  #makeCard(card: Card): HTMLButtonElement {
    const el = document.createElement("button");
    el.type = "button";
    el.className = `card suit-${card.suit}`;
    el.dataset["id"] = cardId(card);
    const face = document.createElement("span");
    face.className = "face";
    face.setAttribute("aria-hidden", "true");
    const corner = document.createElement("span");
    corner.className = "corner";
    const rank = document.createElement("span");
    rank.className = "rank";
    rank.textContent = RANK_LABELS[card.rank];
    corner.append(rank, suitIcon(card.suit, "pip"));
    const center = card.rank > 10 ? Object.assign(document.createElement("span"), { className: "court", textContent: RANK_LABELS[card.rank] }) : suitIcon(card.suit, "center");
    face.append(corner, center);
    el.append(face);
    this.#root.append(el);
    return el;
  }

  #draw(): void {
    const state = this.#state;
    if (!state) return;
    const geo = this.#geo;
    this.#root.style.setProperty("--card-w", `${geo.cardW}px`);
    this.#root.style.setProperty("--card-h", `${geo.cardH}px`);

    for (const [key, slot] of this.#slots) {
      const p = this.#allPiles().find((q) => pileKey(q) === key);
      if (!p) continue;
      const { x, y } = slotPosition(geo, p);
      slot.style.translate = `${x}px ${y}px`;
      const cards = pile(state, p);
      slot.setAttribute("aria-label", slotLabel(p, cards.length, state, this.#variant));
      slot.classList.toggle("empty", cards.length === 0);
      // The stock slot sits above its face-down cards so a tap always draws.
      slot.hidden = p.kind !== "stock" && cards.length > 0;
    }

    this.#placed.clear();
    for (const placed of placeCards(state, geo)) {
      this.#placed.set(placed.id, placed);
      const el = this.#cards.get(placed.id) ?? this.#makeCard(placed.card);
      this.#cards.set(placed.id, el);
      el.style.translate = `${placed.x}px ${placed.y}px`;
      el.style.zIndex = String(placed.z);
      const up = placed.card.faceUp;
      el.classList.toggle("down", !up);
      el.classList.remove("held", "dragging");
      el.disabled = !up;
      if (up) {
        el.removeAttribute("aria-hidden");
        el.setAttribute("aria-label", `${cardName(placed.card)}, ${pileName(placed.pile)}`);
      } else {
        el.setAttribute("aria-hidden", "true");
        el.removeAttribute("aria-label");
      }
      el.tabIndex = -1;
    }
    this.#markHeld();
    this.#target().tabIndex = 0;
  }

  // ---- keyboard ----

  /** The element for the cursor: a face-up card, or the pile's slot. */
  #target(): HTMLButtonElement {
    const state = this.#state;
    const { pile: p, index } = this.#cursor;
    const card = state ? pile(state, p)[index] : undefined;
    const stockSlot = this.#slots.get("stock");
    if (p.kind === "stock" && stockSlot) return stockSlot;
    if (card?.faceUp) {
      const el = this.#cards.get(cardId(card));
      if (el) return el;
    }
    return this.#slots.get(pileKey(p)) ?? stockSlot ?? (this.#slots.values().next().value as HTMLButtonElement);
  }

  #focusCursor(): void {
    for (const el of this.#root.querySelectorAll<HTMLElement>("[tabindex='0']")) el.tabIndex = -1;
    const el = this.#target();
    el.tabIndex = 0;
    el.focus({ preventScroll: true });
  }

  /** Cursor index for a pile: its top card, or the first face-up card at/after `want`. */
  #clampCursor(c: Cursor, want?: number): Cursor {
    const state = this.#state;
    if (!state) return c;
    const cards = pile(state, c.pile);
    if (cards.length === 0) return { pile: c.pile, index: 0 };
    if (c.pile.kind !== "tableau") return { pile: c.pile, index: cards.length - 1 };
    const firstUp = cards.findIndex((card) => card.faceUp);
    const index = Math.min(Math.max(want ?? c.index, firstUp), cards.length - 1);
    return { pile: c.pile, index };
  }

  #moveCursor(pileRef: PileRef, index?: number): void {
    const cards = this.#state ? pile(this.#state, pileRef) : [];
    this.#cursor = this.#clampCursor({ pile: pileRef, index: index ?? cards.length - 1 }, index);
    this.#focusCursor();
  }

  #cursorFromElement(el: HTMLElement): void {
    const placed = el.dataset["id"] ? this.#placed.get(el.dataset["id"]) : undefined;
    if (placed) this.#cursor = { pile: placed.pile, index: placed.index };
    const key = el.dataset["pile"];
    const p = key ? this.#allPiles().find((q) => pileKey(q) === key) : undefined;
    if (p) this.#cursor = this.#clampCursor({ pile: p, index: 0 });
  }

  #onKeyDown(e: KeyboardEvent): void {
    const state = this.#state;
    if (!state || e.altKey || e.ctrlKey || e.metaKey) return;
    const { pile: p, index } = this.#cursor;
    const inTop = p.kind !== "tableau";
    const geo = this.#geo;
    // Arrow keys follow what's on screen, which a left-handed layout mirrors.
    const topRow = this.#topPiles().toSorted((a, b) => pileColumn(geo, a) - pileColumn(geo, b));
    const tableau = this.#tableauPiles();
    const row = inTop ? topRow : tableau;
    const at = row.findIndex((q) => samePile(q, p));
    const column = pileColumn(geo, p);
    const nearestTop = () =>
      topRow.reduce((best, q) =>
        Math.abs(pileColumn(geo, q) - column) < Math.abs(pileColumn(geo, best) - column) ? q : best,
      );

    switch (e.key) {
      case "ArrowLeft":
      case "ArrowRight": {
        const step = e.key === "ArrowLeft" ? -1 : 1;
        const next = row[(at + step + row.length) % row.length];
        if (next) this.#moveCursor(next);
        break;
      }
      case "ArrowUp": {
        const firstUp = pile(state, p).findIndex((c) => c.faceUp);
        if (p.kind === "tableau" && !this.#held && index > firstUp && firstUp >= 0) this.#moveCursor(p, index - 1);
        else if (p.kind === "tableau") this.#moveCursor(nearestTop());
        break;
      }
      case "ArrowDown": {
        const cards = pile(state, p);
        if (p.kind === "tableau" && !this.#held && index < cards.length - 1) this.#moveCursor(p, index + 1);
        else if (inTop) this.#moveCursor(tableau[column] as PileRef);
        break;
      }
      case "Escape":
        if (!this.#held) return;
        this.#held = null;
        this.#markHeld();
        this.#cb.announce("Put down.");
        break;
      default:
        return;
    }
    e.preventDefault();
  }

  /**
   * Activation comes through `click`, as for any native button: Enter and
   * Space from the keyboard, and a screen reader's activate command (which
   * sends a click with no pointer events). Pointer taps and drags are handled
   * by the pointer events, so their clicks (detail >= 1) are ignored here,
   * except on the stock, where a click is simply "draw".
   */
  #onClick(e: MouseEvent): void {
    const el = (e.target as HTMLElement).closest<HTMLElement>(".card, .slot");
    if (!el || !this.#root.contains(el)) return;
    this.#cursorFromElement(el);
    if (el.dataset["pile"] === "stock" && (e.detail !== 0 || !this.#held)) {
      this.#held = null;
      this.#cb.play({ type: "draw" });
      return;
    }
    if (e.detail === 0) this.#activate();
  }

  /** Draw, pick up, or put down at the cursor. */
  #activate(): void {
    const state = this.#state;
    if (!state) return;
    const { pile: p, index } = this.#cursor;
    if (!this.#held) {
      if (p.kind === "stock") {
        this.#cb.play({ type: "draw" });
        return;
      }
      const count = this.#movableCount(p, index);
      if (!count) {
        this.#cb.announce(pile(state, p).length ? "That card can't move." : `${pileName(p)} is empty.`);
        return;
      }
      this.#held = { from: p, count };
      this.#markHeld();
      const card = pile(state, p)[index];
      this.#cb.announce(
        `Picked up ${card ? cardName(card) : "card"}${count > 1 ? ` and ${count - 1} more` : ""}. Choose a pile and press Enter, or Enter again to move it automatically.`,
      );
      return;
    }
    const held = this.#held;
    this.#held = null;
    const move: Move | null = samePile(held.from, p)
      ? this.#variant.bestDestination(state, held.from, held.count)
      : { type: "move", from: held.from, to: p, count: held.count };
    const error = move ? this.#cb.play(move) : "No move for that card.";
    if (error) {
      this.#markHeld();
      this.#cb.announce(error);
    }
  }

  #markHeld(): void {
    for (const el of this.#cards.values()) el.classList.remove("held");
    if (!this.#held || !this.#state) return;
    const cards = pile(this.#state, this.#held.from);
    for (const card of cards.slice(cards.length - this.#held.count)) this.#cards.get(cardId(card))?.classList.add("held");
  }

  /** How many cards would move if the card at `index` of `p` were picked up (0 = none). */
  #movableCount(p: PileRef, index: number): number {
    return this.#state ? this.#variant.movableCount(this.#state, p, index) : 0;
  }

  // ---- pointer ----

  #onPointerDown(e: PointerEvent): void {
    if (!e.isPrimary || e.button !== 0 || !this.#state) return;
    const el = (e.target as HTMLElement).closest<HTMLElement>(".card");
    const placed = el?.dataset["id"] ? this.#placed.get(el.dataset["id"]) : undefined;
    if (!el || !placed || !placed.card.faceUp) return;
    const count = this.#movableCount(placed.pile, placed.index);
    if (!count) return;
    const cards = pile(this.#state, placed.pile);
    const elements = cards
      .slice(cards.length - count)
      .map((c) => this.#cards.get(cardId(c)))
      .filter((x): x is HTMLButtonElement => x !== undefined);
    this.#drag = { pointerId: e.pointerId, from: placed.pile, count, startX: e.clientX, startY: e.clientY, moved: false, elements };
    this.#held = null;
    this.#markHeld();
    el.setPointerCapture(e.pointerId);
    e.preventDefault();
  }

  #onPointerMove(e: PointerEvent): void {
    const drag = this.#drag;
    if (!drag || e.pointerId !== drag.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    drag.moved = true;
    drag.elements.forEach((el, i) => {
      const placed = el.dataset["id"] ? this.#placed.get(el.dataset["id"]) : undefined;
      if (!placed) return;
      el.classList.add("dragging");
      el.style.zIndex = String(1000 + i);
      el.style.translate = `${placed.x + dx}px ${placed.y + dy}px`;
    });
  }

  #onPointerUp(e: PointerEvent): void {
    const drag = this.#drag;
    if (!drag || e.pointerId !== drag.pointerId) return;
    this.#drag = null;
    const state = this.#state;
    if (!state) return;
    if (!drag.moved) {
      // A tap: move it wherever it best goes.
      const move = this.#variant.bestDestination(state, drag.from, drag.count);
      const error = move ? this.#cb.play(move) : "No move for that card.";
      if (error) this.#reject(drag.elements, error);
      return;
    }
    // Drop where the top of the dragged card is, near its centre.
    const first = drag.elements[0];
    const rect = this.#root.getBoundingClientRect();
    const firstRect = first?.getBoundingClientRect();
    const x = (firstRect ? firstRect.left + firstRect.width / 2 : e.clientX) - rect.left;
    const y = (firstRect ? firstRect.top + this.#geo.cardH * 0.3 : e.clientY) - rect.top;
    const to = dropTarget(this.#geo, x, y);
    const error = to && !samePile(to, drag.from) ? this.#cb.play({ type: "move", from: drag.from, to, count: drag.count }) : "";
    if (error !== null) {
      this.#draw();
      if (error) this.#cb.announce(error);
    }
  }

  #cancelDrag(): void {
    if (!this.#drag) return;
    this.#drag = null;
    this.#draw();
  }

  #reject(elements: HTMLElement[], message: string): void {
    for (const el of elements) {
      el.classList.remove("nope");
      // Restart the animation: reading layout forces a style flush.
      void el.offsetWidth;
      el.classList.add("nope");
    }
    this.#cb.announce(message);
  }
}

function suitIcon(suit: string, className: string): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", className);
  svg.setAttribute("viewBox", "0 0 100 100");
  const use = document.createElementNS(SVG_NS, "use");
  use.setAttribute("href", `#suit-${suit}`);
  svg.append(use);
  return svg;
}

function slotLabel(p: PileRef, count: number, state: TableState, variant: Variant): string {
  if (p.kind === "stock" && variant.id === "spider") {
    const rows = Math.ceil(count / variant.columns);
    return count ? `Stock, ${rows} ${rows === 1 ? "deal" : "deals"} left. Deal a row.` : "Stock empty.";
  }
  if (p.kind === "stock") {
    if (count) return `Stock, ${count} cards. Draw ${state.drawCount === 3 ? "three" : "one"}.`;
    return state.waste.length ? "Stock empty. Turn the waste over." : "Stock empty.";
  }
  return `${pileName(p)}, empty`;
}
