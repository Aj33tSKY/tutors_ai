"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";

/**
 * The hero's picture: a pre-rendered video call between a tutor and a student, blurred out, with simple bar waveforms, live
 * transcription and the insights the lesson produces (scripts/demo/hero-call.html, rendered by scripts/demo/render.mjs). It plays
 * only while it is on screen, never for visitors who prefer reduced motion unless they press play, and always has a pause button.
 * The still poster is what loads first, so the page looks complete before any video data arrives.
 */
export function HeroVideo() {
  const video = useRef<HTMLVideoElement>(null);
  const [inView, setInView] = useState(true);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [optedIn, setOptedIn] = useState(false);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(motion.matches);
    update();
    motion.addEventListener("change", update);
    return () => motion.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    const node = video.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.2 });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const playing = inView && !paused && (!reduced || optedIn);
  useEffect(() => {
    const node = video.current;
    if (!node) return;
    node.muted = true; // autoplay is only allowed for muted video; React does not always set the attribute
    const run = () => { if (playing && !document.hidden) void node.play().catch(() => undefined); else node.pause(); };
    run();
    document.addEventListener("visibilitychange", run);
    return () => document.removeEventListener("visibilitychange", run);
  }, [playing]);

  return (
    <>
      <video ref={video} className="landing-hero__video" muted loop playsInline preload="metadata" poster="/demo/hero-call-poster.jpg" aria-hidden="true" tabIndex={-1}>
        <source src="/demo/hero-call.webm" type="video/webm" />
        <source src="/demo/hero-call.mp4" type="video/mp4" />
      </video>
      <button type="button" className="landing-hero__video-control" aria-label={playing ? "Pause the video" : "Play the video"}
        onClick={() => { if (reduced && !optedIn) { setOptedIn(true); setPaused(false); } else setPaused(playing); }}>
        {playing ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
      </button>
    </>
  );
}
