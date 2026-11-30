import { type Page, expect, test } from "@playwright/test";

const live = (page: Page) => page.locator("#live");
const up = (suit: string, rank: number) => ({ suit, rank, faceUp: true });
const down = (suit: string, rank: number) => ({ suit, rank, faceUp: false });
const run = (suit: string, from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => up(suit, from + i));

/**
 * A position where every kind of move is available in turn: draw, waste to
 * foundation, column to foundation (turning a card up), a run between
 * columns, foundation to column, and a king into an empty column.
 */
function position() {
  const used = new Set<string>();
  const foundations = [run("S", 1, 5), run("H", 1, 3), run("D", 1, 7), []];
  const tableau = [[down("C", 13), up("H", 4)], [up("S", 10), up("H", 9), up("C", 8)], [up("D", 11)], [], [], [], []];
  for (const c of [...foundations.flat(), ...tableau.flat(), { suit: "S", rank: 6 }]) used.add(`${c.suit}${c.rank}`);
  const rest = ["S", "H", "D", "C"].flatMap((s) => Array.from({ length: 13 }, (_, i) => down(s, i + 1))).filter((c) => !used.has(`${c.suit}${c.rank}`));
  const state = {
    variant: "klondike", seed: 5, drawCount: 1,
    suits: 4,
    cells: [],
    stock: [...rest, down("S", 6)], waste: [], foundations, tableau,
    moves: 0, recycles: 0, score: 0,
  };
  return JSON.stringify({ version: 1, game: { state, past: [] }, elapsedMs: 0, counted: true, won: false });
}

async function seed(page: Page) {
  await page.addInitScript((value) => {
    if (!sessionStorage.getItem("seeded")) {
      sessionStorage.setItem("seeded", "1");
      localStorage.setItem("patience:game", value);
    }
  }, position());
  await page.goto("./");
  await expect(page.locator("#deal")).toContainText("#5");
}

async function keys(page: Page, ...names: string[]) {
  for (const name of names) await page.keyboard.press(name);
}

test("every kind of move can be made with the keyboard alone", async ({ page }) => {
  await seed(page);
  // Tab from the page start: Undo is disabled, so New deal, Theme, Menu, then the board.
  await keys(page, "Tab", "Tab", "Tab", "Tab");
  await expect(page.locator(":focus")).toHaveAttribute("aria-label", /^Stock, /);
  await expect(page.locator("#board [tabindex='0']")).toHaveCount(1);

  await keys(page, "Enter");
  await expect(live(page)).toHaveText("Drew 6 of spades.");

  await keys(page, "ArrowRight", "Enter", "Enter");
  await expect(live(page)).toHaveText("Moved 6 of spades to foundation 1.");

  await keys(page, "ArrowDown", "ArrowLeft", " ", " ");
  await expect(live(page)).toHaveText("Moved 4 of hearts to foundation 2. Turned up king of clubs.");

  await keys(page, "ArrowRight", "ArrowUp", "ArrowUp", "Enter");
  await expect(live(page)).toContainText("Picked up 10 of spades and 2 more.");
  await keys(page, "ArrowRight", "Enter");
  await expect(live(page)).toHaveText("Moved 10 of spades and 2 more to column 3.");

  // ArrowUp walks up the column's face-up cards first, then into the top row.
  await keys(page, "ArrowUp", "ArrowUp", "ArrowUp", "ArrowUp", "ArrowRight", "ArrowRight", "ArrowRight");
  await expect(page.locator(":focus")).toHaveAttribute("aria-label", "7 of diamonds, foundation 3");
  await keys(page, "Enter", "ArrowDown", "ArrowLeft", "ArrowLeft", "ArrowLeft", "Enter");
  await expect(live(page)).toHaveText("Moved 7 of diamonds to column 3.");

  await keys(page, "ArrowLeft", "ArrowLeft", "Enter", "ArrowRight", "Escape");
  await expect(live(page)).toHaveText("Put down.");
  await keys(page, "ArrowLeft", "Enter", "ArrowRight", "Enter");
  await expect(live(page)).toHaveText("Moved king of clubs to column 2.");
  await expect(page.locator("#moves")).toHaveText("6");
});

test("a screen reader's activate command (a click with no pointer) picks up and puts down", async ({ page }) => {
  await page.goto("./?deal=42");
  const ace = page.locator('.card[data-id="S1"]');
  await ace.dispatchEvent("click");
  await expect(live(page)).toContainText("Picked up ace of spades.");
  await ace.dispatchEvent("click");
  await expect(live(page)).toHaveText("Moved ace of spades to foundation 1. Turned up 8 of spades.");
  await page.locator(".slot-stock").dispatchEvent("click");
  await expect(live(page)).toHaveText("Drew 7 of clubs.");
});

test("face-down cards stay distinguishable in forced colours", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto("./?deal=42");
  const adjust = await page.locator(".card.down").first().evaluate((el) => getComputedStyle(el).forcedColorAdjust);
  expect(adjust).toBe("none");
});
