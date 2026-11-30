import { type Page, expect, test } from "@playwright/test";

const live = (page: Page) => page.locator("#live");
const openMenu = (page: Page) => page.locator("#menu-button").click();

test("the address bar always links to the deal in play", async ({ page }) => {
  await page.goto("./");
  await expect(page).toHaveURL(/\?game=klondike&deal=\d+$/);
  await page.goto("./?game=spider&deal=9&suits=2");
  await expect(page.locator("#deal")).toHaveText("#9 · Spider, two suits");
  await expect(page).toHaveURL(/\?game=spider&deal=9&suits=2$/);
});

test("restart this deal starts the same cards over, after asking", async ({ page }) => {
  await page.goto("./?deal=42");
  await page.locator('.card[data-id="S1"]').click();
  await expect(page.locator("#moves")).toHaveText("1");
  await openMenu(page);
  await page.locator("#menu-restart").click();
  await expect(page.locator("#confirm-new-title")).toHaveText("Restart this deal?");
  await page.getByRole("button", { name: "Restart" }).click();
  await expect(page.locator("#moves")).toHaveText("0");
  await expect(page.locator("#deal")).toHaveText("#42 · Klondike, draw one");
  await expect(live(page)).toHaveText("Restarted Klondike, draw one, number 42.");
  // The ace is back in column 4.
  await expect(page.locator('.card[data-id="S1"]')).toHaveAttribute("aria-label", "ace of spades, column 4");
});

test("play deal by number checks the number, then deals it", async ({ page }) => {
  await page.goto("./?deal=1");
  await openMenu(page);
  await page.locator("#menu-play-deal").click();
  const input = page.getByLabel("Deal number");
  await expect(page.locator("#play-deal-mode")).toHaveText("Klondike, draw one");
  await input.fill("4294967296");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(page.locator("#play-deal")).toBeVisible();
  expect(await input.evaluate((el: HTMLInputElement) => el.validity.valid)).toBe(false);
  await input.fill("#1234");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(page.locator("#deal")).toHaveText("#1234 · Klondike, draw one");
  await expect(page).toHaveURL(/deal=1234/);
});

test("share copies a link to this deal where there's no share sheet", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.addInitScript(() => Object.defineProperty(navigator, "share", { value: undefined }));
  await page.goto("./?game=freecell&deal=77");
  await openMenu(page);
  await page.locator("#menu-share").click();
  await expect(live(page)).toHaveText("Link to this deal copied.");
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toMatch(/^http:\/\/localhost:\d+\/\?game=freecell&deal=77$/);
});

test("the win dialog offers to replay the deal", async ({ page }) => {
  await page.goto("./");
  await expect(page.locator("#win").getByRole("button", { name: "Replay this deal", includeHidden: true })).toHaveCount(1);
});
