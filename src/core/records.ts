/**
 * What the app keeps in storage: the game in progress, statistics, and
 * settings. Each shape sits next to its guard (ADR-002) and is plain JSON.
 * The storage keys live in src/ui/storage.ts and must never be renamed.
 */
import { isGame } from "./guard.js";
import type { Game } from "./history.js";
import type { DrawCount, SuitCount, TableState, VariantId } from "./table.js";

type Unknown = Record<string, unknown>;
const isObject = (v: unknown): v is Unknown => typeof v === "object" && v !== null && !Array.isArray(v);
const isCount = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;
const isCountOrNull = (v: unknown): v is number | null => v === null || isCount(v);

// ---- the game in progress ----

export interface SavedGame {
  readonly version: 1;
  readonly game: Game;
  /** Active play time so far, in ms (time with the page hidden doesn't count). */
  readonly elapsedMs: number;
  /** Has this deal been counted as played in the stats yet? (At its first move.) */
  readonly counted: boolean;
  /** Has its win been recorded? */
  readonly won: boolean;
}

export function isSavedGame(v: unknown): v is SavedGame {
  return (
    isObject(v) &&
    v["version"] === 1 &&
    isGame(v["game"]) &&
    isCount(v["elapsedMs"]) &&
    typeof v["counted"] === "boolean" &&
    typeof v["won"] === "boolean"
  );
}

// ---- statistics ----

export interface ModeStats {
  readonly played: number;
  readonly won: number;
  readonly streak: number;
  readonly bestStreak: number;
  readonly fewestMoves: number | null;
  readonly fastestMs: number | null;
}

/**
 * A game mode: the variant plus the option that changes how hard it is
 * (Klondike's draw, Spider's suits). Stats are kept per mode.
 */
export type ModeKey = `klondike-${DrawCount}` | "freecell" | `spider-${SuitCount}`;

export const MODE_KEYS: readonly ModeKey[] = ["klondike-1", "klondike-3", "freecell", "spider-1", "spider-2", "spider-4"];

export const MODE_NAMES: Record<ModeKey, string> = {
  "klondike-1": "Klondike, draw one",
  "klondike-3": "Klondike, draw three",
  freecell: "FreeCell",
  "spider-1": "Spider, one suit",
  "spider-2": "Spider, two suits",
  "spider-4": "Spider, four suits",
};

export function modeOf(state: Pick<TableState, "variant" | "drawCount" | "suits">): ModeKey {
  switch (state.variant) {
    case "klondike":
      return `klondike-${state.drawCount}`;
    case "freecell":
      return "freecell";
    case "spider":
      return `spider-${state.suits}`;
  }
}

export interface Stats {
  readonly version: 2;
  readonly modes: Readonly<Partial<Record<ModeKey, ModeStats>>>;
}

export const EMPTY_MODE_STATS: ModeStats = { played: 0, won: 0, streak: 0, bestStreak: 0, fewestMoves: null, fastestMs: null };
export const EMPTY_STATS: Stats = { version: 2, modes: {} };

function isModeStats(v: unknown): v is ModeStats {
  return (
    isObject(v) &&
    isCount(v["played"]) &&
    isCount(v["won"]) &&
    isCount(v["streak"]) &&
    isCount(v["bestStreak"]) &&
    isCountOrNull(v["fewestMoves"]) &&
    isCountOrNull(v["fastestMs"]) &&
    (v["won"] as number) <= (v["played"] as number)
  );
}

export function isStats(v: unknown): v is Stats {
  if (!isObject(v) || v["version"] !== 2 || !isObject(v["modes"])) return false;
  const modes = v["modes"];
  return Object.entries(modes).every(([key, m]) => (MODE_KEYS as readonly string[]).includes(key) && isModeStats(m));
}

/** Stats saved before FreeCell (version 1: draw1/draw3) become Klondike's modes. */
export function upgradeStats(v: unknown): unknown {
  if (!isObject(v) || v["version"] !== 1) return v;
  return { version: 2, modes: { "klondike-1": v["draw1"], "klondike-3": v["draw3"] } };
}

export const statsFor = (stats: Stats, mode: ModeKey): ModeStats => stats.modes[mode] ?? EMPTY_MODE_STATS;

function updateMode(stats: Stats, mode: ModeKey, change: (m: ModeStats) => ModeStats): Stats {
  return { ...stats, modes: { ...stats.modes, [mode]: change(statsFor(stats, mode)) } };
}

/** A deal counts as played once its first move is made. */
export function recordPlayed(stats: Stats, mode: ModeKey): Stats {
  return updateMode(stats, mode, (m) => ({ ...m, played: m.played + 1 }));
}

export function recordWin(stats: Stats, mode: ModeKey, moves: number, elapsedMs: number): Stats {
  return updateMode(stats, mode, (m) => {
    const streak = m.streak + 1;
    return {
      ...m,
      won: m.won + 1,
      streak,
      bestStreak: Math.max(m.bestStreak, streak),
      fewestMoves: m.fewestMoves === null ? moves : Math.min(m.fewestMoves, moves),
      fastestMs: m.fastestMs === null ? elapsedMs : Math.min(m.fastestMs, elapsedMs),
    };
  });
}

/** A played deal given up on (a new deal before winning) ends the streak. */
export function recordAbandoned(stats: Stats, mode: ModeKey): Stats {
  return updateMode(stats, mode, (m) => ({ ...m, streak: 0 }));
}

// ---- settings ----

export type Theme = "system" | "light" | "dark";

export interface Settings {
  readonly version: 1;
  /** The game to deal next. */
  readonly game: VariantId;
  /** Klondike; applies from the next deal. */
  readonly drawCount: DrawCount;
  /** Spider; applies from the next deal. */
  readonly spiderSuits: SuitCount;
  readonly theme: Theme;
  /** Stock and waste on the right, foundations on the left. */
  readonly leftHanded: boolean;
  readonly showScore: boolean;
  readonly showTimer: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  version: 1,
  game: "klondike",
  drawCount: 1,
  spiderSuits: 1,
  theme: "system",
  leftHanded: false,
  showScore: false,
  showTimer: false,
};

export function isSettings(v: unknown): v is Settings {
  return (
    isObject(v) &&
    v["version"] === 1 &&
    (v["game"] === "klondike" || v["game"] === "freecell" || v["game"] === "spider") &&
    (v["drawCount"] === 1 || v["drawCount"] === 3) &&
    (v["spiderSuits"] === 1 || v["spiderSuits"] === 2 || v["spiderSuits"] === 4) &&
    (v["theme"] === "system" || v["theme"] === "light" || v["theme"] === "dark") &&
    typeof v["leftHanded"] === "boolean" &&
    typeof v["showScore"] === "boolean" &&
    typeof v["showTimer"] === "boolean"
  );
}

/**
 * Settings saved by an older version lack newer fields: fill those from the
 * defaults before checking, so adding a setting never discards the others.
 */
export function withSettingDefaults(v: unknown): unknown {
  return isObject(v) ? { ...DEFAULT_SETTINGS, ...v } : v;
}
