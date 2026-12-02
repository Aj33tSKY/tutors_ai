"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Button } from "@/components/ui/button";
import type { AvatarFrame } from "../../../packages/contracts/src/tutors";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** The square the tutor works in, the circle inside it that becomes the photo, and the size of the file that is kept. */
const VIEW = 320, MARGIN = 28, CIRCLE = VIEW - MARGIN * 2, OUTPUT = 512, MAX_ZOOM = 4, ORIGINAL_LONG_SIDE = 2400;

type Frame = { zoom: number; x: number; y: number };

/**
 * Frames a profile photo before it is accepted: drag to move, slide (or use + and −) to zoom. What sits inside the circle becomes the picture shown
 * everywhere (a 512 px square, displayed round). The full photo is also handed back (re-encoded, at most 2400 px, with its orientation applied and
 * no metadata) so the framing can be adjusted later; when an existing full photo is being reframed, `original` is null because it is already saved.
 */
export type CropResult = { cropped: Blob; original: Blob | null; frame: AvatarFrame };
export function AvatarCropper({ file, initialFrame, alreadySaved = false, onCancel, onAccept }: { file: File | null; initialFrame?: AvatarFrame | null; alreadySaved?: boolean; onCancel: () => void; onAccept: (result: CropResult) => Promise<void> | void }) {
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [frame, setFrame] = useState<Frame>({ zoom: 1, x: 0, y: 0 });
  const drag = useRef<{ pointer: number; startX: number; startY: number; from: Frame } | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  // The editor mounts this with a new `key` per chosen file, so every photo starts from a clean state.
  useEffect(() => {
    if (!file) return;
    let alive = true;
    const load = file.size > 25 * 1024 * 1024 ? Promise.reject(new Error("large")) : createImageBitmap(file, { imageOrientation: "from-image" });
    load.then((image) => {
      if (!alive) return image.close();
      setBitmap(image);
      const fit = CIRCLE / Math.min(image.width, image.height), zoom = initialFrame?.zoom ?? 1, scale = fit * zoom, middle = MARGIN + CIRCLE / 2;
      const x = initialFrame ? middle - initialFrame.cx * image.width * scale : MARGIN + (CIRCLE - image.width * scale) / 2;
      const y = initialFrame ? middle - initialFrame.cy * image.height * scale : MARGIN + (CIRCLE - image.height * scale) / 2;
      // Same rule as clamp(): the circle's square always stays inside the picture.
      setFrame({ zoom, x: Math.min(MARGIN, Math.max(MARGIN + CIRCLE - image.width * scale, x)), y: Math.min(MARGIN, Math.max(MARGIN + CIRCLE - image.height * scale, y)) });
    }).catch((cause: Error) => { if (alive) setError(cause.message === "large" ? "That file is too large. Choose a photo under 25 MB." : "We couldn’t read that image. Use a JPEG, PNG or WebP photo."); });
    return () => { alive = false; };
  // `initialFrame` only matters for the photo being opened; the editor remounts this per photo (new `key`).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file]);

  const base = bitmap ? CIRCLE / Math.min(bitmap.width, bitmap.height) : 1;
  const scaleOf = (zoom: number) => base * zoom;
  // The preview is the picture itself drawn at the current frame, so what is shown is exactly what is kept.
  useEffect(() => {
    const surface = canvas.current;
    const context = surface?.getContext("2d");
    if (!surface || !context || !bitmap) return;
    const ratio = window.devicePixelRatio || 1, scale = base * frame.zoom;
    surface.width = VIEW * ratio; surface.height = VIEW * ratio;
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, frame.x * ratio, frame.y * ratio, bitmap.width * scale * ratio, bitmap.height * scale * ratio);
  }, [bitmap, frame, base]);
  /** Keeps the circle's square fully inside the picture, so there is never an empty edge in the result. */
  const clamp = (next: Frame): Frame => {
    if (!bitmap) return next;
    const scale = scaleOf(next.zoom);
    const minX = MARGIN + CIRCLE - bitmap.width * scale, minY = MARGIN + CIRCLE - bitmap.height * scale;
    return { zoom: next.zoom, x: Math.min(MARGIN, Math.max(minX, next.x)), y: Math.min(MARGIN, Math.max(minY, next.y)) };
  };
  const zoomTo = (zoom: number) => setFrame((current) => {
    const next = Math.min(MAX_ZOOM, Math.max(1, zoom));
    // Zoom about the middle of the circle, so what the tutor is looking at stays put.
    const centre = MARGIN + CIRCLE / 2, oldScale = scaleOf(current.zoom), newScale = scaleOf(next);
    return clamp({ zoom: next, x: centre - ((centre - current.x) / oldScale) * newScale, y: centre - ((centre - current.y) / oldScale) * newScale });
  });
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointer: event.pointerId, startX: event.clientX, startY: event.clientY, from: frame };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const start = drag.current;
    if (!start || start.pointer !== event.pointerId) return;
    setFrame(clamp({ zoom: start.from.zoom, x: start.from.x + event.clientX - start.startX, y: start.from.y + event.clientY - start.startY }));
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 30 : 10;
    const moves: Record<string, [number, number]> = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    if (moves[event.key]) { event.preventDefault(); setFrame((current) => clamp({ ...current, x: current.x + moves[event.key][0], y: current.y + moves[event.key][1] })); }
    else if (event.key === "+" || event.key === "=") { event.preventDefault(); zoomTo(frame.zoom + .2); }
    else if (event.key === "-") { event.preventDefault(); zoomTo(frame.zoom - .2); }
  };

  async function accept() {
    if (!bitmap) return;
    setSaving(true); setError("");
    try {
      const scale = scaleOf(frame.zoom);
      const canvas = document.createElement("canvas"); canvas.width = canvas.height = OUTPUT;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("no canvas");
      context.imageSmoothingQuality = "high";
      context.drawImage(bitmap, (MARGIN - frame.x) / scale, (MARGIN - frame.y) / scale, CIRCLE / scale, CIRCLE / scale, 0, 0, OUTPUT, OUTPUT);
      const toBlob = (type: string, quality: number) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
      // WebP where the browser can write it (smallest), JPEG otherwise.
      const blob = (await toBlob("image/webp", .9).then((result) => result?.type === "image/webp" ? result : null)) ?? (await toBlob("image/jpeg", .9));
      if (!blob) throw new Error("no image");
      const middle = MARGIN + CIRCLE / 2;
      const result: CropResult = { cropped: blob, original: null, frame: { zoom: frame.zoom, cx: (middle - frame.x) / scale / bitmap.width, cy: (middle - frame.y) / scale / bitmap.height } };
      result.frame.cx = Math.min(1, Math.max(0, result.frame.cx)); result.frame.cy = Math.min(1, Math.max(0, result.frame.cy));
      if (!alreadySaved) {
        // The full photo: upright, no metadata, at most 2400 px on its longest side.
        const shrink = Math.min(1, ORIGINAL_LONG_SIDE / Math.max(bitmap.width, bitmap.height));
        const full = document.createElement("canvas"); full.width = Math.round(bitmap.width * shrink); full.height = Math.round(bitmap.height * shrink);
        full.getContext("2d")?.drawImage(bitmap, 0, 0, full.width, full.height);
        const asBlob = (type: string) => new Promise<Blob | null>((resolve) => full.toBlob(resolve, type, .9));
        result.original = (await asBlob("image/webp").then((out) => out?.type === "image/webp" ? out : null)) ?? (await asBlob("image/jpeg"));
        if (!result.original) throw new Error("no image");
      }
      await onAccept(result);
    } catch (cause) {
      setError(cause instanceof Error && cause.message && !["no canvas", "no image"].includes(cause.message) ? cause.message : "We couldn’t save that photo. Please try again.");
      setSaving(false);
    }
  }

  return (
    <Dialog open={Boolean(file)} onOpenChange={(open) => { if (!open && !saving) onCancel(); }}>
      <DialogContent className="max-w-md p-6">
        <DialogHeader>
          <DialogTitle>Frame your photo</DialogTitle>
          <DialogDescription>Drag to move it and use the slider to zoom. Everything inside the circle is kept.</DialogDescription>
        </DialogHeader>
        {error && !bitmap ? <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p> : (
          <div className="space-y-4">
            <div
              role="application" aria-label="Photo framing. Arrow keys move the photo, plus and minus zoom."
              tabIndex={0} onKeyDown={onKeyDown} onPointerDown={onPointerDown} onPointerMove={onPointerMove}
              onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
              className="relative mx-auto cursor-grab touch-none select-none overflow-hidden rounded-2xl bg-muted outline-none active:cursor-grabbing focus-visible:ring-[3px] focus-visible:ring-ring/50"
              style={{ width: VIEW, height: VIEW }}
            >
              <canvas ref={canvas} aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ width: VIEW, height: VIEW }} />
              {/* Everything outside the circle is dimmed; the white ring is the edge of the photo. */}
              <div aria-hidden="true" className="pointer-events-none absolute rounded-full ring-2 ring-white" style={{ left: MARGIN, top: MARGIN, width: CIRCLE, height: CIRCLE, boxShadow: "0 0 0 999px rgba(15, 10, 30, .58)" }} />
              {!bitmap && <p className="absolute inset-0 grid place-items-center text-sm text-muted-foreground">Loading photo…</p>}
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs text-muted-foreground" aria-hidden="true">Zoom</span>
              <input type="range" min={1} max={MAX_ZOOM} step={0.01} value={frame.zoom} disabled={!bitmap} aria-label="Zoom" onChange={(event) => zoomTo(Number(event.target.value))} className="h-2 flex-1 accent-[var(--brand)]" />
              <Button type="button" variant="ghost" size="sm" disabled={!bitmap} onClick={() => { if (bitmap) setFrame({ zoom: 1, x: MARGIN + (CIRCLE - bitmap.width * base) / 2, y: MARGIN + (CIRCLE - bitmap.height * base) / 2 }); }}>Reset</Button>
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          </div>
        )}
        <DialogFooter className="gap-2 sm:gap-2">
          <Button type="button" variant="ghost" onClick={onCancel} disabled={saving}>Cancel</Button>
          <Button type="button" onClick={accept} disabled={!bitmap || saving}>{saving ? "Saving…" : "Use this photo"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
