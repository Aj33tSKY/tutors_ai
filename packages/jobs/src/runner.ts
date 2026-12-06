// Host-agnostic background work. A host supplies a database pool, its clients and a way to enqueue; this module decides what
// to do. The Cloudflare Worker calls it from a Cron Trigger and a Queue consumer; the Node worker uses the same effects.
// Every step goes through the database's claim functions, so overlapping or repeated runs cannot double-apply anything.
import type { Pool } from "pg";
import type Stripe from "stripe";
import { z } from "zod";
import { processProviderEvents, type EventEffects } from "./provider-events.js";
import { handleRecordingEvent, reconcileRecordings, RUNNING_CHECK_SECONDS, type EgressControl } from "./recording-control.js";
import { pruneRecordings, transcribeRecording, type RecordingStore } from "./lesson-work.js";
import { summarizeLesson } from "./summarization.js";
import { ownerEmailFromEnv, sendEmail, sendOwnerEmail } from "../../data/src/email.js";
import { stripeBilling } from "../../data/src/stripe.js";
import { autoInvoice, reconcileInvoices, sendReminders } from "./payments.js";

export const jobMessage = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("events") }).strict(),
  z.object({ kind: z.literal("transcribe"), recordingId: z.uuid() }).strict(),
  z.object({ kind: z.literal("summarize"), bookingId: z.uuid() }).strict(),
  /** Look for recordings that never started or never reported their end (sent as a delayed timer when one starts or stops). */
  z.object({ kind: z.literal("reconcile") }).strict(),
  /** Find transcripts and summaries that are due now (sent when a recording finishes, a transcript is written or a lesson is completed). */
  z.object({ kind: z.literal("candidates") }).strict(),
]);
export type JobMessage = z.infer<typeof jobMessage>;

/** What a run may use. A missing client switches its work off instead of failing it. */
export type JobClients = {
  stripe: Stripe | null;
  egress: EgressControl | null;
  store: RecordingStore | null;
  /** Deepgram is configured. */
  transcription: boolean;
  /** An AI provider is configured; without one summaries are not queued, so they burn no attempts. */
  summaries: boolean;
  /**
   * Sends a job to the host's queue, optionally after a delay. This is what lets work start the moment it becomes possible and
   * lets timeouts be timers; without it (a host with no queue) the sweep is the only trigger.
   */
  schedule?: ((message: JobMessage, delaySeconds?: number) => Promise<void>) | null;
};

export function eventEffects(pool: Pool, clients: Pick<JobClients, "stripe" | "egress" | "schedule">): EventEffects {
  return {
    // Without LiveKit/R2 credentials recording events stay queued (and visible) instead of being dropped.
    recording: clients.egress ? (event, attempts) => handleRecordingEvent(pool, clients.egress!, event, attempts,
      clients.schedule ? { reconcileIn: (seconds) => clients.schedule!({ kind: "reconcile" }, seconds) } : undefined) : undefined,
    retryIn: clients.schedule ? (seconds) => clients.schedule!({ kind: "events" }, seconds) : undefined,
    // A dispute names only the charge: ask Stripe, on the tutor's own account, which invoice it was for.
    chargeInvoice: clients.stripe ? async (accountId, chargeId) => {
      const stripe = clients.stripe!;
      const charge = await stripe.charges.retrieve(chargeId, {}, { stripeAccount: accountId });
      const intent = typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id;
      // Current Stripe API versions no longer put the invoice on the charge: it is found through the invoice's payments.
      if (!intent) return null;
      const payments = await stripe.invoicePayments.list({ payment: { type: "payment_intent", payment_intent: intent }, limit: 1 }, { stripeAccount: accountId });
      const invoice = payments.data[0]?.invoice;
      return typeof invoice === "string" ? invoice : invoice?.id ?? null;
    } : undefined,
    notifyOwner: async (subject, text) => { const owner = ownerEmailFromEnv(); if (owner) await sendOwnerEmail(owner, subject, text); },
    async setDefaultPaymentMethod(customerId, setupIntentId) {
      if (!clients.stripe) throw new Error("stripe_unconfigured");
      const intent = await clients.stripe.setupIntents.retrieve(setupIntentId);
      const method = typeof intent.payment_method === "string" ? intent.payment_method : intent.payment_method?.id;
      // Making it the default lets charge_automatically invoices find it without a copy here that could go stale.
      if (method) await clients.stripe.customers.update(customerId, { invoice_settings: { default_payment_method: method } });
    },
  };
}

const log = (event: string, fields: Record<string, unknown> = {}) => console.info(JSON.stringify({ event, ...fields }));
async function step<T>(name: string, run: () => Promise<T>): Promise<T | null> {
  try { return await run(); }
  catch (error) {
    // Codes only: provider messages can carry personal data.
    console.error(JSON.stringify({ event: "job_step_failed", step: name, error: error instanceof Error ? error.name : "unknown" }));
    return null;
  }
}

