"use client";

import { useEffect, useRef, useState } from "react";
import { driveVideo } from "./autoplay-video";

/**
 * The hero's picture: a pre-rendered video call between a tutor and a student, blurred out, with simple bar waveforms, live
 * transcription and the insights the lesson produces (scripts/demo/hero-call.html, rendered by scripts/demo/render.mjs). It plays
 * only while it is on screen, and not at all for visitors who prefer reduced motion (they see the still poster).
 *
 * There are two renders of the same call: landscape (like a call in a browser window) and a square portrait one for phones, where
 * landscape text would be too small. Only the one that fits the screen is given sources, so a phone never downloads the landscape
 * file. Until the page's script runs, both are just posters and CSS shows the right one.
 * The MP4 (H.264) is listed first on purpose: it is decoded by the graphics hardware on every device, whereas VP9 (WebM) decoding
 * was seen failing and falling back to slow software decoding, which showed as seconds of frozen picture. WebM is only a fallback.
 */
type Variant = "wide" | "portrait";
const FILES: Record<Variant, string> = { wide: "hero-call", portrait: "hero-portrait" };

function CallVideo({ variant, active }: { variant: Variant; active: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [inView, setInView] = useState(true);
  const [reduced, setReduced] = useState(false);
  const wanted = useRef(false);
  const driver = useRef<ReturnType<typeof driveVideo> | null>(null);
  const name = FILES[variant];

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
  useEffect(() => { if (active) video.current?.load(); }, [active]);   // sources just appeared (or changed): start fetching
  useEffect(() => {
    wanted.current = active && inView && !reduced;
    driver.current?.sync();
  }, [active, inView, reduced]);

  return (
    <video ref={video} className={`landing-hero__video landing-hero__video--${variant}`} muted loop playsInline preload="auto" poster={`/demo/${name}-poster.jpg`} aria-hidden="true" tabIndex={-1}>
      {active && <source src={`/demo/${name}.mp4`} type="video/mp4" />}
      {active && <source src={`/demo/${name}.webm`} type="video/webm" />}
    </video>
  );
}

export function HeroVideo() {
  const [variant, setVariant] = useState<Variant | null>(null);
  useEffect(() => {
    const phone = window.matchMedia("(max-width: 700px)");
    const update = () => setVariant(phone.matches ? "portrait" : "wide");
    update();
    phone.addEventListener("change", update);
    return () => phone.removeEventListener("change", update);
  }, []);
  return (
    <>
      <CallVideo variant="wide" active={variant === "wide"} />
      <CallVideo variant="portrait" active={variant === "portrait"} />
    </>
  );
}
