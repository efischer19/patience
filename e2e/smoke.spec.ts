import { type Page, expect, test } from "@playwright/test";

const card = (page: Page, id: string) => page.locator(`.card[data-id="${id}"]`);
const live = (page: Page) => page.locator("#live");

// Deal 42 opens with the ace of spades on column 4, and the 7 of hearts on
// column 7 fits on the 8 of spades the ace uncovers (see test/klondike.test.ts).

test("tap, keyboard, undo and resume", async ({ page }) => {
  await page.goto("./?deal=42");
  await expect(page.locator(".card")).toHaveCount(52);

  await card(page, "S1").click();
  await expect(live(page)).toHaveText("Moved ace of spades to foundation 1. Turned up 8 of spades.");
  await expect(page.locator("#moves")).toHaveText("1");

  // Keyboard: focus the 7 of hearts, pick it up, move to column 4, put it down.
  await card(page, "H7").focus();
  await page.keyboard.press("Enter");
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Enter");
  await expect(live(page)).toContainText("Moved 7 of hearts to column 4.");

  await page.keyboard.press("u");
  await expect(live(page)).toHaveText("Undone.");
  await expect(page.locator("#moves")).toHaveText("3");

  await page.goto("./");
  await expect(live(page)).toHaveText("Resumed deal 42.");
  await expect(page.locator("#moves")).toHaveText("3");
});

test("plays offline once loaded", async ({ page, context }) => {
  await page.goto("./?deal=7");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((resolve) => navigator.serviceWorker.addEventListener("controllerchange", resolve, { once: true }));
    }
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator(".card")).toHaveCount(52);
  await expect(page.locator("#deal")).toContainText("#7");
  await context.setOffline(false);
});

test("auto-complete finishes a nearly won game and the win is counted", async ({ page }) => {
  // Foundations hold ace to queen of each suit; three kings sit in columns
  // and the king of clubs is on the waste. Moving it lets the rest finish.
  const suits = ["S", "H", "D", "C"] as const;
  const up = (suit: string, rank: number) => ({ suit, rank, faceUp: true });
  const state = {
    variant: "klondike",
    seed: 99,
    drawCount: 1,
    suits: 4,
    cells: [],
    stock: [],
    waste: [up("C", 13)],
    foundations: suits.map((s) => Array.from({ length: 12 }, (_, i) => up(s, i + 1))),
    tableau: [[up("S", 13)], [up("H", 13)], [up("D", 13)], [], [], [], []],
    moves: 200,
    recycles: 0,
    score: 0,
  };
  const saved = { version: 1, game: { state, past: [] }, elapsedMs: 60_000, counted: true, won: false };
  await page.addInitScript((value) => {
    if (!sessionStorage.getItem("seeded")) {
      sessionStorage.setItem("seeded", "1");
      localStorage.setItem("patience:game", value);
    }
  }, JSON.stringify(saved));
  await page.goto("./");
  await expect(page.locator("#deal")).toContainText("#99");

  await card(page, "C13").click();
  const win = page.locator("#win");
  await expect(win).toBeVisible();
  await expect(page.locator("#win-text")).toContainText("Klondike, draw one deal #99, in 204 moves");
  const stats = await page.evaluate(() => JSON.parse(localStorage.getItem("patience:stats") ?? "null"));
  expect(stats.modes["klondike-1"].won).toBe(1);

  await win.getByRole("button", { name: "New deal" }).click();
  await expect(win).toBeHidden();
  await expect(page.locator("#moves")).toHaveText("0");
});
