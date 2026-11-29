// Renders the landing-page demos to video. Usage:
//   node scripts/demo/render.mjs [physics|maths|chemistry|hero|all] [--preview]
// "physics", "maths" and "chemistry" are the tabbed lesson demos under the hero (scene.html); "hero" is the blurred video-call scene
// in the hero (hero-call.html). Each scene is drawn frame by frame (everything on screen is a pure function of time), then encoded to
// WebM (VP9) and MP4 (H.264) with ffmpeg, plus a poster image, in public/demo/. The lesson text used by the page (captions, transcript)
// is written to src/components/marketing/data/demo-lessons.json. --preview writes a handful of frames to /tmp instead.
// Needs ffmpeg on the path; the font comes from node_modules.
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, "../..");
const FPS = 30, SECONDS = 12, SCALE = 2;
const lessons = JSON.parse(readFileSync(join(here, "lessons.json"), "utf8"));
const speech = JSON.parse(readFileSync(join(root, "src/components/marketing/data/lesson-speech.json"), "utf8"));
const args = process.argv.slice(2), preview = args.includes("--preview");
const wanted = args.find((a) => !a.startsWith("--")) ?? "all";

/** Every scene to render. `data` is handed to the page's setLesson(). */
const scenes = [
  ...lessons.map((lesson) => ({ id: lesson.id, file: "scene.html", width: 1280, height: 480, data: lesson, posterAt: 4.2, moments: [0, 2, 4, 4.7, 4.95, 5.6, 7.2, 8.9, 9.1, 10.9, 11.5, 11.9] })),
  // The hero call uses the physics lesson, and its real speech energy (scenario 3 of the app's lesson data).
  { id: "hero-call", file: "hero-call.html", width: 720, height: 720, posterAt: 9.2, moments: [0, 1.6, 3.2, 4.9, 5.5, 7, 9.2, 10.4, 11.5],
    data: { lesson: lessons.find((l) => l.id === "physics"), speech: { tutor: speech.exchanges[3].tutor, student: speech.exchanges[3].student } } },
];
const aliases = { hero: "hero-call" };
const chosen = wanted === "all" ? scenes : scenes.filter((s) => s.id === (aliases[wanted] ?? wanted));
if (!chosen.length) throw new Error(`No scene "${wanted}". Choose one of: ${scenes.map((s) => s.id).join(", ")}, hero, all`);
const out = join(root, "public/demo"); mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
for (const scene of chosen) {
  const page = await browser.newPage({ viewport: { width: scene.width, height: scene.height }, deviceScaleFactor: SCALE });
  await page.goto("file://" + join(here, scene.file));
  await page.evaluate((d) => window.setLesson(d), scene.data);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400); // let the photographs decode
  const stage = page.locator("#stage");
  const shot = async (t, path, type = "jpeg") => { await page.evaluate((x) => window.render(x), t); await stage.screenshot({ path, type, ...(type === "jpeg" ? { quality: 94 } : {}) }); };
  if (preview) {
    const dir = join("/tmp", `demo-preview-${scene.id}`); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
    for (const t of scene.moments) await shot(t, join(dir, `t${String(t).padStart(5, "0")}.png`), "png");
    console.log(`${scene.id}: preview frames in ${dir}`); await page.close(); continue;
  }
  const frames = join("/tmp", `demo-frames-${scene.id}`); rmSync(frames, { recursive: true, force: true }); mkdirSync(frames, { recursive: true });
  const n = FPS * SECONDS, started = Date.now();
  for (let f = 0; f < n; f++) await shot(f / FPS, join(frames, `${String(f).padStart(4, "0")}.jpg`));
  const input = ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", join(frames, "%04d.jpg")];
  execFileSync("ffmpeg", [...input, "-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "37", "-pix_fmt", "yuv420p", "-row-mt", "1", "-deadline", "good", "-cpu-used", "2", "-an", join(out, `${scene.id}.webm`)]);
  execFileSync("ffmpeg", [...input, "-c:v", "libx264", "-crf", "26", "-preset", "slow", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", join(out, `${scene.id}.mp4`)]);
  await shot(scene.posterAt, join(out, `${scene.id}-poster.jpg`));
  rmSync(frames, { recursive: true, force: true });
  console.log(`${scene.id}: ${n} frames in ${((Date.now() - started) / 1000).toFixed(0)} s`);
  await page.close();
}
writeFileSync(join(root, "src/components/marketing/data/demo-lessons.json"), JSON.stringify(lessons.map(({ id, tab, tabNote, subject, tutorName, tutor, student, review, memory }) => ({ id, tab, tabNote, subject, tutorName, tutor, student, review, memory })), null, 1) + "\n");
await browser.close();
