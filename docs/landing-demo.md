# Landing-page lesson demo

The demo under the hero ("A lesson that keeps working after the call") is three short pre-rendered videos, one per tutor lesson, not
live code. A card stays put while its content changes (live lesson, review, saved memory) and the chips around it swipe past with real
motion blur. They replaced live drawing because video is hardware-decoded: on a throttled phone the page stays at ~18% main-thread
use with the demo playing, against ~68% for the live canvas demo in the hero.

- **Scene:** `scripts/demo/scene.html`. Everything on screen is a pure function of time (`render(t)`), light theme, 1280x480 CSS px
  at 2x, a 12 s loop that closes seamlessly (t = 12 draws what t = 0 draws). Motion blur is an SVG horizontal blur sized from each
  chip's speed (a 180-degree shutter at 30 fps).
- **Content:** `scripts/demo/lessons.json` (the words, the chips, the three lessons).
- **Render:** `node scripts/demo/render.mjs [physics|maths|chemistry|all]` (about a minute each; needs `ffmpeg`; the font comes from
  `node_modules`). Writes `public/demo/<id>.webm` (VP9), `<id>.mp4` (H.264, fallback) and `<id>-poster.jpg`, and
  `src/components/marketing/data/demo-lessons.json` (captions and the text version). `--preview` writes a handful of frames to `/tmp`.
  Re-render after changing the scene, the lessons or the brand colours, and commit the outputs (about 0.9 MB per lesson).
- **Page:** `src/components/marketing/lesson-demo.tsx`. Only the selected, visible video plays; the other two are not even fetched
  (`preload="none"`). Visitors who prefer reduced motion see the poster and can press play; there is always a pause button; each lesson
  has a "Read this lesson as text" alternative; the videos are hidden from assistive technology because the text carries the content.
- **Not done yet:** a dark-theme render (the stage is light on both themes), and the hero's own live demo is still in place.
