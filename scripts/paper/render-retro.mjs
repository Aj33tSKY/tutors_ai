// Renders scripts/paper/retro.html (curved vintage stripes with halftone and wear) to public/paper/retro-{dark,light}.jpg (needs ffmpeg). node scripts/paper/render-retro.mjs
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, "../..");
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 2800, height: 1500 } });
for (const theme of ["dark", "light"]) {
  await p.goto(`file://${join(here, "retro.html")}?theme=${theme}`); await p.waitForSelector("body[data-ready]"); await p.waitForTimeout(500);
  const png = join("/tmp", `retro-${theme}.png`);
  await p.locator("#s").screenshot({ path: png, type: "png" });
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", png, "-vf", "scale=2400:-2", "-q:v", "6", join(root, `public/paper/retro-${theme}.jpg`)]); rmSync(png);
}
await b.close();
