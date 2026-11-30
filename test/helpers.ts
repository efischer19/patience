import type { Card, Rank, Suit } from "../src/core/cards.js";

/** "H12" → queen of hearts, face up; "H12-" → face down. */
export function c(spec: string): Card {
  const m = /^([SHDC])(\d+)(-?)$/.exec(spec);
  if (!m) throw new Error(`bad card ${spec}`);
  return { suit: m[1] as Suit, rank: Number(m[2]) as Rank, faceUp: m[3] !== "-" };
}
export const cs = (specs: string): Card[] => (specs ? specs.split(" ").map(c) : []);
