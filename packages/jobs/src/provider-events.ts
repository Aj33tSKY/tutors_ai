import type { Pool } from "pg";
import { z } from "zod";

/** The only facts the application keeps from a signed provider event. No customer details are stored. */
export const normalizedEvent = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("invoice_status"), bookingId: z.uuid(), invoiceId: z.string().min(1), status: z.enum(["paid", "failed", "pending"]) }).strict(),
  z.object({ kind: z.enum(["tutor_joined", "tutor_left"]), bookingId: z.uuid(), identity: z.string().min(1) }).strict(),
  z.object({ kind: z.literal("screen_started"), bookingId: z.uuid(), identity: z.string().min(1), trackSid: z.string().min(1), mimeType: z.string() }).strict(),
  z.object({ kind: z.literal("screen_ended"), trackSid: z.string().min(1) }).strict(),
  z.object({ kind: z.literal("egress_ended"), egressId: z.string().min(1), ok: z.boolean(), startedAt: z.string().optional(), endedAt: z.string(), filename: z.string().optional() }).strict(),
  z.object({ kind: z.literal("setup_completed"), customerId: z.string().min(1), setupIntentId: z.string().min(1) }).strict(),
  // A successful charge on a tutor's own Stripe account (only the parts needed to tell whether it came from a Hybridtutors lesson).
  z.object({ kind: z.literal("charge_succeeded"), chargeId: z.string().min(1), accountId: z.string().min(1), customerId: z.string().min(1), amountPence: z.number().int().nonnegative() }).strict(),
  // Refunds, disputes, voids and write-offs. Only identifiers and an amount: the booking is found from the invoice (or, for a dispute, the charge's invoice).
  z.object({ kind: z.literal("payment_alert"), type: z.enum(["refunded", "partially_refunded", "dispute_opened", "dispute_won", "dispute_lost", "invoice_voided", "invoice_uncollectible"]),
    stripeObjectId: z.string().min(1), accountId: z.string().min(1).optional(), invoiceId: z.string().min(1).optional(), chargeId: z.string().min(1).optional(),
    amountPence: z.number().int().nonnegative().optional() }).strict(),
]);
export type NormalizedEvent = z.infer<typeof normalizedEvent>;
type StripeLike = { type: string; account?: string; data: { object: Record<string, unknown> } };
const idOf = (value: unknown) => typeof value === "string" ? value : (value && typeof value === "object" && typeof (value as { id?: unknown }).id === "string" ? (value as { id: string }).id : null);

/** Returns null for events this application does not act on, so they are acknowledged without being stored. */
export function normalizeStripeEvent(event: StripeLike): NormalizedEvent | null {
  const object = event.data.object;
  if (event.type === "checkout.session.completed") {
    const customerId = idOf(object.customer); const setupIntentId = idOf(object.setup_intent);
    // Saving a method finishes here, not on the success page: closing the tab after authorising still counts.
    return object.mode === "setup" && customerId && setupIntentId ? { kind: "setup_completed", customerId, setupIntentId } : null;
  }
  const account = typeof event.account === "string" && event.account ? event.account : undefined;
  const num = (value: unknown) => typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : undefined;
  if (event.type === "charge.refunded") {
    const objectId = idOf(object.id); const invoiceId = idOf(object.invoice); const refunded = num(object.amount_refunded); const total = num(object.amount);
    if (!objectId || refunded === undefined || !refunded) return null;
    return { kind: "payment_alert", type: total !== undefined && refunded >= total ? "refunded" : "partially_refunded", stripeObjectId: objectId, accountId: account, invoiceId: invoiceId ?? undefined, chargeId: objectId, amountPence: refunded };
  }
  if (event.type === "charge.succeeded") {
    const chargeId = idOf(object.id); const customerId = idOf(object.customer); const amount = num(object.amount);
    // Only a charge on a tutor's own account (a Connect event) for a known customer can be one of ours.
    return chargeId && account && customerId && amount !== undefined ? { kind: "charge_succeeded", chargeId, accountId: account, customerId, amountPence: amount } : null;
  }
  if (event.type === "charge.dispute.created" || event.type === "charge.dispute.closed") {
    const objectId = idOf(object.id); const chargeId = idOf(object.charge);
    const type = event.type === "charge.dispute.created" ? "dispute_opened" : object.status === "won" ? "dispute_won" : object.status === "lost" ? "dispute_lost" : null;
    if (!objectId || !type) return null;
    return { kind: "payment_alert", type, stripeObjectId: objectId, accountId: account, chargeId: chargeId ?? undefined, amountPence: num(object.amount) };
  }
  if (event.type === "invoice.voided" || event.type === "invoice.marked_uncollectible") {
    const invoiceId = idOf(object.id);
    return invoiceId ? { kind: "payment_alert", type: event.type === "invoice.voided" ? "invoice_voided" : "invoice_uncollectible", stripeObjectId: invoiceId, accountId: account, invoiceId, amountPence: num(object.amount_due) } : null;
  }
  const status = ({ "invoice.paid": "paid", "invoice.payment_failed": "failed",
    // Off-session 3-D Secure cannot finish without the student; Stripe emails the link, so the lesson must not look collected.
    "invoice.payment_action_required": "pending" } as Record<string, "paid" | "failed" | "pending">)[event.type];
  const metadata = object.metadata as { booking_id?: string } | undefined;
  const parsed = z.uuid().safeParse(metadata?.booking_id);
  const invoiceId = idOf(object.id);
  return status && parsed.success && invoiceId ? { kind: "invoice_status", bookingId: parsed.data, invoiceId, status } : null;
}

