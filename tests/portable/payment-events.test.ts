import assert from "node:assert/strict";
import test from "node:test";
import { applyProviderEvent, normalizeStripeEvent, normalizedEvent } from "../../packages/jobs/src/provider-events.js";

const connect = (type: string, object: Record<string, unknown>, account = "acct_tutor") => ({ type, account, data: { object } });

test("a full refund, a partial refund and a no-op refund are told apart", () => {
  assert.deepEqual(normalizeStripeEvent(connect("charge.refunded", { id: "ch_1", invoice: "in_1", amount: 4000, amount_refunded: 4000 })),
    { kind: "payment_alert", type: "refunded", stripeObjectId: "ch_1", accountId: "acct_tutor", invoiceId: "in_1", chargeId: "ch_1", amountPence: 4000 });
  const partial = normalizeStripeEvent(connect("charge.refunded", { id: "ch_1", amount: 4000, amount_refunded: 1000 }));
  assert.equal(partial?.kind === "payment_alert" && partial.type, "partially_refunded");
  assert.equal(partial?.kind === "payment_alert" && partial.invoiceId, undefined, "current Stripe versions do not put the invoice on the charge: the worker looks it up");
  assert.equal(normalizeStripeEvent(connect("charge.refunded", { id: "ch_1", amount: 4000, amount_refunded: 0 })), null);
});

test("disputes: opening is an alert, closing is one only when won or lost", () => {
  assert.equal((normalizeStripeEvent(connect("charge.dispute.created", { id: "dp_1", charge: "ch_1", amount: 4000 })) as { type: string }).type, "dispute_opened");
  assert.equal((normalizeStripeEvent(connect("charge.dispute.closed", { id: "dp_1", charge: "ch_1", status: "won" })) as { type: string }).type, "dispute_won");
  assert.equal((normalizeStripeEvent(connect("charge.dispute.closed", { id: "dp_1", charge: "ch_1", status: "lost" })) as { type: string }).type, "dispute_lost");
  assert.equal(normalizeStripeEvent(connect("charge.dispute.closed", { id: "dp_1", charge: "ch_1", status: "warning_closed" })), null);
});

test("voided and uncollectible invoices, and the account an event came from", () => {
  assert.deepEqual(normalizeStripeEvent(connect("invoice.voided", { id: "in_1", amount_due: 4000 })), { kind: "payment_alert", type: "invoice_voided", stripeObjectId: "in_1", accountId: "acct_tutor", invoiceId: "in_1", amountPence: 4000 });
  assert.equal((normalizeStripeEvent({ type: "invoice.marked_uncollectible", data: { object: { id: "in_2" } } }) as { type: string; accountId?: string }).accountId, undefined, "platform events carry no account");
});

test("every normalised event passes the stored-event schema (no unknown fields are kept)", () => {
  const event = normalizeStripeEvent(connect("charge.dispute.created", { id: "dp_1", charge: "ch_1", amount: 4000, customer_email: "secret@example.test" }));
  assert.ok(event && normalizedEvent.safeParse(event).success);
  assert.ok(!JSON.stringify(event).includes("secret@example.test"));
});

test("applying an alert looks the invoice up from the charge when the event does not name it, and tells the owner once", async () => {
  const queries: Array<{ text: string; values: unknown[] }> = [];
  const pool = { query: async (text: string, values: unknown[]) => { queries.push({ text, values }); return { rows: [{ outcome: queries.length === 1 ? "applied" : "duplicate" }] }; } } as never;
  const told: string[] = [];
  const effects = { setDefaultPaymentMethod: async () => undefined, chargeInvoice: async (account: string, charge: string) => { assert.deepEqual([account, charge], ["acct_tutor", "ch_9"]); return "in_found"; }, notifyOwner: async (subject: string) => { told.push(subject); } };
  const event = { kind: "payment_alert" as const, type: "dispute_opened" as const, stripeObjectId: "dp_9", accountId: "acct_tutor", chargeId: "ch_9", amountPence: 4000 };
  await applyProviderEvent(pool, event, effects);
  assert.deepEqual(queries[0].values, ["dispute_opened", "dp_9", "acct_tutor", "in_found", 4000]);
  assert.equal(told.length, 1);
  await applyProviderEvent(pool, event, effects);
  assert.equal(told.length, 1, "a replay is not announced again");
});
