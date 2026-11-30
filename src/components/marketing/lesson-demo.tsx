"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { driveVideo } from "./autoplay-video";
import lessons from "./data/demo-lessons.json";

/**
 * The lesson demo under the hero: three short videos (one per tutor lesson) of a card that stays put while its content changes and the
 * chips around it swipe past with real motion blur. They are rendered from scripts/demo/scene.html by scripts/demo/render.mjs, so
 * they cost the page a hardware-decoded video instead of live drawing. Only the visible, selected video plays; nothing plays for
 * visitors who prefer reduced motion (they see the still poster).
 */
export function LessonDemo() {
  const [active, setActive] = useState(0);
  const [inView, setInView] = useState(false);
  const [reduced, setReduced] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const videos = useRef<Array<HTMLVideoElement | null>>([]);
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(motion.matches);
    update();
    motion.addEventListener("change", update);
    return () => motion.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const node = stage.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting && entry.intersectionRatio >= 0.35), { threshold: [0, 0.35, 0.6] });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const want = useRef({ active: 0, play: false });
  const drivers = useRef<Array<ReturnType<typeof driveVideo>>>([]);
  useEffect(() => {
    drivers.current = videos.current.flatMap((video, index) => (video ? [driveVideo(video, () => want.current.play && want.current.active === index)] : []));
    return () => { drivers.current.forEach((d) => d.dispose()); drivers.current = []; };
  }, []);
  useEffect(() => {
    want.current = { active, play: inView && !reduced };
    drivers.current.forEach((d) => d.sync());
  }, [active, inView, reduced]);

  const select = (index: number) => {
    setActive(index);
    const video = videos.current[index];
    if (video) video.currentTime = 0;
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    const next = event.key === "Home" ? 0 : event.key === "End" ? lessons.length - 1 : (active + step + lessons.length) % lessons.length;
    select(next);
    tabs.current[next]?.focus();
  };
  const lesson = lessons[active];

  return (
    <section className="landing-demo" id="lesson-demo" aria-labelledby="demo-title">
      <div className="landing-shell">
        <h2 id="demo-title">A lesson that keeps working after the call.</h2>
        <p className="landing-demo__sub">Watch a lesson turn into a review you can trust, and a memory you can revise from.</p>
        <div className="landing-demo__tabs" role="tablist" aria-label="Choose a lesson" onKeyDown={onKeyDown}>
          {lessons.map((item, index) => (
            <button key={item.id} ref={(node) => { tabs.current[index] = node; }} type="button" role="tab" id={`demo-tab-${item.id}`} aria-selected={index === active}
              aria-controls="demo-panel" tabIndex={index === active ? 0 : -1} className="landing-demo__tab" onClick={() => select(index)}>
              {item.tab}
            </button>
          ))}
        </div>
        <div className="landing-demo__frame">
        <div ref={stage} id="demo-panel" role="tabpanel" aria-labelledby={`demo-tab-${lesson.id}`} className="landing-demo__stage">
          {lessons.map((item, index) => (
            <video key={item.id} ref={(node) => { videos.current[index] = node; }} className="landing-demo__video" data-active={index === active} muted loop playsInline
              preload={index === active ? "auto" : "none"} poster={`/demo/${item.id}-poster.jpg`} aria-hidden="true" tabIndex={-1}>
              <source src={`/demo/${item.id}.mp4`} type="video/mp4" />
              <source src={`/demo/${item.id}.webm`} type="video/webm" />
            </video>
          ))}
        </div>
        </div>
      </div>
    </section>
  );
}