export interface EventEffects {
  setDefaultPaymentMethod(customerId: string, setupIntentId: string): Promise<void>;
  /** Present on a worker with LiveKit credentials; recording events wait (and retry) without it. */
  recording?(event: NormalizedEvent, attempts: number): Promise<void>;
  /** The invoice a charge belongs to (a dispute names only the charge). Present on a worker with Stripe credentials. */
  chargeInvoice?(accountId: string, chargeId: string): Promise<string | null>;
  /** Tells the platform owner about a new payment alert (email). Optional: the alert is always saved and shown in the admin dashboard. */
  notifyOwner?(subject: string, text: string): Promise<void>;
  /** Asks the host to process events again after this many seconds, so a retry does not wait for the next sweep. Optional: the sweep is the fallback. */
  retryIn?(seconds: number): Promise<void>;
}
/** How long a failed event waits by default; mirrors `private.provider_event_fail` (30 s per attempt, at most 5 minutes). */
export const defaultRetrySeconds = (attempts: number) => Math.min(Math.max(attempts, 1), 10) * 30;
/** Thrown by a handler to choose its own retry delay instead of the default backoff. */
export class RetryAfter extends Error { constructor(readonly seconds: number, readonly code = "retry") { super(code); } }
/** Thrown by a handler when no retry can help; the event is ended and visible as abandoned. */
export class Abandon extends Error { constructor(readonly code = "abandoned") { super(code); } }

/** Applies one claimed event. Throwing leaves it leased for a backed-off retry. */
export async function applyProviderEvent(pool: Pool, event: NormalizedEvent, effects: EventEffects, attempts = 1) {
  if (event.kind === "charge_succeeded") {
    // Which invoice was this charge for? One we sent is recorded in the app; anything else on a student's customer on a tutor's account is unexpected.
    const invoiceId = effects.chargeInvoice ? await effects.chargeInvoice(event.accountId, event.chargeId) : null;
    const { rows } = await pool.query("select private.record_charge_check($1,$2,$3,$4,$5,$6) as outcome", [event.chargeId, event.accountId, event.customerId, invoiceId, event.amountPence, attempts >= 5]);
    // The webhook can beat the request that records the invoice on the lesson; wait and look again before calling it unexpected.
    if (rows[0]?.outcome === "retry") throw new Error("invoice_not_recorded_yet");
    if (rows[0]?.outcome === "alerted") await effects.notifyOwner?.("Payment alert: unexpected charge",
      `A charge of £${(event.amountPence / 100).toFixed(2)} was made on a tutor's Stripe account for one of our students, and it does not match any Hybridtutors lesson invoice.\n\nReview it in the admin dashboard under "Payment alerts".`).catch(() => undefined);
    return;
  }
  if (event.kind === "payment_alert") {
    let invoiceId = event.invoiceId ?? null;
    if (!invoiceId && event.chargeId && event.accountId && effects.chargeInvoice) invoiceId = await effects.chargeInvoice(event.accountId, event.chargeId);
    const { rows } = await pool.query("select private.record_payment_event($1,$2,$3,$4,$5) as outcome", [event.type, event.stripeObjectId, event.accountId ?? null, invoiceId, event.amountPence ?? null]);
    if (rows[0]?.outcome === "applied") await effects.notifyOwner?.(`Payment alert: ${event.type.replaceAll("_", " ")}`,
      `Stripe reported: ${event.type.replaceAll("_", " ")}${event.amountPence ? ` (£${(event.amountPence / 100).toFixed(2)})` : ""}.\n\nReview it in the admin dashboard under "Payment alerts".`).catch(() => undefined);
    return;
  }
  if (event.kind !== "setup_completed" && event.kind !== "invoice_status") {
    if (!effects.recording) throw new Error("recording_unconfigured");
    await effects.recording(event, attempts); return;
  }
  if (event.kind === "setup_completed") { await effects.setDefaultPaymentMethod(event.customerId, event.setupIntentId); return; }
  const { rows } = await pool.query("select private.apply_invoice_status($1,$2,$3) as applied", [event.bookingId, event.invoiceId, event.status]);
  // The webhook can beat the request that records the invoice on the booking; retry until it lands.
  if (!rows[0]?.applied) throw new Error("invoice_not_recorded_yet");
}

