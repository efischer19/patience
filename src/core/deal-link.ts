/**
 * Deal numbers and deal links. A deal is fully described by its game, its
 * number (the seed) and the option that changes the cards (Klondike's draw
 * doesn't change the layout, but is part of the mode; Spider's suits do).
 * Links look like `?game=spider&deal=1234&suits=2`.
 */
import type { DrawCount, SuitCount, TableState, VariantId } from "./table.js";

export interface DealRef {
  readonly game: VariantId;
  readonly seed: number;
  readonly drawCount: DrawCount;
  readonly suits: SuitCount;
}

export const MAX_DEAL = 0xffffffff;
const GAMES: readonly string[] = ["klondike", "freecell", "spider"];

export const dealOf = (state: TableState): DealRef => ({
  game: state.variant,
  seed: state.seed,
  drawCount: state.drawCount,
  suits: state.suits,
});

/** "1234", " #1234 " → 1234; anything else (or out of range) → null. */
export function parseDealNumber(text: string): number | null {
  const match = /^\s*#?\s*(\d{1,10})\s*$/.exec(text);
  if (!match) return null;
  const n = Number(match[1]);
  return n <= MAX_DEAL ? n : null;
}

/** The query string for a deal: only what that game needs. */
export function dealQuery(ref: DealRef): string {
  const params = new URLSearchParams({ game: ref.game, deal: String(ref.seed) });
  if (ref.game === "klondike" && ref.drawCount === 3) params.set("draw", "3");
  if (ref.game === "spider") params.set("suits", String(ref.suits));
  return params.toString();
}

/** What a link asks for. Missing or invalid parts are left out. */
export function parseDealQuery(search: string): Partial<DealRef> {
  const params = new URLSearchParams(search);
  const out: { game?: VariantId; seed?: number; drawCount?: DrawCount; suits?: SuitCount } = {};
  const game = params.get("game");
  if (game !== null && GAMES.includes(game)) out.game = game as VariantId;
  const deal = params.get("deal");
  const seed = deal === null ? null : parseDealNumber(deal);
  if (seed !== null) out.seed = seed;
  const draw = params.get("draw");
  if (draw === "1" || draw === "3") out.drawCount = Number(draw) as DrawCount;
  const suits = params.get("suits");
  if (suits === "1" || suits === "2" || suits === "4") out.suits = Number(suits) as SuitCount;
  return out;
}

/** Does `ref` describe the same deal as the parts a link asked for? */
export function matchesLink(ref: DealRef, link: Partial<DealRef>): boolean {
  return (
    (link.game === undefined || link.game === ref.game) &&
    (link.seed === undefined || link.seed === ref.seed) &&
    (link.drawCount === undefined || ref.game !== "klondike" || link.drawCount === ref.drawCount) &&
    (link.suits === undefined || ref.game !== "spider" || link.suits === ref.suits)
  );
}
