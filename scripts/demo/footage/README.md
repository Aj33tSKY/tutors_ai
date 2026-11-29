# Footage for the hero video

The hero's two tiles show a tutor and a student on a video call. Until real clips are supplied they use two still photographs with a
little synthetic movement. To use real footage, put two clips in this folder:

- `tutor.mp4` — an adult who looks like a tutor, speaking to camera (a webcam-style, head-and-shoulders shot).
- `student.mp4` — a younger person at a desk who looks like a student: listening, nodding, writing, glancing at the screen.

(`.mp4`, `.mov`, `.webm` or `.m4v`.) Then run `node scripts/demo/render.mjs hero` and commit the new files in `public/demo/` (not the clips).

## What makes a good clip

- **Length:** at least 14 seconds of usable footage after the start point (the loop needs 13 s and crossfades its own end into its start).
- **Camera:** locked off (no zooms or pans), person fills the middle of the frame, eyes roughly a third of the way down. Landscape is
  fine; the tile crops to a tall portrait slice, so keep the person near the centre or note where they are (see settings).
- **Resolution:** 1080p or better. 4K is fine.
- **Motion:** natural and small (nodding, a pen moving, a glance). Avoid cuts, text overlays, logos and watermarks.
- **Audio:** ignored (the rendered video is silent).

## Licence (important)

Use footage you are allowed to use commercially without attribution, and record each clip in `credits.json`. Free libraries such as
Pexels, Pixabay, Mixkit and Coverr publish licences that allow this, but check the clip's own page: some restrict implying that the
people endorse a product, and clips of identifiable people are best kept softly blurred, as they are here. Do not commit the clips.

## Optional `settings.json` (next to the clips)

```json
{ "tutor": { "start": 2.5, "position": "60% 30%" }, "student": { "start": 0, "position": "50% 35%" }, "blur": 3 }
```

`start` is where in the clip to begin, in seconds. `position` is where the person sits in the frame, as a CSS `object-position`
(`50% 30%` = centred horizontally, a little above the middle). `blur` is the blur in pixels (default 3; the photographs use 5).

Preview before the full render (about 15 seconds): `node scripts/demo/render.mjs hero --preview`, then look in `/tmp/demo-preview-hero-call`.
