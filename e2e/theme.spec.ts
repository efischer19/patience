import { type Page, expect, test } from "@playwright/test";

const scheme = (page: Page) => page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);
const storedTheme = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("patience:settings") ?? "{}").theme);
const toggle = (page: Page) => page.locator("#theme-toggle");

test("on a light device, the toggle pins dark and then goes back to following the device", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("./");
  await expect(toggle(page)).toHaveAccessibleName("Switch to dark theme");

  await toggle(page).click();
  expect(await scheme(page)).toBe("dark");
  expect(await storedTheme(page)).toBe("dark");
  await expect(toggle(page)).toHaveAccessibleName("Switch to light theme");

  // Stays dark across a reload, applied before the app's module runs.
  await page.reload();
  expect(await page.locator('meta[name="color-scheme"]').getAttribute("content")).toBe("dark");
  expect(await scheme(page)).toBe("dark");

  // Back to light = back to following the device, not pinning light.
  await toggle(page).click();
  expect(await scheme(page)).toBe("light dark");
  expect(await storedTheme(page)).toBe("system");

  // The settings dialog agrees.
  await page.locator("#menu-button").click();
  await page.locator("#menu-settings").click();
  await expect(page.getByLabel("Match device")).toBeChecked();
});

test("on a dark device, the toggle pins light", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("./");
  await expect(toggle(page)).toHaveAccessibleName("Switch to light theme");
  await toggle(page).click();
  expect(await scheme(page)).toBe("light");
  expect(await storedTheme(page)).toBe("light");
});
