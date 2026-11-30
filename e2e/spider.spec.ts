import { expect, test } from "@playwright/test";

test("Spider deals 104 cards and the stock deals a row", async ({ page }) => {
  await page.goto("./?game=spider&deal=4");
  await expect(page.locator("#deal")).toHaveText("#4 · Spider, one suit");
  await expect(page.locator(".card")).toHaveCount(104);
  await expect(page.locator(".card:not(.down)")).toHaveCount(10);
  const stock = page.locator(".slot-stock");
  await expect(stock).toHaveAttribute("aria-label", "Stock, 5 deals left. Deal a row.");
  await stock.click();
  await expect(page.locator("#moves")).toHaveText("1");
  await expect(page.locator(".card:not(.down)")).toHaveCount(20);
  await expect(stock).toHaveAttribute("aria-label", "Stock, 4 deals left. Deal a row.");
});

test("Spider's suit count is a setting", async ({ page }) => {
  await page.goto("./");
  await page.locator("#menu-button").click();
  await page.locator("#menu-settings").click();
  await page.getByLabel("Spider").check();
  await page.getByLabel("Four (hardest)").check();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.locator("#deal")).toContainText("Spider, four suits");
});
