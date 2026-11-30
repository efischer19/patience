import { test } from "node:test";
import assert from "node:assert/strict";
import { newGame } from "../src/core/history.js";
import {
  DEFAULT_SETTINGS,
  EMPTY_STATS,
  isSavedGame,
  isSettings,
  isStats,
  recordAbandoned,
  recordPlayed,
  recordWin,
} from "../src/core/records.js";
import { geometry, dropTarget, columnX, slotPosition } from "../src/ui/layout.js";
import { klondike } from "../src/core/klondike.js";

test("stats count plays, wins, streaks and bests per draw mode", () => {
  let s = EMPTY_STATS;
  s = recordPlayed(s, 1);
  s = recordWin(s, 1, 120, 300_000);
  s = recordPlayed(s, 1);
  s = recordWin(s, 1, 140, 200_000);
  assert.deepEqual(s.draw1, { played: 2, won: 2, streak: 2, bestStreak: 2, fewestMoves: 120, fastestMs: 200_000 });
  s = recordPlayed(s, 1);
  s = recordAbandoned(s, 1);
  assert.equal(s.draw1.streak, 0);
  assert.equal(s.draw1.bestStreak, 2);
  assert.deepEqual(s.draw3, EMPTY_STATS.draw3);
  s = recordPlayed(s, 3);
  assert.equal(s.draw3.played, 1);
  assert.ok(isStats(JSON.parse(JSON.stringify(s))));
});

test("the record guards reject bad or tampered data", () => {
  assert.ok(isStats(EMPTY_STATS));
  assert.equal(isStats({ ...EMPTY_STATS, draw1: { ...EMPTY_STATS.draw1, won: 5 } }), false, "more wins than plays");
  assert.equal(isStats({ version: 2, draw1: EMPTY_STATS.draw1, draw3: EMPTY_STATS.draw3 }), false);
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
  assert.deepEqual(upgraded, { ...old, showScore: false, showTimer: false });
  assert.equal(isSettings(withSettingDefaults("nope")), false);
});
