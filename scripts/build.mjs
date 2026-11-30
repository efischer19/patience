// Copies public/ into dist/ after tsc has compiled src/ there, and stamps
// the build id into any file that contains __BUILD_ID__ (the service worker
// uses it to name its cache). Node standard library only.
import { cp, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

const root = new URL("..", import.meta.url).pathname;
const dist = join(root, "dist");

function buildId() {
  try {
    return execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: root }).toString().trim();
  } catch {
    return Date.now().toString(36);
  }
}

await cp(join(root, "public"), dist, { recursive: true });

const id = buildId();
for (const entry of await readdir(dist, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile() || !/\.(html|js|webmanifest)$/.test(entry.name)) continue;
  const file = join(entry.parentPath, entry.name);
  const text = await readFile(file, "utf8");
  if (text.includes("__BUILD_ID__")) await writeFile(file, text.replaceAll("__BUILD_ID__", id));
}
console.log(`built dist/ (${id})`);
