"use client";

import { useEffect, useRef } from "react";
import { frameSeconds } from "./data/lesson-speech.json";
import { SPEECH_SPEED } from "./lesson-timing";

type Speaker = "tutor" | "student";
/**
 * Painting quality tiers. A phone starts on the light tier and any device steps down one tier if painting proves slow, so a
 * decorative element never starves the page. The look is the same at every tier (a translucent ribbon of fine contours); only the
 * number of contours, points per contour, resolution and frame rate change.
 */
const TIERS = [
  { strands: 24, points: 110, fps: 60, dpr: 2, boost: 1 },
  { strands: 16, points: 72, fps: 30, dpr: 1.5, boost: 1.18 },
  { strands: 10, points: 48, fps: 24, dpr: 1, boost: 1.4 },
] as const;
/** Painting slower than this (ms of main-thread time) for this many frames in a row drops one tier. */
const SLOW_PAINT_MS = 7;
const SLOW_FRAMES = 24;

export type SpeechProfile = {
  text: string;
  duration: number;
  words: number[][];
  frames: number[][];
};

function sampleSpeech(profile: SpeechProfile, time: number) {
  if (time < 0 || time >= profile.duration) return { level: 0, pitch: 0 };
  const position = time / frameSeconds;
  const index = Math.floor(position);
  const a = profile.frames[index] ?? [0, 0];
  const b = profile.frames[index + 1] ?? a;
  const blend = position - index;
  return { level: a[0] + (b[0] - a[0]) * blend, pitch: a[1] || b[1] };
}

// Speech measurements drive broad motion rather than the geometry at each point.
// A Gaussian window removes analysis-frame edges and bridges short consonant gaps.
function smoothProfile(profile: SpeechProfile): SpeechProfile {
  const radius = Math.ceil(0.2 / frameSeconds);
  const frames = profile.frames.map((_, index) => {
    let energy = 0;
    let weight = 0;
    let pitch = 0;
    let pitchWeight = 0;
    for (let offset = -radius; offset <= radius; offset++) {
      const frame = profile.frames[index + offset];
      const w = Math.exp(-0.5 * (offset / (radius / 2)) ** 2);
      weight += w;
      if (!frame) continue;
      energy += frame[0] * w;
      if (frame[1] > 0) {
        const voicedWeight = w * frame[0];
        pitch += frame[1] * voicedWeight;
        pitchWeight += voicedWeight;
      }
    }
    return [energy / weight, pitchWeight ? pitch / pitchWeight : 0];
  });
  const peak = Math.max(0.01, ...frames.map(([level]) => level));
  return { ...profile, frames: frames.map(([level, pitch]) => [level / peak, pitch]) };
}