export async function processProviderEvents(pool: Pool, effects: EventEffects, limit = 10) {
  const claimed = await pool.query<{ id: string; payload: unknown; attempts: number }>("select id, payload, attempts from private.provider_event_claim($1)", [limit]);
  let applied = 0;
  for (const row of claimed.rows) {
    try {
      await applyProviderEvent(pool, normalizedEvent.parse(row.payload), effects, row.attempts);
      await pool.query("select private.provider_event_complete($1)", [row.id]);
      applied++;
    } catch (error) {
      if (error instanceof Abandon) { await pool.query("select private.provider_event_abandon($1,$2)", [row.id, error.code]); continue; }
      if (error instanceof RetryAfter) {
        await pool.query("select private.provider_event_fail($1,$2,$3)", [row.id, error.code, error.seconds]);
        await effects.retryIn?.(error.seconds).catch(() => undefined);
        continue;
      }
      // Store a short code only. Provider payloads and messages can contain personal data.
      const code = error instanceof Error && /^[a-z_]+$/.test(error.message) ? error.message : "handler_failed";
      await pool.query("select private.provider_event_fail($1,$2)", [row.id, code]);
      await effects.retryIn?.(defaultRetrySeconds(row.attempts)).catch(() => undefined);
      console.error(JSON.stringify({ event: "provider_event_failed", eventId: row.id, code }));
    }
  }
  return applied;
}

type IntakePool = { query(text: string, values: unknown[]): Promise<{ rows: Array<{ accepted?: unknown }> }>; end(): Promise<void> };
/** Cloudflare Workers forbid reusing an I/O object (a socket) across requests: a shared pool fails on the next request. */
const runsOnWorkers = () => (globalThis as { navigator?: { userAgent?: string } }).navigator?.userAgent === "Cloudflare-Workers";

/**
 * Persists a signed provider event. On Node one small pool lives for the process. On Workers each acceptance opens its own
 * connection and closes it, which stays cheap through Supabase's transaction-mode pooler (port 6543): that mode multiplexes many
 * short clients onto a few real connections, where session mode (port 5432) rejects every client beyond the pool size.
 */
export function eventIntake(connectionString = process.env.APP_EVENTS_DATABASE_URL, options: { connectionPerRequest?: boolean; createPool?: (connectionString: string, max: number) => Promise<IntakePool> } = {}) {
  if (!connectionString) return null;
  const perRequest = options.connectionPerRequest ?? runsOnWorkers();
  const createPool = options.createPool ?? (async (url: string, max: number) => { const { Pool: PgPool } = await import("pg"); return new PgPool({ connectionString: url, max, connectionTimeoutMillis: 5000, statement_timeout: 5000 }) as unknown as IntakePool; });
  let shared: IntakePool | undefined;
  return { async accept(provider: string, eventId: string, type: string, payload: NormalizedEvent) {
    const db = perRequest ? await createPool(connectionString, 1) : (shared ??= await createPool(connectionString, 2));
    try {
      const { rows } = await db.query("select private.accept_provider_event($1,$2,$3,$4) as accepted", [provider, eventId, type, JSON.stringify(payload)]);
      return Boolean(rows[0]?.accepted);
    } finally { if (perRequest) await db.end().catch(() => undefined); }
  } };
}
export type EventIntake = NonNullable<ReturnType<typeof eventIntake>>;
