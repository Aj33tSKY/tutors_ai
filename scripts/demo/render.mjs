// Renders the landing-page demos to video. Usage:
//   node scripts/demo/render.mjs [physics|maths|chemistry|hero|hero-call|hero-portrait|all] [--preview]  (the hero needs the clips in scripts/demo/footage/)
// "physics", "maths" and "chemistry" are the tabbed lesson demos under the hero (scene.html); "hero" is the blurred video-call scene
// in the hero (hero-call.html). Each scene is drawn frame by frame (everything on screen is a pure function of time), then encoded to
// WebM (VP9) and MP4 (H.264) with ffmpeg (the MP4 has a keyframe every second so it resumes quickly; keep the WebM default: VP9 with short keyframe intervals failed to decode in some Chrome setups), plus a poster image, in public/demo/. The lesson text used by the page (captions, transcript)
// is written to src/components/marketing/data/demo-lessons.json. --preview writes a handful of frames to /tmp instead (--moments=0,4.5,11.97 chooses which).
// Needs ffmpeg on the path; the font comes from node_modules.
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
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
  ...lessons.map((lesson) => ({ id: lesson.id, file: "scene.html", width: 1280, height: 600, seconds: SECONDS, data: lesson, posterAt: 4.2, moments: [0, 2, 4, 4.7, 4.95, 5.6, 7.2, 8.9, 9.1, 10.9, 11.5, 11.9] })),
  // The hero: a blurred video call, three duos in a row (12 s each, with a motion-blurred swipe between them), 36 s in all.
  // Two layouts of the same call: landscape for desktops and tablets, portrait (square) for phones, where landscape text would be too small.
  { id: "hero-call", file: "hero-call.html", width: 1280, height: 800, seconds: 36, posterAt: 8.2, moments: [0, 3.7, 8, 11.3, 11.5, 11.7, 14, 20, 23.5, 26, 32, 35.5], data: null, layout: "wide", scale: 1.5 },   // shown at most ~1200 css px wide, so 1920 x 1080 is plenty and keeps the file small
  { id: "hero-portrait", file: "hero-call.html", width: 720, height: 720, seconds: 36, posterAt: 8.2, moments: [0, 3.7, 8, 11.5, 14, 20, 23.5, 32], data: null, layout: "portrait" },
];
const aliases = { "hero-wide": "hero-call" };

/**
 * Real footage for the hero: scripts/demo/footage/settings.json lists the duos (see the README there). Each clip is cut from `start`,
 * 14 s of it is turned into numbered frames, optional `delogo` ("x:y:w:h", in source pixels) paints out a logo, and a clip shorter
 * than that dissolves back into its own start. The speech energy driving the waveform bars comes from the app's lesson-speech data.
 */
