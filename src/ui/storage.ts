/**
 * localStorage access. Every read is checked with its guard; anything that
 * fails the check (or a storage error, e.g. private mode) gives the default.
 * NEVER rename these keys: players would silently lose their games and stats.
 */
import {
  DEFAULT_SETTINGS,
  EMPTY_STATS,
  type SavedGame,
  type Settings,
  type Stats,
  isSavedGame,
  isSettings,
  isStats,
  upgradeStats,
  withSettingDefaults,
} from "../core/records.js";

export const KEYS = {
  game: "patience:game",
  stats: "patience:stats",
  settings: "patience:settings",
} as const;

function read<T>(key: string, guard: (v: unknown) => v is T, upgrade: (v: unknown) => unknown = (v) => v): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return null;
    const value: unknown = upgrade(JSON.parse(raw));
    return guard(value) ? value : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Full or unavailable storage: the game still plays, it just won't be saved.
  }
}

export const loadGame = (): SavedGame | null => read(KEYS.game, isSavedGame);
export const saveGame = (saved: SavedGame): void => write(KEYS.game, saved);
export const loadStats = (): Stats => read(KEYS.stats, isStats, upgradeStats) ?? EMPTY_STATS;
export const saveStats = (stats: Stats): void => write(KEYS.stats, stats);
export const loadSettings = (): Settings => read(KEYS.settings, isSettings, withSettingDefaults) ?? DEFAULT_SETTINGS;
export const saveSettings = (settings: Settings): void => write(KEYS.settings, settings);
