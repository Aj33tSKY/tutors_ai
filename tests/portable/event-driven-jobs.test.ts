// Background work is started by the event that makes it possible, and timeouts are timers, so the schedule that wakes the whole
// system only has to be a slow safety net. These tests pin each trigger.
import assert from "node:assert/strict";
import test from "node:test";
import type { Pool } from "pg";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createApp } from "../../apps/api/src/app.js";
import { jobClients } from "../../apps/edge/src/jobs.js";
import { processProviderEvents, defaultRetrySeconds, RetryAfter, type EventEffects } from "../../packages/jobs/src/provider-events.js";
import { handleRecordingEvent, reconcileRecordings, ACTIVE_CHECK_SECONDS, RUNNING_CHECK_SECONDS, START_CHECK_SECONDS, STOP_CHECK_SECONDS, type EgressControl } from "../../packages/jobs/src/recording-control.js";
import { runJob, type JobClients, type JobMessage } from "../../packages/jobs/src/runner.js";

type Handler = (text: string, values?: unknown[]) => unknown[] | Promise<unknown[]>;
const fakePool = (handler: Handler) => ({ async query(text: string, values?: unknown[]) { return { rows: await handler(text, values) }; } }) as unknown as Pool;
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const quiet = () => { const e = console.error, i = console.info, w = console.warn; console.error = () => {}; console.info = () => {}; console.warn = () => {}; return () => { console.error = e; console.info = i; console.warn = w; }; };
function scheduled(overrides: Partial<JobClients> = {}) {
  const sent: Array<{ message: JobMessage; delay?: number }> = [];
  const clients: JobClients = { stripe: null, egress: null, store: { sign: async () => "https://r2.test/x", remove: async () => {} }, transcription: true, summaries: true,
    schedule: async (message, delay) => { sent.push({ message, delay }); }, ...overrides };
  return { sent, clients };
}
const dueRows: Handler = (text) => text.includes("transcription_candidates") ? [{ id: uuid(1) }] : text.includes("summary_candidates") ? [{ id: uuid(2) }] : [];

test("applying provider events starts due transcripts and summaries at once, but only when something was applied", async () => {
  const restore = quiet();
  const invoice = { id: uuid(50), attempts: 1, payload: { kind: "invoice_status", bookingId: uuid(100), invoiceId: "in_1", status: "paid" } };
  let claimed = false;
  const withEvent = fakePool((text) => text.includes("provider_event_claim") ? (claimed ? [] : (claimed = true, [invoice])) : text.includes("apply_invoice_status") ? [{ applied: true }] : dueRows(text));
  const { sent, clients } = scheduled();
  await runJob(withEvent, { kind: "events" }, clients);
  assert.deepEqual(sent.map((s) => s.message), [{ kind: "transcribe", recordingId: uuid(1) }, { kind: "summarize", bookingId: uuid(2) }]);
  assert.ok(sent.every((s) => s.delay === undefined), "started immediately, not delayed");
  const idle = scheduled();
  await runJob(fakePool((text) => text.includes("provider_event_claim") ? [] : dueRows(text)), { kind: "events" }, idle.clients);
  assert.deepEqual(idle.sent, [], "an events job that applied nothing does not scan for work");
  restore();
});

test("a finished transcript starts the summary without waiting for a sweep", async () => {
  const restore = quiet();
  const { sent, clients } = scheduled();
  // transcribeRecording needs a claim; a null claim ends the job quietly, which is enough to reach the follow-up.
  await runJob(fakePool((text) => text.includes("lesson_transcription_claim") ? [{ r: null }] : dueRows(text)), { kind: "transcribe", recordingId: uuid(1) }, clients).catch(() => undefined);
  restore();
  assert.ok(sent.some((s) => s.message.kind === "summarize"), "a summary was scheduled after the transcript job");
  assert.ok(!sent.some((s) => s.message.kind === "transcribe"), "a transcript job never queues transcripts, so it cannot loop");
});

test("a 'candidates' job (sent when a lesson is completed) schedules whatever is due", async () => {
  const restore = quiet();
  const { sent, clients } = scheduled();
  await runJob(fakePool(dueRows), { kind: "candidates" }, clients);
  restore();
  assert.equal(sent.length, 2);
});

test("with no queue the follow-ups are skipped and nothing throws (the sweep is the fallback)", async () => {
  const restore = quiet();
  await runJob(fakePool(dueRows), { kind: "candidates" }, scheduled({ schedule: null }).clients);
  restore();
});

