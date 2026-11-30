// Renders scripts/paper/notes.html to public/paper/notes-paper.jpg (the static background of the closing section). node scripts/paper/render-notes.mjs
import { chromium } from "@playwright/test";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, "../..");
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 2880, height: 1500 } });
await p.goto("file://" + join(here, "notes.html")); await p.waitForSelector("body[data-ready]"); await p.waitForTimeout(600);
await p.locator("#sheet").screenshot({ path: join(root, "public/paper/notes-paper.jpg"), type: "jpeg", quality: 78 });
await b.close();
