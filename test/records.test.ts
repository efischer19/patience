import { test } from "node:test";
import assert from "node:assert/strict";
import { newGame } from "../src/core/history.js";
import {
  DEFAULT_SETTINGS,
  EMPTY_MODE_STATS,
  EMPTY_STATS,
  type Stats,
  modeOf,
  statsFor,
  upgradeStats,
  isSavedGame,
  isSettings,
  isStats,
  recordAbandoned,
  recordPlayed,
  recordWin,
} from "../src/core/records.js";
import { geometry, dropTarget, columnX, slotPosition } from "../src/ui/layout.js";
import { klondike } from "../src/core/klondike.js";

test("stats count plays, wins, streaks and bests per game mode", () => {
  let s = EMPTY_STATS;
  s = recordPlayed(s, "klondike-1");
  s = recordWin(s, "klondike-1", 120, 300_000);
  s = recordPlayed(s, "klondike-1");
  s = recordWin(s, "klondike-1", 140, 200_000);
  assert.deepEqual(statsFor(s, "klondike-1"), { played: 2, won: 2, streak: 2, bestStreak: 2, fewestMoves: 120, fastestMs: 200_000 });
  s = recordPlayed(s, "klondike-1");
  s = recordAbandoned(s, "klondike-1");
  assert.equal(statsFor(s, "klondike-1").streak, 0);
  assert.equal(statsFor(s, "klondike-1").bestStreak, 2);
  assert.deepEqual(statsFor(s, "freecell"), EMPTY_MODE_STATS);
  s = recordPlayed(s, "freecell");
  assert.equal(statsFor(s, "freecell").played, 1);
  assert.ok(isStats(JSON.parse(JSON.stringify(s))));
});

test("game modes come from the variant and its difficulty option", () => {
  assert.equal(modeOf({ variant: "klondike", drawCount: 3, suits: 4 }), "klondike-3");
  assert.equal(modeOf({ variant: "freecell", drawCount: 1, suits: 4 }), "freecell");
  assert.equal(modeOf({ variant: "spider", drawCount: 1, suits: 2 }), "spider-2");
});

test("version 1 stats (draw one / draw three) become Klondike's modes", () => {
  const played = { ...EMPTY_MODE_STATS, played: 4, won: 1 };
  const upgraded = upgradeStats({ version: 1, draw1: played, draw3: EMPTY_MODE_STATS });
  assert.ok(isStats(upgraded));
  assert.deepEqual(statsFor(upgraded as Stats, "klondike-1"), played);
});

test("the record guards reject bad or tampered data", () => {
  assert.ok(isStats(EMPTY_STATS));
  assert.equal(isStats({ version: 2, modes: { freecell: { ...EMPTY_MODE_STATS, won: 5 } } }), false, "more wins than plays");
  assert.equal(isStats({ version: 2, modes: { solitaire: EMPTY_MODE_STATS } }), false, "unknown mode");
  assert.equal(isStats({ version: 1, draw1: EMPTY_MODE_STATS, draw3: EMPTY_MODE_STATS }), false);
  assert.equal(isSettings({ ...DEFAULT_SETTINGS, game: "pyramid" }), false);
  assert.ok(isSettings(DEFAULT_SETTINGS));
  assert.equal(isSettings({ ...DEFAULT_SETTINGS, drawCount: 2 }), false);
  assert.equal(isSettings({ ...DEFAULT_SETTINGS, theme: "neon" }), false);
  const saved = { version: 1, game: newGame("klondike", 9), elapsedMs: 1000, counted: true, won: false };
  assert.ok(isSavedGame(JSON.parse(JSON.stringify(saved))));
  assert.equal(isSavedGame({ ...saved, elapsedMs: -1 }), false);
  assert.equal(isSavedGame({ ...saved, game: { state: saved.game.state } }), false);
  assert.equal(isSavedGame("{}"), false);
});

test("left-handed layout mirrors the top row and its drop targets", () => {
  const g = geometry(1000, 800, klondike, true);
  assert.equal(slotPosition(g, { kind: "stock" }).x, columnX(g, 6));
  assert.equal(slotPosition(g, { kind: "foundation", index: 0 }).x, columnX(g, 0));
  const mid = (col: number) => columnX(g, col) + g.cardW / 2;
  assert.deepEqual(dropTarget(g, mid(1), g.topY + 10), { kind: "foundation", index: 1 });
  assert.equal(dropTarget(g, mid(5), g.topY + 10), null, "the waste is not a drop target");
});

test("settings saved before a setting existed keep their values", async () => {
  const { withSettingDefaults } = await import("../src/core/records.js");
  const old = { version: 1, drawCount: 3, theme: "dark", leftHanded: true };
  const upgraded = withSettingDefaults(old);
  assert.ok(isSettings(upgraded));
  assert.deepEqual(upgraded, { ...old, game: "klondike", spiderSuits: 1, showScore: false, showTimer: false });
  assert.equal(isSettings(withSettingDefaults("nope")), false);
});
