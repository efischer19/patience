// Copies public/ into dist/ after tsc has compiled src/ there, then stamps
// __BUILD_ID__ (a new id every build) and __PRECACHE__ (every file the app
// needs offline) into the files that contain them, i.e. the service worker.
// Node standard library only.
import { cp, readdir, readFile, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { execFileSync } from "node:child_process";

const root = new URL("..", import.meta.url).pathname;
const dist = join(root, "dist");

function buildId() {
  const time = Date.now().toString(36);
  try {
    return `${execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: root }).toString().trim()}-${time}`;
  } catch {
    return time;
  }
}

await cp(join(root, "public"), dist, { recursive: true });

const id = buildId();
const files = (await readdir(dist, { recursive: true, withFileTypes: true }))
  .filter((e) => e.isFile())
  .map((e) => relative(dist, join(e.parentPath, e.name)).split("\\").join("/"));
const precache = files
  .filter((f) => !f.endsWith(".map") && f !== "sw.js" && !f.startsWith(".") && f !== "icons/maskable.svg")
  .map((f) => `./${f}`)
  .sort();
for (const f of files.filter((f) => /\.(html|js|webmanifest)$/.test(f))) {
  const file = join(dist, f);
  const text = await readFile(file, "utf8");
  if (!text.includes("__BUILD_ID__") && !text.includes("__PRECACHE__")) continue;
  await writeFile(file, text.replaceAll("__BUILD_ID__", id).replaceAll("__PRECACHE__", JSON.stringify(precache)));
}
console.log(`built dist/ (${id})`);
