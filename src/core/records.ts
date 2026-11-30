/**
 * What the app keeps in storage: the game in progress, statistics, and
 * settings. Each shape sits next to its guard (ADR-002) and is plain JSON.
 * The storage keys live in src/ui/storage.ts and must never be renamed.
 */
import { isGame } from "./guard.js";
import type { Game } from "./history.js";
import type { DrawCount } from "./klondike.js";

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

/** Kept separately for draw one and draw three. */
export interface Stats {
  readonly version: 1;
  readonly draw1: ModeStats;
  readonly draw3: ModeStats;
}

export const EMPTY_MODE_STATS: ModeStats = { played: 0, won: 0, streak: 0, bestStreak: 0, fewestMoves: null, fastestMs: null };
export const EMPTY_STATS: Stats = { version: 1, draw1: EMPTY_MODE_STATS, draw3: EMPTY_MODE_STATS };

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
  return isObject(v) && v["version"] === 1 && isModeStats(v["draw1"]) && isModeStats(v["draw3"]);
}

const modeKey = (drawCount: DrawCount) => (drawCount === 3 ? "draw3" : "draw1");

function updateMode(stats: Stats, drawCount: DrawCount, change: (m: ModeStats) => ModeStats): Stats {
  const key = modeKey(drawCount);
  return { ...stats, [key]: change(stats[key]) };
}

/** A deal counts as played once its first move is made. */
export function recordPlayed(stats: Stats, drawCount: DrawCount): Stats {
  return updateMode(stats, drawCount, (m) => ({ ...m, played: m.played + 1 }));
}

export function recordWin(stats: Stats, drawCount: DrawCount, moves: number, elapsedMs: number): Stats {
  return updateMode(stats, drawCount, (m) => {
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
export function recordAbandoned(stats: Stats, drawCount: DrawCount): Stats {
  return updateMode(stats, drawCount, (m) => ({ ...m, streak: 0 }));
}

// ---- settings ----

export type Theme = "system" | "light" | "dark";

export interface Settings {
  readonly version: 1;
  /** Applies from the next deal. */
  readonly drawCount: DrawCount;
  readonly theme: Theme;
  /** Stock and waste on the right, foundations on the left. */
  readonly leftHanded: boolean;
  readonly showScore: boolean;
  readonly showTimer: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  version: 1,
  drawCount: 1,
  theme: "system",
  leftHanded: false,
  showScore: false,
  showTimer: false,
};

export function isSettings(v: unknown): v is Settings {
  return (
    isObject(v) &&
    v["version"] === 1 &&
    (v["drawCount"] === 1 || v["drawCount"] === 3) &&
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
