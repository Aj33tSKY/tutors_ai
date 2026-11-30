# Hero footage

The hero is a blurred video call, three duos in a row (physics, maths, chemistry). Each duo is a tutor clip and a student clip; the canvas
swipes with motion blur from one duo to the next, and the 36 s loop closes on the first duo.

`settings.json` lists the duos:

```json
{ "blur": 8, "duos": [ { "lesson": "physics", "speech": 3,
  "tutor":   { "file": "physics-tutor.mp4",   "start": 0, "position": "44% 30%" },
  "student": { "file": "physics-student.mp4", "start": 0, "position": "50% 30%", "delogo": "x:y:w:h" } } ] }
```

- `lesson` picks the captions and insights (`lessons.json`); `speech` is which recorded exchange (0 to 31) drives the waveform bars.
- `file` sits in this folder. `start` is where in the clip to begin (seconds). `position` is where the person sits in the frame (CSS `object-position`).
- `delogo` paints out a logo or watermark rectangle (source pixels) before the frame is blurred.
- Each clip supplies 14 s. A shorter clip plays at normal speed and dissolves back into its own start.
- `blur` is the blur in pixels (8 hides identity but keeps movement readable).

What makes a good clip: a locked-off camera, one person near the middle, 1080p or better, no cuts or overlays; a tutor who talks and gestures,
a student who listens, nods, writes or glances. Check each clip's licence on its own page and record it in `credits.json`.
The clips are git-ignored (large), so keep the originals; re-render with `node scripts/demo/render.mjs hero` (add `--preview` for a few
frames in /tmp first; `--moments=3.7,11.5` picks the times).