function prepareFootage() {
  const dir = join(here, "footage"), file = join(dir, "settings.json");
  if (!existsSync(file)) throw new Error("scripts/demo/footage/settings.json is missing; see scripts/demo/footage/README.md");
  const settings = JSON.parse(readFileSync(file, "utf8")), pages = [];
  settings.duos.forEach((duo, k) => {
    const page = { lesson: lessons.find((l) => l.id === duo.lesson), speech: { tutor: speech.exchanges[duo.speech].tutor, student: speech.exchanges[duo.speech].student }, footage: {} };
    if (!page.lesson) throw new Error(`Unknown lesson "${duo.lesson}" in settings.json`);
    for (const who of ["tutor", "student"]) {
      const c = duo[who], frames = join("/tmp", `demo-footage-${k}-${who}`); rmSync(frames, { recursive: true, force: true }); mkdirSync(frames, { recursive: true });
      const start = c.start ?? 0, src = join(dir, c.file), look = [...(c.delogo ? [`delogo=${c.delogo}`] : []), "fps=30", "scale=-2:1500:flags=lanczos"].join(",");
      const left = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", src]).toString()) - start;
      // A clip with less than 14 s left plays at normal speed and dissolves back into its own start (a 1 s crossfade), never slowed or reversed.
      if (left >= 14.2) execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-ss", String(start), "-i", src, "-t", "14", "-an", "-vf", look, "-q:v", "4", join(frames, "%04d.jpg")]);
      else execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-ss", String(start), "-i", src, "-ss", String(start), "-i", src, "-filter_complex", `[0:v]${look}[a];[1:v]${look}[b];[a][b]xfade=transition=fade:duration=1:offset=${(left - 1).toFixed(3)}[v]`, "-map", "[v]", "-t", "14", "-q:v", "4", join(frames, "%04d.jpg")]);
      const n = readdirSync(frames).length; if (n < 30) throw new Error(`${c.file}: nothing left after ${c.start ?? 0} s`);
      page.footage[who] = { dir: "file://" + frames, frames: n, position: c.position ?? "50% 30%", positionWide: c.positionWide, zoom: c.zoom };
    }
    pages.push(page);
  });
  console.log(`hero-call: ${pages.length} duos from scripts/demo/footage/`);
  return { blur: settings.blur ?? 8, pages };
}
const heroWanted = wanted === "hero" || wanted === "hero-call" || wanted === "hero-portrait" || wanted === "hero-wide" || wanted === "all";
if (heroWanted) { const f = prepareFootage(); for (const sc of scenes.filter((x) => x.id.startsWith("hero-"))) sc.data = { ...f, layout: sc.layout }; }
const chosen = wanted === "all" ? scenes : wanted === "hero" ? scenes.filter((s) => s.id.startsWith("hero-")) : scenes.filter((s) => s.id === (aliases[wanted] ?? wanted));
if (!chosen.length) throw new Error(`No scene "${wanted}". Choose one of: ${scenes.map((s) => s.id).join(", ")}, hero, all`);
const out = join(root, "public/demo"); mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
for (const scene of chosen) {
  const page = await browser.newPage({ viewport: { width: scene.width, height: scene.height }, deviceScaleFactor: scene.scale ?? SCALE });
  await page.goto("file://" + join(here, scene.file));
  await page.evaluate((d) => window.setLesson(d), scene.data);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400); // let the photographs decode
  const stage = page.locator("#stage");
  const shot = async (t, path, type = "jpeg") => { await page.evaluate((x) => window.render(x), t); await stage.screenshot({ path, type, ...(type === "jpeg" ? { quality: 94 } : {}) }); };
  if (preview) {
    const dir = join("/tmp", `demo-preview-${scene.id}`); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
    const asked = args.find((a) => a.startsWith("--moments="));
    for (const t of asked ? asked.slice(10).split(",").map(Number) : scene.moments) await shot(t, join(dir, `t${String(t).padStart(5, "0")}.png`), "png");
    console.log(`${scene.id}: preview frames in ${dir}`); await page.close(); continue;
  }
  const frames = join("/tmp", `demo-frames-${scene.id}`); rmSync(frames, { recursive: true, force: true }); mkdirSync(frames, { recursive: true });
  const n = FPS * scene.seconds, started = Date.now();
  for (let f = 0; f < n; f++) await shot(f / FPS, join(frames, `${String(f).padStart(4, "0")}.jpg`));
  const input = ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", join(frames, "%04d.jpg")];
  execFileSync("ffmpeg", [...input, "-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "37", "-pix_fmt", "yuv420p", "-row-mt", "1", "-deadline", "good", "-cpu-used", "2", "-an", join(out, `${scene.id}.webm`)]);
  execFileSync("ffmpeg", [...input, "-c:v", "libx264", "-crf", "26", "-g", "30", "-keyint_min", "30", "-sc_threshold", "0", "-preset", "slow", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", join(out, `${scene.id}.mp4`)]);
  await shot(scene.posterAt, join(out, `${scene.id}-poster.jpg`));
  rmSync(frames, { recursive: true, force: true });
  console.log(`${scene.id}: ${n} frames in ${((Date.now() - started) / 1000).toFixed(0)} s`);
  await page.close();
}
writeFileSync(join(root, "src/components/marketing/data/demo-lessons.json"), JSON.stringify(lessons.map(({ id, tab, tabNote, subject, tutorName, tutor, student, review, memory }) => ({ id, tab, tabNote, subject, tutorName, tutor, student, review, memory })), null, 1) + "\n");
await browser.close();
