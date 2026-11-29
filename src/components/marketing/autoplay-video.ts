/**
 * Keeps a muted, looping, decorative video playing while `wanted()` is true, and recovers it when the browser lets it go.
 * Browsers pause or freeze background video (a hidden tab, power saving, a discarded decoder), and a bare play() call on return
 * can leave it stuck on one frame. So this: replays when the browser pauses it, reloads it (keeping its place) when the tab comes
 * back without enough data, and, once a second, checks the picture is really advancing and restarts it if not.
 * Call sync() whenever `wanted()` may have changed; call dispose() on unmount.
 */
export function driveVideo(video: HTMLVideoElement, wanted: () => boolean) {
  let last = -1;
  let stuck = 0;
  const active = () => wanted() && !document.hidden;
  const play = () => {
    if (!active()) return;
    video.muted = true; // autoplay is only allowed for muted video; React does not always set the attribute
    void video.play().catch(() => undefined);
  };
  const reload = () => {
    const at = video.currentTime;
    video.addEventListener("loadedmetadata", () => { try { video.currentTime = at; } catch { /* not seekable yet */ } play(); }, { once: true });
    video.load();
  };
  const sync = () => { if (active()) play(); else video.pause(); };
  const onPause = () => { if (active() && !video.ended) window.setTimeout(play, 50); };   // paused by the browser, not by us
  const onVisible = () => { if (!document.hidden && wanted() && video.readyState < 3) reload(); else sync(); };
  const timer = window.setInterval(() => {
    if (!active() || video.paused) { stuck = 0; last = video.currentTime; return; }
    if (Math.abs(video.currentTime - last) < 0.01) { if (++stuck >= 3) { stuck = 0; reload(); } } else stuck = 0;
    last = video.currentTime;
  }, 1000);
  video.addEventListener("pause", onPause);
  video.addEventListener("canplay", sync);
  document.addEventListener("visibilitychange", onVisible);
  sync();
  return { sync, dispose: () => { window.clearInterval(timer); video.removeEventListener("pause", onPause); video.removeEventListener("canplay", sync); document.removeEventListener("visibilitychange", onVisible); } };
}