test("a failed provider event schedules its own retry instead of waiting for the next sweep", async () => {
  const restore = quiet();
  const retries: number[] = [];
  const effects: EventEffects = { async setDefaultPaymentMethod() { throw new Error("stripe_down"); }, retryIn: async (seconds) => { retries.push(seconds); } };
  const rows = [
    { id: uuid(1), attempts: 3, payload: { kind: "setup_completed", customerId: "cus_1", setupIntentId: "seti_1" } },
    { id: uuid(2), attempts: 1, payload: { kind: "setup_completed", customerId: "cus_2", setupIntentId: "seti_2" } },
  ];
  await processProviderEvents(fakePool((text) => text.includes("provider_event_claim") ? rows : []), effects);
  assert.deepEqual(retries, [defaultRetrySeconds(3), defaultRetrySeconds(1)]);
  assert.deepEqual([defaultRetrySeconds(1), defaultRetrySeconds(3), defaultRetrySeconds(99)], [30, 90, 300]);
  const explicit: number[] = [];
  await processProviderEvents(fakePool((text) => text.includes("provider_event_claim") ? [rows[1]] : []),
    { async setDefaultPaymentMethod() { throw new RetryAfter(15, "audio_start_retry"); }, retryIn: async (seconds) => { explicit.push(seconds); } });
  assert.deepEqual(explicit, [15], "a handler's own delay is honoured");
  // A host that cannot schedule still works.
  await processProviderEvents(fakePool((text) => text.includes("provider_event_claim") ? [rows[1]] : []), { async setDefaultPaymentMethod() { throw new Error("x"); } });
  restore();
});

const media = (): EgressControl => ({ startAudio: async () => "EG_1", startScreen: async () => "EG_2", stop: async () => {}, stopStray: async () => {}, describe: async () => null });
function checksRecorder() { const calls: number[] = []; return { calls, checks: { reconcileIn: async (seconds: number) => { calls.push(seconds); } } }; }
const reservation = { r: { id: uuid(7), storagePath: "a.ogg", tutorId: "t", studentId: "s" } };

test("starting a recording sets a timer for the start check and another for the running check", async () => {
  const { calls, checks } = checksRecorder();
  const pool = fakePool((text) => text.includes("recording_reserve_audio") ? [reservation] : text.includes("recording_tracked_screens") ? [] : text.includes("recording_activate") ? [{ ok: true }] : []);
  await handleRecordingEvent(pool, media(), { kind: "tutor_joined", bookingId: uuid(1), identity: "t" }, 1, checks);
  assert.deepEqual(calls, [START_CHECK_SECONDS, ACTIVE_CHECK_SECONDS]);
});

test("a recording that fails to start gets only the start check (and its own retry)", async () => {
  const restore = quiet();
  const { calls, checks } = checksRecorder();
  const pool = fakePool((text) => text.includes("recording_reserve_audio") ? [reservation] : []);
  const failing: EgressControl = { ...media(), startAudio: async () => { throw new Error("refused"); } };
  await assert.rejects(handleRecordingEvent(pool, failing, { kind: "tutor_joined", bookingId: uuid(1), identity: "t" }, 1, checks), RetryAfter);
  restore();
  assert.deepEqual(calls, [START_CHECK_SECONDS]);
});

test("stopping a recording sets a short timer for its end to be reported; nothing to stop sets none", async () => {
  const stopping = checksRecorder();
  await handleRecordingEvent(fakePool((text) => text.includes("recording_begin_stop") ? [{ egress: "EG_1" }] : []), media(), { kind: "tutor_left", bookingId: uuid(1), identity: "t" }, 1, stopping.checks);
  assert.deepEqual(stopping.calls, [STOP_CHECK_SECONDS]);
  const nothing = checksRecorder();
  await handleRecordingEvent(fakePool(() => []), media(), { kind: "tutor_left", bookingId: uuid(1), identity: "t" }, 1, nothing.checks);
  assert.deepEqual(nothing.calls, []);
});

test("a scheduling failure never fails the recording work", async () => {
  const pool = fakePool((text) => text.includes("recording_reserve_audio") ? [reservation] : text.includes("recording_activate") ? [{ ok: true }] : []);
  await handleRecordingEvent(pool, media(), { kind: "tutor_joined", bookingId: uuid(1), identity: "t" }, 1, { reconcileIn: async () => { throw new Error("queue down"); } });
});

