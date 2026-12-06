import assert from "node:assert/strict";
import test from "node:test";
import { applyProviderEvent, normalizeStripeEvent, normalizedEvent } from "../../packages/jobs/src/provider-events.js";

const charge = (object: Record<string, unknown>, account: string | null = "acct_tutor") => ({ type: "charge.succeeded", ...(account ? { account } : {}), data: { object } });

test("a successful charge on a tutor's account is reduced to what is needed to tell whether it was ours", () => {
  const event = normalizeStripeEvent(charge({ id: "ch_1", customer: "cus_1", amount: 4000, billing_details: { email: "private@example.test" }, receipt_email: "private@example.test" }));
  assert.deepEqual(event, { kind: "charge_succeeded", chargeId: "ch_1", accountId: "acct_tutor", customerId: "cus_1", amountPence: 4000 });
  assert.ok(event && normalizedEvent.safeParse(event).success);
  assert.ok(!JSON.stringify(event).includes("private@example.test"), "no personal details are kept");
});

test("charges that cannot be ours are not stored at all", () => {
  assert.equal(normalizeStripeEvent(charge({ id: "ch_1", customer: "cus_1", amount: 4000 }, null)), null, "a platform event has no tutor account");
  assert.equal(normalizeStripeEvent(charge({ id: "ch_1", amount: 4000 })), null, "no customer");
});

test("applying a charge: ours is ignored, an unrecorded invoice is waited for, and the owner is told once when it is unexpected", async () => {
  const outcomes = ["ours", "retry", "alerted"]; const seen: unknown[][] = [];
  const pool = { query: async (_text: string, values: unknown[]) => { seen.push(values); return { rows: [{ outcome: outcomes.shift() }] }; } } as never;
  const told: string[] = [];
  const effects = { setDefaultPaymentMethod: async () => undefined, chargeInvoice: async () => "in_9", notifyOwner: async (subject: string) => { told.push(subject); } };
  const event = { kind: "charge_succeeded" as const, chargeId: "ch_9", accountId: "acct_tutor", customerId: "cus_9", amountPence: 9900 };
  await applyProviderEvent(pool, event, effects, 1);
  assert.deepEqual(seen[0], ["ch_9", "acct_tutor", "cus_9", "in_9", 9900, false]);
  await assert.rejects(applyProviderEvent(pool, event, effects, 2), /invoice_not_recorded_yet/);
  await applyProviderEvent(pool, event, effects, 5);
  assert.equal(seen[2][5], true, "after enough attempts an unrecorded invoice counts as unexpected");
  assert.equal(told.length, 1);
});
