// A polite poller. Every request to the API runs the Worker and counts against the request budget, so a poll must not run
// while nobody can see its result, and must slow down while nothing is changing.
//
//  - Nothing is scheduled while the page is hidden; becoming visible polls straight away and starts again from the short delay.
//  - A poll that returns `true` (something changed) resets the delay; any other result stretches it by `factor`, up to `maxMs`.
//  - Polls never overlap, and a failed poll counts as "nothing changed".
export type PollerOptions = {
  poll: () => Promise<boolean | void> | boolean | void;
  initialMs: number;
  maxMs: number;
  factor?: number;
  /** Poll once immediately on start instead of waiting `initialMs`. */
  immediate?: boolean;
  visible: () => boolean;
  setTimer: (run: () => void, ms: number) => unknown;
  clearTimer: (handle: unknown) => void;
};

export function createPoller(options: PollerOptions) {
  const factor = options.factor ?? 1.5;
  let delay = options.initialMs;
  let timer: unknown;
  let stopped = true;
  let inFlight = false;

  const clear = () => { if (timer !== undefined) { options.clearTimer(timer); timer = undefined; } };
  const schedule = (ms: number) => { if (stopped || timer !== undefined || !options.visible()) return; timer = options.setTimer(tick, ms); };
  async function tick() {
    timer = undefined;
    if (stopped || inFlight || !options.visible()) return;
    inFlight = true;
    let changed = false;
    try { changed = (await options.poll()) === true; } catch { /* the next poll retries */ }
    inFlight = false;
    if (stopped) return;
    delay = changed ? options.initialMs : Math.min(options.maxMs, Math.round(delay * factor));
    schedule(delay);
  }
  return {
    start() { stopped = false; delay = options.initialMs; schedule(options.immediate ? 0 : delay); },
    stop() { stopped = true; clear(); },
    /** Something happened that makes a change likely (for example a message was sent): poll soon, from the short delay. */
    reset() { delay = options.initialMs; if (!stopped && !inFlight) { clear(); schedule(delay); } },
    /** The page became visible again. */
    wake() { if (stopped) return; delay = options.initialMs; if (!inFlight) { clear(); schedule(0); } },
  };
}
export type Poller = ReturnType<typeof createPoller>;
