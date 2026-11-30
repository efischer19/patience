/**
 * Hand-written checks for data that comes from storage (ADR-002: no Zod).
 * Keep each guard next to the shape it checks, and test it.
 */
import { type Card, RANKS, SUITS } from "./cards.js";
import type { Game } from "./history.js";
import { FOUNDATION_COUNT, type KlondikeState, TABLEAU_COUNT } from "./klondike.js";

type Unknown = Record<string, unknown>;

const isObject = (v: unknown): v is Unknown => typeof v === "object" && v !== null && !Array.isArray(v);
const isCount = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;

export function isCard(v: unknown): v is Card {
  return (
    isObject(v) &&
    (SUITS as readonly unknown[]).includes(v["suit"]) &&
    (RANKS as readonly unknown[]).includes(v["rank"]) &&
    typeof v["faceUp"] === "boolean"
  );
}

const isPile = (v: unknown): v is Card[] => Array.isArray(v) && v.every(isCard);
const isPiles = (v: unknown, length: number): v is Card[][] => Array.isArray(v) && v.length === length && v.every(isPile);

/** Shape, and that the 52 cards are each there exactly once. */
export function isKlondikeState(v: unknown): v is KlondikeState {
  if (
    !isObject(v) ||
    v["variant"] !== "klondike" ||
    !isCount(v["seed"]) ||
    (v["drawCount"] !== 1 && v["drawCount"] !== 3) ||
    !isPile(v["stock"]) ||
    !isPile(v["waste"]) ||
    !isPiles(v["foundations"], FOUNDATION_COUNT) ||
    !isPiles(v["tableau"], TABLEAU_COUNT) ||
    !isCount(v["moves"]) ||
    !isCount(v["recycles"]) ||
    !isCount(v["score"])
  ) {
    return false;
  }
  const all = [v["stock"], v["waste"], ...v["foundations"], ...v["tableau"]].flat();
  return all.length === 52 && new Set(all.map((c) => `${c.suit}${c.rank}`)).size === 52;
}

export function isGame(v: unknown): v is Game {
  return isObject(v) && isKlondikeState(v["state"]) && Array.isArray(v["past"]) && v["past"].every(isKlondikeState);
}
