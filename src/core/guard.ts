/**
 * Hand-written checks for data that comes from storage (ADR-002: no Zod).
 * Keep each guard next to the shape it checks, and test it.
 */
import { type Card, RANKS, SUITS, cardId } from "./cards.js";
import type { Game } from "./history.js";
import type { TableState } from "./table.js";
import { VARIANTS } from "./variants.js";

type Unknown = Record<string, unknown>;

const isObject = (v: unknown): v is Unknown => typeof v === "object" && v !== null && !Array.isArray(v);
const isCount = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;

export function isCard(v: unknown): v is Card {
  return (
    isObject(v) &&
    (SUITS as readonly unknown[]).includes(v["suit"]) &&
    (RANKS as readonly unknown[]).includes(v["rank"]) &&
    typeof v["faceUp"] === "boolean" &&
    (v["copy"] === undefined || isCount(v["copy"]))
  );
}

const isPile = (v: unknown): v is Card[] => Array.isArray(v) && v.every(isCard);
const isPiles = (v: unknown, length: number): v is Card[][] => Array.isArray(v) && v.length === length && v.every(isPile);

/** Shape, pile counts for its variant, and exactly that variant's cards, each once. */
export function isTableState(v: unknown): v is TableState {
  if (!isObject(v) || typeof v["variant"] !== "string" || !Object.hasOwn(VARIANTS, v["variant"])) return false;
  const variant = VARIANTS[v["variant"] as keyof typeof VARIANTS];
  if (!variant) return false;
  const suits = v["suits"];
  if (
    !isCount(v["seed"]) ||
    (v["drawCount"] !== 1 && v["drawCount"] !== 3) ||
    (suits !== 1 && suits !== 2 && suits !== 4) ||
    !isPile(v["stock"]) ||
    !isPile(v["waste"]) ||
    !isPiles(v["cells"], variant.piles.cells) ||
    !isPiles(v["foundations"], variant.piles.foundations) ||
    !isPiles(v["tableau"], variant.piles.tableau) ||
    !isCount(v["moves"]) ||
    !isCount(v["recycles"]) ||
    !isCount(v["score"])
  ) {
    return false;
  }
  const held = [v["stock"], v["waste"], ...v["cells"], ...v["foundations"], ...v["tableau"]].flat().map(cardId).sort();
  const expected = variant.deck({ suits }).map(cardId).sort();
  return held.length === expected.length && new Set(held).size === held.length && held.every((id, i) => id === expected[i]);
}

export function isGame(v: unknown): v is Game {
  return isObject(v) && isTableState(v["state"]) && Array.isArray(v["past"]) && v["past"].every(isTableState);
}
