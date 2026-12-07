import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { extname, join, normalize } from "node:path";
import { expect, test } from "@playwright/test";

const dist = new URL("../dist/", import.meta.url).pathname;

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".map": "application/json",
};

const NO_CACHE_FILES = new Set(["/index.html", "/sw.js", "/manifest.webmanifest"]);

test("PWA update precaches fresh JS instead of mixing new HTML with HTTP-cached old JS", async ({ page }) => {
  const realHtml = await readFile(join(dist, "index.html"), "utf8");
  const realMain = await readFile(join(dist, "main.js"), "utf8");
  const realSw = await readFile(join(dist, "sw.js"), "utf8");

  // Simulate the deploy transition where the confirm-new dialog button value
  // changed from "new" (v1) to "go" (v2) across index.html and main.js.
  const v1Html = realHtml.replace('value="go" id="confirm-action"', 'value="new" id="confirm-action"');
  const v1Main = realMain.replace('confirmNew.returnValue === "go"', 'confirmNew.returnValue === "new"');
  expect(v1Html).not.toBe(realHtml);
  expect(v1Main).not.toBe(realMain);

  const stampSw = (id: string) => realSw.replace(/const BUILD = "[^"]+";/, `const BUILD = "${id}";`);

  let release: 1 | 2 = 1;

  // Serve dist/ with the same Cache-Control headers as production (deploy.yml):
  // entry points are no-cache; unhashed assets are cached for a day.
  const server = createServer(async (req, res) => {
    const pathname = decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname);
    const assetPath = pathname === "/" ? "/index.html" : pathname;
    const cacheControl = NO_CACHE_FILES.has(assetPath) ? "no-cache" : "public, max-age=86400";

    if (assetPath === "/index.html") {
      res.writeHead(200, { "content-type": MIME_TYPES[".html"], "cache-control": cacheControl });
      res.end(release === 1 ? v1Html : realHtml);
      return;
    }
    if (assetPath === "/main.js") {
      res.writeHead(200, { "content-type": MIME_TYPES[".js"], "cache-control": cacheControl });
      res.end(release === 1 ? v1Main : realMain);
      return;
    }
    if (assetPath === "/sw.js") {
      res.writeHead(200, { "content-type": MIME_TYPES[".js"], "cache-control": cacheControl });
      res.end(stampSw(release === 1 ? "release-1" : "release-2"));
      return;
    }

    const file = normalize(join(dist, assetPath));
    if (!file.startsWith(dist)) {
      res.writeHead(403).end();
      return;
    }
    try {
      const body = await readFile(file);
      res.writeHead(200, {
        "content-type": MIME_TYPES[extname(file)] ?? "application/octet-stream",
        "cache-control": cacheControl,
      });
      res.end(body);
    } catch {
      res.writeHead(404, { "content-type": "text/plain" }).end("not found");
    }
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  const origin = `http://localhost:${port}`;

  try {
    // 1. Load release 1 and let its service worker install and take control.
    //    This also populates the browser's HTTP cache with v1 main.js (max-age=86400).
    await page.goto(`${origin}/?deal=42`);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) {
        await new Promise((resolve) =>
          navigator.serviceWorker.addEventListener("controllerchange", resolve, { once: true }),
        );
      }
    });

    // 2. Ship release 2 while v1 main.js is still fresh in the HTTP cache, then update.
    release = 2;
    await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      await reg?.update();
    });

    const toast = page.locator("#update-toast");
    await expect(toast).toBeVisible();

    // 3. Apply the waiting update (reloads the page under the v2 service worker).
    await Promise.all([page.waitForEvent("load"), page.locator("#update-now").click()]);
    await expect.poll(() => page.evaluate(() => caches.keys())).toEqual(["patience-release-2"]);
    await expect(page.locator(".card")).toHaveCount(52);

    // 4. Fresh games can still be reset immediately without confirmation.
    const beforeFresh = await page.locator("#deal").textContent();
    await page.locator("#new").click();
    await expect(page.locator("#moves")).toHaveText("0");
    await expect(page.locator("#deal")).not.toHaveText(beforeFresh ?? "");

    // 5. After moving a card, confirming "New deal" must actually clear the game.
    await page.goto(`${origin}/?deal=42`);
    await page.locator('.card[data-id="S1"]').click();
    await expect(page.locator("#moves")).toHaveText("1");

    await page.locator("#new").click();
    const confirmDialog = page.locator("#confirm-new");
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.getByRole("button", { name: "New deal" }).click();
    await expect(confirmDialog).toBeHidden();
    await expect(page.locator("#moves")).toHaveText("0");
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
