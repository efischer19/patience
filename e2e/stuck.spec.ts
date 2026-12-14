import { expect, test } from "@playwright/test";

type CardSpec = { suit: "S" | "H" | "D" | "C"; rank: number; faceUp: boolean };
const up = (suit: CardSpec["suit"], rank: number): CardSpec => ({ suit, rank, faceUp: true });
const down = (suit: CardSpec["suit"], rank: number): CardSpec => ({ suit, rank, faceUp: false });

/** Build a valid 52-card Klondike state by tucking all remaining cards face-down under col 6. */
function makeFullKlondike(parts: {
  seed: number;
  drawCount?: 1 | 3;
  stock: CardSpec[];
  waste: CardSpec[];
  foundations?: [CardSpec[], CardSpec[], CardSpec[], CardSpec[]];
  tableau: [CardSpec[], CardSpec[], CardSpec[], CardSpec[], CardSpec[], CardSpec[], CardSpec[]];
  moves?: number;
}) {
  const used = new Set<string>();
  const foundations = parts.foundations ?? [[], [], [], []];
  for (const pile of [parts.stock, parts.waste, ...foundations, ...parts.tableau]) {
    for (const c of pile) used.add(`${c.suit}${c.rank}`);
  }
  const rest: CardSpec[] = [];
  for (const suit of ["S", "H", "D", "C"] as const) {
    for (let rank = 1; rank <= 13; rank++) {
      if (!used.has(`${suit}${rank}`)) rest.push(down(suit, rank));
    }
  }
  const tableau = parts.tableau.map((col, i) => (i === 6 ? [...rest, ...col] : [...col]));
  return {
    variant: "klondike",
    seed: parts.seed,
    drawCount: parts.drawCount ?? 1,
    suits: 4,
    cells: [],
    stock: parts.stock,
    waste: parts.waste,
    foundations,
    tableau,
    moves: parts.moves ?? 1,
    recycles: 0,
    score: 0,
  };
}

test("shows stuck notice on a dead-end deal, stays dismissed across stock cycles, and starts a new deal immediately", async ({ page }) => {
  // Dead-end Klondike: stock/waste hold only 10s, tableau tops are all non-connecting ranks with no Aces/Kings playable.
  const state = makeFullKlondike({
    seed: 123,
    stock: [down("S", 10), down("C", 10)],
    waste: [up("H", 10)],
    tableau: [
      [down("S", 2), up("H", 5)],
      [down("H", 2), up("D", 5)],
      [down("D", 2), up("S", 5)],
      [down("C", 2), up("C", 5)],
      [down("S", 3), up("H", 8)],
      [down("H", 3), up("D", 8)],
      [up("S", 8)],
    ],
    moves: 2,
  });
  const saved = { version: 1, game: { state, past: [] }, elapsedMs: 5000, counted: true, won: false };

  await page.addInitScript((value) => {
    if (!sessionStorage.getItem("seeded")) {
      sessionStorage.setItem("seeded", "1");
      localStorage.setItem("patience:game", value);
    }
  }, JSON.stringify(saved));

  await page.goto("./");
  const stuckToast = page.locator("#stuck-toast");
  await expect(stuckToast).toBeVisible();
  await expect(stuckToast).toContainText("No useful moves left.");

  // Dismiss hides it and keeps it hidden even if you keep cycling the stock while stuck.
  await page.locator("#stuck-close").click();
  await expect(stuckToast).toBeHidden();
  await page.getByRole("button", { name: /Stock,/ }).click();
  await expect(stuckToast).toBeHidden();

  // Reloading a stuck deal shows the notice again, now with Undo available from the stock click.
  await page.reload();
  await expect(stuckToast).toBeVisible();
  await expect(page.locator("#stuck-undo")).toBeVisible();
  await expect(page.locator("#stuck-restart")).toBeVisible();

  // Clicking New deal from the stuck notice starts a fresh deal immediately without extra confirmation.
  await page.locator("#stuck-new").click();
  await expect(page.locator("#confirm-new")).toBeHidden();
  await expect(stuckToast).toBeHidden();
  await expect(page.locator("#moves")).toHaveText("0");
});

test("appears live when a move causes a deadlock and hides when undone via the notice", async ({ page }) => {
  // One move before deadlock: H7 on waste plays onto S8 in col 6, leaving zero useful moves afterward.
  const state = makeFullKlondike({
    seed: 321,
    stock: [down("S", 10)],
    waste: [up("H", 7)],
    tableau: [
      [down("S", 2), up("H", 4)],
      [down("H", 2), up("D", 4)],
      [down("D", 2), up("S", 4)],
      [down("C", 2), up("C", 4)],
      [down("S", 3), up("H", 12)],
      [down("H", 3), up("D", 12)],
      [up("S", 8)],
    ],
    moves: 3,
  });
  const saved = { version: 1, game: { state, past: [] }, elapsedMs: 5000, counted: true, won: false };

  await page.addInitScript((value) => {
    if (!sessionStorage.getItem("seeded")) {
      sessionStorage.setItem("seeded", "1");
      localStorage.setItem("patience:game", value);
    }
  }, JSON.stringify(saved));

  await page.goto("./");
  const stuckToast = page.locator("#stuck-toast");
  // Not stuck yet: H7 can move from waste onto S8.
  await expect(stuckToast).toBeHidden();

  await page.locator('.card[data-id="H7"]').click();
  await expect(stuckToast).toBeVisible();
  await expect(page.locator("#live")).toContainText("No useful moves left.");

  // Undo from the stuck notice escapes the dead end and hides the notice.
  await page.locator("#stuck-undo").click();
  await expect(stuckToast).toBeHidden();
});

test("menu popover does not cover the menu button on compact 320px viewports when header wraps", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("./?game=klondike&deal=58&draw=3");
  await expect(page.locator("#stuck-toast")).toBeVisible();

  const menuBtn = page.locator("#menu-button");
  const menu = page.locator("#menu");
  await menuBtn.click();
  await expect(menu).toBeVisible();

  // Clicking the menu button again must not be intercepted by the open menu popover.
  await menuBtn.click();
  await expect(menu).toBeHidden();
});