/** Transcripts and summaries that are due now, as queue messages. A missing provider switches its kind off. */
async function dueWork(pool: Pool, clients: JobClients): Promise<JobMessage[]> {
  const messages: JobMessage[] = [];
  if (clients.transcription && clients.store) {
    const rows = await step("transcription_candidates", async () => (await pool.query<{ id: string }>("select id from private.lesson_transcription_candidates()")).rows);
    for (const row of rows ?? []) messages.push({ kind: "transcribe", recordingId: row.id });
  }
  if (clients.summaries) {
    const rows = await step("summary_candidates", async () => (await pool.query<{ id: string }>("select id from private.lesson_summary_candidates()")).rows);
    for (const row of rows ?? []) messages.push({ kind: "summarize", bookingId: row.id });
  }
  return messages;
}
/**
 * Starts due work now instead of at the next sweep. Never fails the job that asked: the sweep is the fallback. `only` limits it to
 * one kind; a transcript job asks for summaries only, so a job can never queue more of its own kind.
 */
async function startDueWork(pool: Pool, clients: JobClients, only?: JobMessage["kind"]) {
  const schedule = clients.schedule;
  if (!schedule) return;
  await step("start_due_work", async () => { for (const message of await dueWork(pool, clients)) if (!only || message.kind === only) await schedule(message); });
}

/**
 * The safety net. Nearly everything is triggered by the event that makes it possible (a webhook, a finished recording or
 * transcript, a completed lesson, a timer), so this only has to find what a lost message left behind: apply provider events that
 * are due, settle recordings the media server has finished, and enqueue lessons that need a transcript or a summary.
 * Each part is isolated, so one failing provider does not stop the others.
 */
export async function sweep(pool: Pool, clients: JobClients, enqueue: (messages: JobMessage[]) => Promise<void>) {
  const applied = await step("provider_events", () => processProviderEvents(pool, eventEffects(pool, clients)));
  const settled = clients.egress ? (await step("reconcile_recordings", () => reconcileRecordings(pool, clients.egress!)))?.settled ?? 0 : 0;
  const followUp = await step("payment_followup", () => paymentFollowUp(pool, clients));
  const messages = await dueWork(pool, clients);
  if (messages.length) await enqueue(messages);
  log("jobs_sweep", { applied, settled, enqueued: messages.length, ...(followUp ?? {}) });
  return { applied, settled, enqueued: messages.length };
}

/**
 * Payment follow-up on every sweep: invoice what a tutor has not, remind people who should act, and check Stripe about invoices the app still shows as unpaid.
 * Each part switches itself off when its provider (Stripe, email) is not configured, and one failing part never stops the others.
 */
export async function paymentFollowUp(pool: Pool, clients: Pick<JobClients, "stripe">) {
  const result = { invoiced: 0, reminded: 0, reconciled: 0 };
  if (clients.stripe) {
    const provider = stripeBilling(undefined, clients.stripe)?.();
    if (provider) result.invoiced = (await step("auto_invoice", () => autoInvoice(pool, provider)))?.sent ?? 0;
    result.reconciled = (await step("reconcile_invoices", () => reconcileInvoices(pool, clients.stripe!)))?.repaired ?? 0;
  }
  const email = ownerEmailFromEnv() ?? (process.env.RESEND_API_KEY && process.env.EMAIL_FROM ? { resendApiKey: process.env.RESEND_API_KEY, emailFrom: process.env.EMAIL_FROM } : null);
  if (email) result.reminded = (await step("reminders", () => sendReminders(pool, (to, subject, text) => sendEmail(email, to, subject, text), process.env.APP_WEB_ORIGIN ?? "https://hybridtutors.co.uk"))) ?? 0;
  return result;
}

/** Runs one queued job. Failures release the claim and count an attempt in the database, which bounds retries. */
export async function runJob(pool: Pool, message: JobMessage, clients: JobClients) {
  switch (message.kind) {
    case "events": {
      // A burst of webhooks can leave more than one batch waiting.
      let applied = 0;
      for (let batch = 0; batch < 5; batch++) {
        const count = await processProviderEvents(pool, eventEffects(pool, clients));
        applied += count;
        if (count < 10) break;
      }
      // A finished recording is now ready to transcribe; do not wait for the sweep to notice.
      if (applied) await startDueWork(pool, clients);
      return applied;
    }
    case "transcribe":
      if (!clients.store || !clients.transcription) throw new Error("transcription_unconfigured");
      await transcribeRecording(pool, message.recordingId, clients.store);
      await startDueWork(pool, clients, "summarize"); // the lesson may now be ready to summarise
      return 1;
    case "summarize":
      if (!clients.summaries) throw new Error("summaries_unconfigured");
      await summarizeLesson(pool, message.bookingId);
      return 1;
    case "candidates":
      await startDueWork(pool, clients);
      return 1;
    case "reconcile": {
      if (!clients.egress) return 0;
      const { settled, pending } = await reconcileRecordings(pool, clients.egress);
      if (settled) await startDueWork(pool, clients);
      // Recordings still genuinely running (or a media server that did not answer): look again later.
      if (pending && clients.schedule) await clients.schedule({ kind: "reconcile" }, RUNNING_CHECK_SECONDS);
      return settled;
    }
  }
}

/** Daily: delete expired recordings from storage and mark them expired. */
export async function expireRecordings(pool: Pool, clients: Pick<JobClients, "store">) {
  if (!clients.store) throw new Error("storage_unconfigured");
  await pruneRecordings(pool, clients.store);
}
