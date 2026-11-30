# Landing-page videos

Two pre-rendered videos replace what used to be live drawing on the landing page: the hero's blurred video call, and the tabbed lesson demo under it.
Both are hardware-decoded video, so the page sits at 3-4% main-thread use at the top (the old live hero was 99% on a throttled phone, 68% after the first
rewrite).

## The lesson demo (under the hero)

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
  (`preload="none"`). Visitors who prefer reduced motion see the poster. There are no player controls and no text alternative by design
  (the videos are hidden from assistive technology, so they are decoration).
- **Motion:** the chips live on one wide canvas (pages A, B, C and A again, one stage width apart). A pan moves the whole canvas as one
  rigid sheet (ease in and out over 1 s, every chip at the same speed), and the motion blur follows that one speed. At rest nothing
  moves. Page A repeats at the end, which is what closes the loop.

## The hero video call

`scripts/demo/hero-call.html`, rendered twice: `hero-call` (landscape, 1280 x 720, two wide tiles side by side like a call in a browser window; shown as a rounded window across the right of the hero) and `hero-portrait` (720 x 720, for phones, where landscape text would be too small). `HeroVideo` gives only the fitting one its sources, so a phone never downloads the landscape file. A tutor and a student on a video call, softened rather than hidden (the two
photographs in `public/images/marketing`, framed on the person, at 5 px blur with a light lilac wash, so you can see who is doing what), with simple bar waveforms driven by the app's real speech-energy data
for the same lesson, live transcription with the key moment highlighted (the speaker is named in the transcript card, so the tiles carry no labels), the insight cards the lesson produces, and a "saved to your lesson
memory" pill. Component: `src/components/marketing/hero-video.tsx` (plays only while visible; visitors who prefer reduced motion see the still poster; there are deliberately no player controls).
It is shown whole at every width (`object-fit: contain` on a panel in the video's own lilac, so a wide monitor never crops the top and bottom) and sits square under the copy when the hero stacks.
The hero shows three duos (physics, maths, chemistry), each a tutor clip and a student clip blurred at 8 px, 12 s each. The canvas swipes with motion blur between duos (36 s loop, closing on the first duo). Clips live in `scripts/demo/footage/` (git-ignored) and are listed in `settings.json`; see the README there. A page's content depends only on its own clock, so the loop is seamless.

## Rendering

`node scripts/demo/render.mjs hero` renders the hero; `physics`, `maths`, `chemistry` or `all` render the others.

## Still to do

- A dark-theme render (the stages are light on both themes).
- The live demo code is now unused (`lesson-signal.tsx`, `audio-waveform.tsx`, the `conversation-*.css` files and the related hero rules in
  `landing-page.css`/`globals.css`); the lesson data and speech energy in `data/` are still read by the render script. Delete the rest once
  the videos have been reviewed on real devices.
