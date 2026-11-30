"use client";

import { useEffect, useRef, useState } from "react";
import { driveVideo } from "./autoplay-video";

/**
 * The hero's picture: a pre-rendered video call between a tutor and a student, blurred out, with simple bar waveforms, live
 * transcription and the insights the lesson produces (scripts/demo/hero-call.html, rendered by scripts/demo/render.mjs). It plays
 * only while it is on screen, and not at all for visitors who prefer reduced motion (they see the still poster).
 * The MP4 (H.264) is listed first on purpose: it is decoded by the graphics hardware on every device, whereas VP9 (WebM) decoding
 * was seen failing and falling back to slow software decoding, which showed as seconds of frozen picture. WebM is only a fallback.
 * The still poster is what loads first, so the page looks complete before any video data arrives. `autoPlay` is in the markup, so the
 * browser starts it as soon as it has data, without waiting for the page's scripts.
 */
export function HeroVideo() {
  const video = useRef<HTMLVideoElement>(null);
  const [inView, setInView] = useState(true);
  const [reduced, setReduced] = useState(false);
  const wanted = useRef(true);
  const driver = useRef<ReturnType<typeof driveVideo> | null>(null);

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
  useEffect(() => {
    const node = video.current;
    if (!node) return;
    driver.current = driveVideo(node, () => wanted.current);
    return () => { driver.current?.dispose(); driver.current = null; };
  }, []);
  useEffect(() => {
    wanted.current = inView && !reduced;
    driver.current?.sync();
  }, [inView, reduced]);

  return (
    <video ref={video} className="landing-hero__video" autoPlay muted loop playsInline preload="auto" poster="/demo/hero-call-poster.jpg" aria-hidden="true" tabIndex={-1}>
      <source src="/demo/hero-call.mp4" type="video/mp4" />
      <source src="/demo/hero-call.webm" type="video/webm" />
    </video>
  );
}