export function AudioWaveform({ speaker, startedAt, profile, turnStart, pausedAt = null }: {
  speaker: Speaker;
  startedAt: number;
  profile: SpeechProfile;
  turnStart: number;
  pausedAt?: number | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const lowPower = window.matchMedia("(pointer: coarse), (max-width: 700px)");
    const voice = canvas.closest<HTMLElement>(".conversation-voice");
    let frame = 0;
    let visible = true;
    let lastFrame = 0;
    let width = 1;
    let height = 1;
    let color = "190, 239, 126";
    const smoothedProfile = smoothProfile(profile);
    let visualLevel = 0;
    let visualPitch = 160;
    let lastPaint = 0;
    let tier = lowPower.matches ? 1 : 0;
    let slowFrames = 0;
    let lastSpeaking: boolean | null = null;
    let lastEnergy = -1;
    // Everything that does not change from frame to frame is built once per resize: the fade at both ends, the soft body under the
    // contours, and each point's horizontal position and envelope.
    let fade: CanvasGradient | null = null;
    let body: CanvasGradient | null = null;
    let envelope = new Float32Array(0);
    let ys = new Float32Array(0);
    let top = new Float32Array(0);
    let bottom = new Float32Array(0);
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const settings = TIERS[tier];
      const ratio = Math.min(window.devicePixelRatio || 1, settings.dpr);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      color = getComputedStyle(canvas).color.match(/[\d.]+/g)?.slice(0, 3).join(", ") ?? "190, 239, 126";
      fade = context.createLinearGradient(0, 0, width, 0);
      fade.addColorStop(0, "rgba(0,0,0,0)");
      fade.addColorStop(0.18, "rgba(0,0,0,1)");
      fade.addColorStop(0.8, "rgba(0,0,0,1)");
      fade.addColorStop(1, "rgba(0,0,0,0)");
      body = context.createLinearGradient(0, height * 0.2, 0, height * 0.8);
      body.addColorStop(0, `rgba(${color},0.04)`);
      body.addColorStop(0.5, `rgba(${color},0.07)`);
      body.addColorStop(1, `rgba(${color},0.02)`);
      const n = settings.points + 1;
      envelope = new Float32Array(n);
      for (let i = 0; i < n; i++) envelope[i] = Math.pow(Math.sin(Math.PI * (i / settings.points)), 1.4);
      ys = new Float32Array(n);
      top = new Float32Array(n);
      bottom = new Float32Array(n);
    };
    const paint = (now: number) => {
      const started = performance.now();
      const settings = TIERS[tier];
      const time = motion.matches ? profile.duration * 0.45 : (Math.max(0, (pausedAt ?? now) - startedAt) / 1000 - turnStart) * SPEECH_SPEED;
      const signal = sampleSpeech(smoothedProfile, time);
      const delta = lastPaint ? Math.min(0.1, Math.max(0, (now - lastPaint) / 1000)) : 1 / 30;
      lastPaint = now;
      const response = signal.level > visualLevel ? 0.12 : 0.26;
      visualLevel += (signal.level - visualLevel) * (1 - Math.exp(-delta / response));
      if (signal.pitch > 0) visualPitch += (signal.pitch - visualPitch) * (1 - Math.exp(-delta / 0.35));
      const level = motion.matches ? 0.8 : Math.pow(Math.max(0, visualLevel), 0.65);
      // Mirror the student's visual flow; speech measurements keep forward time.
      const flow = (pausedAt ?? now) / 1000 * (speaker === "student" ? -1 : 1);
      // Writing to the page every frame forces style recalculation, so only write when a value actually changed.
      const speaking = time >= 0 && time < profile.duration;
      if (speaking !== lastSpeaking) { voice?.setAttribute("data-speaking", String(speaking)); lastSpeaking = speaking; }
      const energy = Math.round(level * 40) / 40;
      if (energy !== lastEnergy) { voice?.style.setProperty("--speech-energy", energy.toFixed(3)); lastEnergy = energy; }
      context.clearRect(0, 0, width, height);
      context.globalCompositeOperation = "source-over";
      context.lineJoin = "round";
      context.strokeStyle = `rgb(${color})`;
      const phase = speaker === "tutor" ? 0 : 1.8;
      const amplitude = height * (0.065 + level * 0.34);
      // Pitch subtly changes the whole ribbon; it never changes abruptly across x.
      const frequency = 5 + Math.max(-0.35, Math.min(0.35, (visualPitch - 160) / 300));
      const { strands, points } = settings;
      const stepX = width / points;
      for (let strand = 0; strand < strands; strand++) {
        const depth = strand / (strands - 1);
        const edge = strand === 0 || strand === strands - 1;
        const core = strand === Math.floor(strands / 2);
        const alpha = Math.min(1, ((core ? 0.34 : 0.13) + Math.pow(Math.abs(depth - 0.5) * 2, 3) * 0.62) * settings.boost);
        for (let point = 0; point <= points; point++) {
          const x = point / points;
          const syllable = 0.72 + 0.28 * Math.sin(flow * 2.6 + x * 8 + phase);
          const wave = Math.sin(x * Math.PI * frequency - flow * 2.3 + depth * 2.5 + phase) * 0.65 + Math.sin(x * Math.PI * 9 + flow * 1.4 + depth * 1.8) * 0.22;
          ys[point] = height / 2 + envelope[point] * (wave * amplitude * syllable + (depth - 0.5) * amplitude * 0.9);
        }
        if (strand === 0) top.set(ys); else if (edge) bottom.set(ys);
        // Smooth curve through the midpoints of the samples: a coarser sampling still reads as a fluid line.
        context.beginPath();
        context.moveTo(0, ys[0]);
        for (let point = 1; point < points; point++) context.quadraticCurveTo(point * stepX, ys[point], (point + 0.5) * stepX, (ys[point] + ys[point + 1]) / 2);
        context.lineTo(width, ys[points]);
        if (edge) {
          // A wide, faint stroke under the thin one gives the edge its glow; canvas shadowBlur does the same far more slowly.
          context.globalAlpha = alpha * (0.2 + level * 0.18);
          context.lineWidth = 4.5;
          context.stroke();
        }
        context.globalAlpha = alpha;
        context.lineWidth = edge ? 1.65 : core ? 1.1 : 0.7;
        context.stroke();
      }
      // A barely-there translucent body adds volume beneath the contours, from the two outer ones.
      context.globalCompositeOperation = "destination-over";
      context.globalAlpha = 0.5 + level * 0.5;
      context.fillStyle = body ?? "transparent";
      context.beginPath();
      context.moveTo(0, top[0]);
      for (let point = 1; point <= points; point++) context.lineTo(point * stepX, top[point]);
      for (let point = points; point >= 0; point--) context.lineTo(point * stepX, bottom[point]);
      context.closePath();
      context.fill();
      // One shared fade at both ends instead of a gradient per contour.
      context.globalCompositeOperation = "destination-in";
      context.globalAlpha = 1;
      context.fillStyle = fade ?? "transparent";
      context.fillRect(0, 0, width, height);
      context.globalCompositeOperation = "source-over";
      // If painting is slow on this device, step down a tier (lighter, never heavier).
      if (performance.now() - started > SLOW_PAINT_MS) slowFrames++; else slowFrames = Math.max(0, slowFrames - 1);
      if (slowFrames >= SLOW_FRAMES && tier < TIERS.length - 1) { tier++; slowFrames = 0; resize(); }
    };
    const tick = (now: number) => {
      if (!visible || document.hidden) return;
      // requestAnimationFrame timestamps wobble around the display interval; without a tolerance some frames are skipped and others
      // not, which reads as stutter. Paint when at least (almost) one target interval has passed.
      if (now - lastFrame >= 1000 / TIERS[tier].fps - 4) { paint(now); lastFrame = now; }
      if (!motion.matches && pausedAt === null) frame = requestAnimationFrame(tick);
    };
    const restart = () => { cancelAnimationFrame(frame); voice?.setAttribute("data-animating", String(visible && !document.hidden && pausedAt === null)); lastFrame = 0; if (visible && !document.hidden) { paint(performance.now()); if (!motion.matches && pausedAt === null) frame = requestAnimationFrame(tick); } };
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; restart(); });
    // Resize only when the size really changed (mobile browsers fire it as the address bar slides), never on every restart.
    let lastW = 0;
    let lastH = 0;
    const sizes = new ResizeObserver(() => { const r = canvas.getBoundingClientRect(); if (Math.abs(r.width - lastW) < 1 && Math.abs(r.height - lastH) < 1) return; lastW = r.width; lastH = r.height; resize(); restart(); });
    const themeObserver = new MutationObserver(() => { resize(); restart(); });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    observer.observe(canvas);
    sizes.observe(canvas);
    document.addEventListener("visibilitychange", restart);
    motion.addEventListener("change", restart);
    resize();
    restart();
    return () => { cancelAnimationFrame(frame); observer.disconnect(); sizes.disconnect(); themeObserver.disconnect(); document.removeEventListener("visibilitychange", restart); motion.removeEventListener("change", restart); };
  }, [speaker, startedAt, profile, turnStart, pausedAt]);

  return <canvas ref={canvasRef} className={`conversation-waveform conversation-waveform--${speaker}`} aria-hidden="true" />;
}