test("a reconcile job settles what is overdue, starts due work, and looks again only while recordings are still running", async () => {
  const restore = quiet();
  const overdue = (text: string) => text.includes("recording_stale_starting") ? [{ id: uuid(1), booking_id: uuid(2) }] : text.includes("recording_unsettled") ? [{ id: uuid(3), egress_id: "EG_9" }] : dueRows(text);
  // Everything settles: due work starts, no further timer.
  const done = scheduled({ egress: { ...media(), describe: async () => ({ finished: true, outcome: { ok: true, endedAt: new Date().toISOString() } as never }) } });
  await runJob(fakePool(overdue), { kind: "reconcile" }, done.clients);
  assert.ok(done.sent.some((s) => s.message.kind === "transcribe"));
  assert.ok(!done.sent.some((s) => s.message.kind === "reconcile"), "nothing left to watch");
  // A recording is genuinely still running: nothing to settle, check again later.
  const running = scheduled({ egress: { ...media(), describe: async () => ({ finished: false, outcome: null as never }) } });
  await runJob(fakePool((text) => text.includes("recording_unsettled") ? [{ id: uuid(3), egress_id: "EG_9" }] : []), { kind: "reconcile" }, running.clients);
  assert.deepEqual(running.sent, [{ message: { kind: "reconcile" }, delay: RUNNING_CHECK_SECONDS }]);
  // The media server does not answer: also look again later.
  const unreachable = scheduled({ egress: { ...media(), describe: async () => { throw new Error("down"); } } });
  await runJob(fakePool((text) => text.includes("recording_unsettled") ? [{ id: uuid(3), egress_id: "EG_9" }] : []), { kind: "reconcile" }, unreachable.clients);
  assert.deepEqual(unreachable.sent, [{ message: { kind: "reconcile" }, delay: RUNNING_CHECK_SECONDS }]);
  // No media server configured: nothing to do.
  assert.equal(await runJob(fakePool(() => []), { kind: "reconcile" }, scheduled({ egress: null }).clients), 0);
  restore();
  const direct = await reconcileRecordings(fakePool(() => []), media());
  assert.deepEqual(direct, { settled: 0, pending: 0 });
});

test("on Workers the queue binding becomes a scheduler that carries the delay", async () => {
  const sent: Array<{ body: JobMessage; options?: { delaySeconds?: number } }> = [];
  const env = { JOBS: { send: async (body: JobMessage, options?: { delaySeconds?: number }) => { sent.push({ body, options }); }, sendBatch: async () => {} } };
  const clients = jobClients(env);
  await clients.schedule!({ kind: "reconcile" }, 190);
  await clients.schedule!({ kind: "candidates" });
  assert.deepEqual(sent, [{ body: { kind: "reconcile" }, options: { delaySeconds: 190 } }, { body: { kind: "candidates" }, options: undefined }]);
  assert.equal(jobClients({}).schedule, null, "no queue binding, no scheduler");
});

test("completing a lesson tells the host to look for a summary; other changes do not, and a failure does not fail the request", async () => {
  const config = { webOrigin: "http://localhost:5173", supabaseUrl: "http://127.0.0.1:54321", supabaseAnonKey: "k", secureCookies: false, commit: "t" };
  const tutor = { id: uuid(1), profile: { role: "tutor" } } as never;
  const client = { rpc: async () => ({ data: { ok: true }, error: null }) } as unknown as SupabaseClient;
  let notified = 0;
  const build = (onLessonCompleted: () => Promise<void>) => createApp(config, { client: () => client, identify: async () => tutor, onLessonCompleted });
  const post = (app: ReturnType<typeof createApp>, kind: string) => app.request(`/v1/bookings/${uuid(5)}/${kind}`, { method: "POST", headers: { origin: config.webOrigin, "content-type": "application/json" }, body: "{}" });
  const app = build(async () => { notified++; });
  assert.equal((await post(app, "complete")).status, 200);
  assert.equal(notified, 1);
  assert.equal((await post(app, "reopen")).status, 200);
  assert.equal(notified, 1, "reopening is not a completion");
  const restore = quiet();
  assert.equal((await post(build(async () => { throw new Error("queue down"); }), "complete")).status, 200);
  restore();
});
