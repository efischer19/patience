/**
 * Detects dead-end ("stuck") positions across all variants without false
 * positives. Runs a small bounded BFS over reachable board states (ignoring
 * move/score/recycle counters) looking for any sequence of moves that makes
 * real progress:
 *   - winning,
 *   - increasing cards on the foundations,
 *   - turning a face-down card face up,
 *   - playing a card out of the stock/waste, or
 *   - (in FreeCell) opening an additional free cell or empty column.
 *
 * Only returns `true` when the entire reachable state space is exhausted
 * within `maxStates` without reaching any progress state — so a complex
 * playable board is never falsely flagged as stuck.
 */
import type { Card } from "./cards.js";
import { type Move, type TableState, allPiles, pile, samePile } from "./table.js";
import type { Variant } from "./variant.js";
import { variantOf } from "./variants.js";

export interface StuckOptions {
  /** Maximum distinct board states to explore before conservatively reporting not stuck. */
  readonly maxStates?: number;
}

const DEFAULT_MAX_STATES = 400;

export function isStuck(state: TableState, options: StuckOptions = {}): boolean {
  const variant = variantOf(state);
  if (variant.isWon(state)) return false;
  if (variant.canAutoComplete(state) && variant.autoCompleteMoves(state).length > 0) return false;

  const maxStates = options.maxStates ?? DEFAULT_MAX_STATES;
  const base = progressMetrics(state);
  const visited = new Set<string>([boardKey(state)]);
  const queue: TableState[] = [state];

  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    if (!current) break;

    for (const move of prunedLegalMoves(variant, current)) {
      const result = variant.applyMove(current, move);
      if (!result.ok) continue;
      const next = result.state;
      if (variant.isWon(next) || madeProgress(base, progressMetrics(next), state.variant)) {
        return false;
      }
      const key = boardKey(next);
      if (visited.has(key)) continue;
      if (visited.size >= maxStates) return false;
      visited.add(key);
      queue.push(next);
    }
  }

  return true;
}

interface ProgressMetrics {
  readonly foundations: number;
  readonly faceDown: number;
  readonly stockWaste: number;
  readonly stock: number;
  readonly freeSpace: number;
}

function progressMetrics(state: TableState): ProgressMetrics {
  let foundations = 0;
  for (const f of state.foundations) foundations += f.length;

  let faceDown = 0;
  let emptyColumns = 0;
  for (const col of state.tableau) {
    if (col.length === 0) emptyColumns++;
    for (const c of col) {
      if (!c.faceUp) faceDown++;
    }
  }

  let emptyCells = 0;
  for (const cell of state.cells) {
    if (cell.length === 0) emptyCells++;
  }

  return {
    foundations,
    faceDown,
    stockWaste: state.stock.length + state.waste.length,
    stock: state.stock.length,
    freeSpace: emptyCells + emptyColumns,
  };
}

function madeProgress(base: ProgressMetrics, next: ProgressMetrics, variant: TableState["variant"]): boolean {
  if (next.foundations > base.foundations) return true;
  if (next.faceDown < base.faceDown) return true;
  if (next.stockWaste < base.stockWaste) return true;
  if (variant === "spider" && next.stock < base.stock) return true;
  if (variant === "freecell" && next.freeSpace > base.freeSpace) return true;
  return false;
}

/**
 * Generates legal moves while pruning lossless empty-slot symmetries:
 *  - Moving an entire column into an empty column (pure column permutation).
 *  - Moving a free-cell card into another empty free cell (pure cell permutation).
 *  - Branching into multiple identical empty columns / cells / foundations (only the first is needed).
 */
function prunedLegalMoves(variant: Variant, state: TableState): Move[] {
  const moves: Move[] = [];
  if (variant.applyMove(state, { type: "draw" }).ok) moves.push({ type: "draw" });

  const piles = allPiles(state);
  const firstEmptyCell = state.cells.findIndex((c) => c.length === 0);
  const firstEmptyFoundation = state.foundations.findIndex((f) => f.length === 0);
  const firstEmptyTableau = state.tableau.findIndex((t) => t.length === 0);

  for (const from of piles) {
    if (from.kind === "stock") continue;
    const cards = pile(state, from);
    for (let index = cards.length - 1; index >= 0; index--) {
      const count = variant.movableCount(state, from, index);
      if (!count) break;
      const movesWholeColumn = from.kind === "tableau" && count === cards.length;

      for (const to of piles) {
        if (to.kind === "stock" || to.kind === "waste") continue;
        if (samePile(from, to)) continue;
        const target = pile(state, to);
        if (target.length === 0) {
          if (to.kind === "cell") {
            if (from.kind === "cell" || to.index !== firstEmptyCell) continue;
          } else if (to.kind === "foundation") {
            if (to.index !== firstEmptyFoundation) continue;
          } else if (to.kind === "tableau") {
            if (movesWholeColumn || to.index !== firstEmptyTableau) continue;
          }
        }
        const move: Move = { type: "move", from, to, count };
        if (variant.applyMove(state, move).ok) moves.push(move);
      }
    }
  }
  return moves;
}

/** Canonical board state key (ignores moves, score, recycles, seed). */
function boardKey(state: TableState): string {
  const encodeCard = (c: Card) => `${c.suit}${c.rank}${c.faceUp ? "u" : "d"}${c.copy ?? ""}`;
  const encodePile = (cards: readonly Card[]) => cards.map(encodeCard).join(",");
  const encodeGroup = (groups: readonly (readonly Card[])[]) => groups.map(encodePile).join("|");
  return [
    encodePile(state.stock),
    encodePile(state.waste),
    encodeGroup(state.cells),
    encodeGroup(state.foundations),
    encodeGroup(state.tableau),
  ].join("#");
}

export function describeStuckMessage(canUndoMove: boolean): string {
  return canUndoMove
    ? "No useful moves left. You can undo, restart this deal, or start a new deal."
    : "No useful moves left. You can restart this deal or start a new deal.";
}
