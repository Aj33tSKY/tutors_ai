// Renders the landing-page lesson demos to video. Usage:
//   node scripts/demo/render.mjs [lesson-id|all] [--preview]
// Each lesson is drawn frame by frame from scripts/demo/scene.html (a pure function of time, with real motion blur on the swiping
// chips), then encoded to WebM (VP9) and MP4 (H.264) with ffmpeg, plus a poster image in public/demo/. The lesson text used by the page (captions, transcript) is
// written to src/components/marketing/data/demo-lessons.json. --preview writes frames of a few moments to /tmp instead. Needs ffmpeg on the path; the font comes from node_modules.
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, "../..");
const FPS = 30, SECONDS = 12, POSTER_AT = 4.2, SCALE = 2;
const lessons = JSON.parse(readFileSync(join(here, "lessons.json"), "utf8"));
const args = process.argv.slice(2), preview = args.includes("--preview");
const wanted = args.find((a) => !a.startsWith("--")) ?? "all";
const chosen = wanted === "all" ? lessons : lessons.filter((l) => l.id === wanted);
if (!chosen.length) throw new Error(`No lesson "${wanted}". Choose one of: ${lessons.map((l) => l.id).join(", ")}, all`);
const out = join(root, "public/demo"); mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 480 }, deviceScaleFactor: SCALE });
await page.goto("file://" + join(here, "scene.html"));
for (const lesson of chosen) {
  await page.evaluate((l) => window.setLesson(l), lesson);
  await page.evaluate(() => document.fonts.ready);
  const stage = page.locator("#stage");
  const shot = async (t, path, type = "jpeg") => { await page.evaluate((x) => window.render(x), t); await stage.screenshot({ path, type, ...(type === "jpeg" ? { quality: 94 } : {}), omitBackground: false }); };
  if (preview) {
    const moments = [0.0, 2.0, 4.0, 4.7, 4.95, 5.6, 7.2, 8.9, 9.1, 10.9, 11.5, 11.9];
    const dir = join("/tmp", `demo-preview-${lesson.id}`); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
    for (const t of moments) await shot(t, join(dir, `t${String(t).padStart(5, "0")}.png`), "png");
    console.log(`${lesson.id}: preview frames in ${dir}`); continue;
  }
  const frames = join("/tmp", `demo-frames-${lesson.id}`); rmSync(frames, { recursive: true, force: true }); mkdirSync(frames, { recursive: true });
  const n = FPS * SECONDS, started = Date.now();
  for (let f = 0; f < n; f++) await shot(f / FPS, join(frames, `${String(f).padStart(4, "0")}.jpg`));
  const input = ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", join(frames, "%04d.jpg")];
  execFileSync("ffmpeg", [...input, "-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "37", "-pix_fmt", "yuv420p", "-row-mt", "1", "-deadline", "good", "-cpu-used", "2", "-an", join(out, `${lesson.id}.webm`)]);
  execFileSync("ffmpeg", [...input, "-c:v", "libx264", "-crf", "26", "-preset", "slow", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", join(out, `${lesson.id}.mp4`)]);
  await shot(POSTER_AT, join(out, `${lesson.id}-poster.jpg`));
  rmSync(frames, { recursive: true, force: true });
  console.log(`${lesson.id}: ${n} frames in ${((Date.now() - started) / 1000).toFixed(0)} s`);
}
writeFileSync(join(root, "src/components/marketing/data/demo-lessons.json"), JSON.stringify(lessons.map(({ id, tab, tabNote, subject, tutorName, tutor, student, review, memory }) => ({ id, tab, tabNote, subject, tutorName, tutor, student, review, memory })), null, 1) + "\n");
await browser.close();
