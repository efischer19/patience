/** Cards, suits and colours. Plain JSON-friendly data (ADR-003). */

export const SUITS = ["S", "H", "D", "C"] as const;
export type Suit = (typeof SUITS)[number];
export type Rank = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13;

export interface Card {
  readonly suit: Suit;
  readonly rank: Rank;
  readonly faceUp: boolean;
  /** Which copy of this card, in games played with more than one deck (Spider). */
  readonly copy?: number;
}

export const RANKS: readonly Rank[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];

export const SUIT_NAMES: Record<Suit, string> = { S: "spades", H: "hearts", D: "diamonds", C: "clubs" };
export const RANK_NAMES: Record<Rank, string> = {
  1: "ace", 2: "2", 3: "3", 4: "4", 5: "5", 6: "6", 7: "7",
  8: "8", 9: "9", 10: "10", 11: "jack", 12: "queen", 13: "king",
};
export const RANK_LABELS: Record<Rank, string> = {
  1: "A", 2: "2", 3: "3", 4: "4", 5: "5", 6: "6", 7: "7",
  8: "8", 9: "9", 10: "10", 11: "J", 12: "Q", 13: "K",
};

export function isRed(suit: Suit): boolean {
  return suit === "H" || suit === "D";
}

/** A stable id per card, e.g. "H12" for the queen of hearts, or "H12-3" for its fourth copy. */
export function cardId(card: Pick<Card, "suit" | "rank" | "copy">): string {
  return card.copy === undefined ? `${card.suit}${card.rank}` : `${card.suit}${card.rank}-${card.copy}`;
}

/** "queen of hearts" */
export function cardName(card: Pick<Card, "suit" | "rank">): string {
  return `${RANK_NAMES[card.rank]} of ${SUIT_NAMES[card.suit]}`;
}

/** A full 52-card deck, face down, in a fixed order. */
export function newDeck(): Card[] {
  return SUITS.flatMap((suit) => RANKS.map((rank) => ({ suit, rank, faceUp: false })));
}
