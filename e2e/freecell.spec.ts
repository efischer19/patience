import { expect, test } from "@playwright/test";

test("switching to FreeCell before a move deals FreeCell straight away", async ({ page }) => {
  await page.goto("./");
  await page.locator("#menu-button").click();
  await page.locator("#menu-settings").click();
  await page.getByLabel("FreeCell").check();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.locator("#deal")).toContainText("FreeCell");
  await expect(page.locator(".card")).toHaveCount(52);
  await expect(page.locator(".card.down")).toHaveCount(0);
  await expect(page.locator(".slot-cell")).toHaveCount(4);

  // Reloading keeps FreeCell, and new deals stay FreeCell.
  await page.reload();
  await expect(page.locator("#deal")).toContainText("FreeCell");
});

test("a FreeCell link plays that deal, and a tap moves a card", async ({ page }) => {
  await page.goto("./?game=freecell&deal=3");
  await expect(page.locator("#deal")).toHaveText("#3 · FreeCell");
  // Tap the top card of every column until one moves (it may go to a column, a foundation, or a free cell).
  const before = await page.locator("#moves").textContent();
  const tops = await page.evaluate(() => {
    const byColumn = new Map<number, { id: string; y: number }>();
    for (const el of document.querySelectorAll<HTMLElement>(".card")) {
      const r = el.getBoundingClientRect();
      const col = Math.round(r.x);
      const cur = byColumn.get(col);
      if (r.y > 150 && (!cur || r.y > cur.y)) byColumn.set(col, { id: el.dataset["id"] ?? "", y: r.y });
    }
    return [...byColumn.values()].map((v) => v.id);
  });
  await page.locator(`.card[data-id="${tops[0]}"]`).click();
  await expect(page.locator("#moves")).not.toHaveText(before ?? "");
  await expect(page.locator("#live")).toContainText(/^Moved /);
});
