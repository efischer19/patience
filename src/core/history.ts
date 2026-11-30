/** A game in progress: the current state plus everything undo can go back to. */
import type { DealOptions, Move, MoveResult, TableState, VariantId } from "./table.js";
import { variantById, variantOf } from "./variants.js";

export interface Game {
  readonly state: TableState;
  /** Earlier states, oldest first. */
  readonly past: readonly TableState[];
}

/** Undo history is capped so a saved game stays small. */
export const UNDO_LIMIT = 500;

export function newGame(variant: VariantId, seed: number, options: DealOptions = {}): Game {
  return { state: variantById(variant).deal(seed, options), past: [] };
}

export function play(game: Game, move: Move): { ok: true; game: Game } | Extract<MoveResult, { ok: false }> {
  const result = variantOf(game.state).applyMove(game.state, move);
  if (!result.ok) return result;
  return { ok: true, game: { state: result.state, past: [...game.past, game.state].slice(-UNDO_LIMIT) } };
}

export function canUndo(game: Game): boolean {
  return game.past.length > 0;
}

/** Go back one move. Undo counts as a move, as it does at a table. */
export function undo(game: Game): Game {
  const previous = game.past.at(-1);
  if (!previous) return game;
  return { state: { ...previous, moves: game.state.moves + 1 }, past: game.past.slice(0, -1) };
}
