import { test } from "node:test";
import assert from "node:assert/strict";
import { dealQuery, matchesLink, parseDealNumber, parseDealQuery } from "../src/core/deal-link.js";

test("deal numbers accept digits and an optional #, within 32 bits", () => {
  assert.equal(parseDealNumber("1234"), 1234);
  assert.equal(parseDealNumber(" #42 "), 42);
  assert.equal(parseDealNumber("0"), 0);
  assert.equal(parseDealNumber("4294967295"), 4294967295);
  for (const bad of ["", "-1", "4294967296", "12a", "1.5", "1e3", "##4"]) assert.equal(parseDealNumber(bad), null, bad);
});

test("links carry only what each game needs, and read back the same", () => {
  const klondike = { game: "klondike", seed: 7, drawCount: 3, suits: 4 } as const;
  assert.equal(dealQuery(klondike), "game=klondike&deal=7&draw=3");
  assert.equal(dealQuery({ ...klondike, drawCount: 1 }), "game=klondike&deal=7");
  const spider = { game: "spider", seed: 9, drawCount: 1, suits: 2 } as const;
  assert.equal(dealQuery(spider), "game=spider&deal=9&suits=2");
  assert.deepEqual(parseDealQuery(`?${dealQuery(spider)}`), { game: "spider", seed: 9, suits: 2 });
  assert.ok(matchesLink(spider, parseDealQuery(dealQuery(spider))));
});

test("a link matches a saved game only if every part it names agrees", () => {
  const saved = { game: "spider", seed: 9, drawCount: 1, suits: 2 } as const;
  assert.ok(matchesLink(saved, {}));
  assert.ok(matchesLink(saved, { seed: 9 }));
  assert.equal(matchesLink(saved, { seed: 10 }), false);
  assert.equal(matchesLink(saved, { suits: 4 }), false);
  assert.equal(matchesLink(saved, { game: "freecell" }), false);
  assert.ok(matchesLink(saved, { drawCount: 3 }), "draw doesn't apply to Spider");
  assert.deepEqual(parseDealQuery("?game=pyramid&deal=x&suits=3"), {});
});
