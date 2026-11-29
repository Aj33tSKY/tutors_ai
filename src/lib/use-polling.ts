"use client";

import { useCallback, useEffect, useRef } from "react";
import { createPoller, type Poller } from "./polling";

/** Polls while `enabled` and the page is visible, backing off while nothing changes. See `createPoller`. */
export function usePolling(poll: () => Promise<boolean | void> | boolean | void, options: { enabled?: boolean; initialMs: number; maxMs: number; factor?: number; immediate?: boolean }) {
  const latest = useRef(poll);
  useEffect(() => { latest.current = poll; });
  const poller = useRef<Poller | undefined>(undefined);
  const { enabled = true, initialMs, maxMs, factor, immediate } = options;
  useEffect(() => {
    if (!enabled) return;
    const instance = createPoller({
      poll: () => latest.current(), initialMs, maxMs, factor, immediate,
      visible: () => document.visibilityState === "visible",
      setTimer: (run, ms) => window.setTimeout(run, ms), clearTimer: (handle) => window.clearTimeout(handle as number),
    });
    poller.current = instance;
    const onVisibility = () => { if (document.visibilityState === "visible") instance.wake(); };
    document.addEventListener("visibilitychange", onVisibility);
    instance.start();
    return () => { document.removeEventListener("visibilitychange", onVisibility); instance.stop(); poller.current = undefined; };
  }, [enabled, initialMs, maxMs, factor, immediate]);
  return { reset: useCallback(() => poller.current?.reset(), []) };
}
