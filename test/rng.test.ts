import { test } from "node:test";
import assert from "node:assert/strict";
import { mulberry32, shuffled } from "../src/core/rng.js";

test("the same seed gives the same sequence", () => {
  const a = mulberry32(1234);
  const b = mulberry32(1234);
  for (let i = 0; i < 100; i++) assert.equal(a(), b());
});

test("values stay in [0, 1)", () => {
  const r = mulberry32(0);
  for (let i = 0; i < 10_000; i++) {
    const v = r();
    assert.ok(v >= 0 && v < 1);
  }
});

test("shuffled is a permutation and leaves its input alone", () => {
  const input = Array.from({ length: 52 }, (_, i) => i);
  const out = shuffled(input, mulberry32(7));
  assert.deepEqual(input, Array.from({ length: 52 }, (_, i) => i));
  assert.deepEqual(out.toSorted((x, y) => x - y), input);
  assert.notDeepEqual(out, input);
});

test("different seeds give different deals", () => {
  const input = Array.from({ length: 52 }, (_, i) => i);
  assert.notDeepEqual(shuffled(input, mulberry32(1)), shuffled(input, mulberry32(2)));
});
