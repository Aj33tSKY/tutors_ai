import { test } from "node:test";
import assert from "node:assert/strict";
import { createPoller } from "../../src/lib/polling.js";

/** A controllable clock and page, so the schedule can be checked without waiting. */
function harness(results: Array<boolean | "throw">, extra: { immediate?: boolean } = {}) {
  const timers: Array<{ id: number; ms: number; run: () => void }> = [];
  let next = 1; let visible = true; const delays: number[] = []; let polls = 0;
  const poller = createPoller({
    initialMs: 2000, maxMs: 10000, factor: 2, immediate: extra.immediate,
    visible: () => visible,
    setTimer: (run, ms) => { const id = next++; timers.push({ id, ms, run }); delays.push(ms); return id; },
    clearTimer: (id) => { const at = timers.findIndex((t) => t.id === id); if (at >= 0) timers.splice(at, 1); },
    poll: async () => { const result = results[polls++] ?? false; if (result === "throw") throw new Error("offline"); return result; },
  });
  const fire = async () => { const timer = timers.shift(); assert.ok(timer, "a timer was expected"); timer.run(); await new Promise((resolve) => setImmediate(resolve)); };
  return { poller, timers, delays, fire, polls: () => polls, setVisible: (value: boolean) => { visible = value; } };
}

test("delay grows while nothing changes and is capped", async () => {
  const h = harness([false, false, false, false]);
  h.poller.start();
  for (let i = 0; i < 4; i++) await h.fire();
  assert.deepEqual(h.delays, [2000, 4000, 8000, 10000, 10000]);
});

test("a change resets the delay to the short one", async () => {
  const h = harness([false, false, true, false]);
  h.poller.start();
  for (let i = 0; i < 4; i++) await h.fire();
  assert.deepEqual(h.delays, [2000, 4000, 8000, 2000, 4000]);
});

test("a failed poll counts as nothing changed and polling continues", async () => {
  const h = harness(["throw", false]);
  h.poller.start();
  await h.fire(); await h.fire();
  assert.equal(h.polls(), 2);
  assert.deepEqual(h.delays, [2000, 4000, 8000]);
});

test("nothing is polled or scheduled while the page is hidden, and becoming visible polls at once", async () => {
  const h = harness([false, false]);
  h.poller.start();
  h.setVisible(false);
  await h.fire();               // the pending timer fires while hidden: no poll, no new timer
  assert.equal(h.polls(), 0);
  assert.equal(h.timers.length, 0);
  h.setVisible(true);
  h.poller.wake();
  assert.equal(h.timers[0]?.ms, 0);
  await h.fire();
  assert.equal(h.polls(), 1);
  assert.equal(h.timers[0]?.ms, 4000, "restarts from the short delay, then grows");
});

test("reset after an action polls again from the short delay", async () => {
  const h = harness([false, false, false]);
  h.poller.start();
  await h.fire(); await h.fire();     // delay is now 8000
  h.poller.reset();
  assert.equal(h.timers.length, 1);
  assert.equal(h.timers[0].ms, 2000);
});

test("immediate polls without waiting, and stop cancels everything", async () => {
  const h = harness([false], { immediate: true });
  h.poller.start();
  assert.equal(h.timers[0].ms, 0);
  h.poller.stop();
  assert.equal(h.timers.length, 0);
  h.poller.wake(); h.poller.reset();
  assert.equal(h.timers.length, 0, "a stopped poller stays stopped");
});

test("a poll in flight is never overlapped by wake or reset", async () => {
  let release!: () => void; let polls = 0; const timers: Array<() => void> = [];
  const poller = createPoller({
    initialMs: 1000, maxMs: 5000, visible: () => true,
    setTimer: (run) => { timers.push(run); return timers.length; }, clearTimer: () => undefined,
    poll: () => { polls++; return new Promise<void>((resolve) => { release = resolve; }); },
  });
  poller.start();
  timers.shift()!();                  // first poll starts and hangs
  poller.wake(); poller.reset();
  assert.equal(timers.length, 0, "no second poll is scheduled while one is running");
  release(); await new Promise((resolve) => setImmediate(resolve));
  assert.equal(polls, 1);
  assert.equal(timers.length, 1, "the next poll is scheduled once it finishes");
});
