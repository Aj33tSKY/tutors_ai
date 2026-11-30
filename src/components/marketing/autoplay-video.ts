/**
 * Keeps a muted, looping, decorative video playing while `wanted()` is true, and recovers it when the browser lets it go.
 * Browsers pause or freeze background video (a hidden tab, power saving, a discarded decoder). So this: replays when the
 * browser pauses it, plays again the moment the tab is visible, and, twice a second while the tab is visible, checks the
 * picture is really advancing and restarts it if not. It does not pause a video just because the tab is hidden: the browser
 * already does that, and resumes it faster than a script can.
 * Call sync() whenever `wanted()` may have changed; call dispose() on unmount.
 */
export function driveVideo(video: HTMLVideoElement, wanted: () => boolean) {
  let last = -1;
  let stuck = 0;
  const play = () => {
    if (!wanted()) return;
    video.muted = true; // autoplay is only allowed for muted video; React does not always set the attribute
    void video.play().catch(() => undefined);
  };
  const reload = () => {
    const at = video.currentTime;
    video.addEventListener("loadedmetadata", () => { try { video.currentTime = at; } catch { /* not seekable yet */ } play(); }, { once: true });
    video.load();
  };
  const sync = () => { if (wanted()) play(); else video.pause(); };
  const onPause = () => { if (wanted() && !video.ended) window.setTimeout(play, 50); };   // paused by the browser, not by us
  const onVisible = () => { if (!document.hidden) sync(); };
  const timer = window.setInterval(() => {
    if (document.hidden || !wanted() || video.paused) { stuck = 0; last = video.currentTime; return; }
    if (Math.abs(video.currentTime - last) < 0.01) { if (++stuck >= 4) { stuck = 0; reload(); } } else stuck = 0;
    last = video.currentTime;
  }, 500);
  video.addEventListener("pause", onPause);
  video.addEventListener("canplay", sync);
  document.addEventListener("visibilitychange", onVisible);
  sync();
  return { sync, dispose: () => { window.clearInterval(timer); video.removeEventListener("pause", onPause); video.removeEventListener("canplay", sync); document.removeEventListener("visibilitychange", onVisible); } };
}
