import assert from "node:assert/strict";
import test from "node:test";
import { reminderEmail } from "../../packages/jobs/src/payments.js";
import { sendEmail } from "../../packages/data/src/email.js";

const base = { booking_id: "b1", recipient_id: "r1", email: "someone@example.test", full_name: "Maya Patel", lesson_name: "Circular motion", amount_pence: 4200, counterpart_name: "Priya Mehta" };

test("each reminder says the right thing to the right person and links only to the dashboard", () => {
  const review = reminderEmail({ ...base, kind: "student_review" }, "https://app.test");
  assert.match(review.subject, /How was Circular motion with Priya Mehta/); assert.match(review.text, /Report a problem/); assert.match(review.text, /£42/); assert.match(review.text, /https:\/\/app\.test\/dashboard\/student/);
  const due = reminderEmail({ ...base, kind: "student_payment_due" }, "https://app.test");
  assert.match(due.text, /has not been paid yet/); assert.match(due.text, /\/dashboard\/student\/billing/);
  const overdue = reminderEmail({ ...base, kind: "student_payment_overdue" }, "https://app.test");
  assert.match(overdue.text, /more than 7 days overdue/); assert.match(overdue.text, /cannot start a new lesson with you/);
  const payouts = reminderEmail({ ...base, kind: "tutor_payouts_needed", full_name: "Priya Mehta", counterpart_name: "Maya Patel" }, "https://app.test");
  assert.match(payouts.text, /payout account/); assert.match(payouts.text, /\/dashboard\/tutor\/payouts/);
});

test("reminders carry no email addresses, card or billing details", () => {
  for (const kind of ["student_review", "student_payment_due", "student_payment_overdue", "tutor_payouts_needed"]) {
    const { subject, text } = reminderEmail({ ...base, kind }, "https://app.test");
    assert.ok(!/[\w.+-]+@[\w-]+\.[\w.]+/.test(subject + text), `${kind}: no addresses`);
    assert.ok(!/cus_|acct_|in_[A-Za-z0-9]|card/i.test(subject + text), `${kind}: no billing ids`);
  }
});

test("sending an email needs a key and a sender, goes to one recipient, and never throws", async () => {
  assert.equal(await sendEmail({}, "a@example.test", "s", "t", (async () => new Response("{}")) as typeof fetch), false);
  let body: { to: string[]; from: string } | undefined;
  assert.equal(await sendEmail({ resendApiKey: "re_x", emailFrom: "Hybridtutors <noreply@example.test>" }, "a@example.test", "s", "t", (async (_u: unknown, init?: RequestInit) => { body = JSON.parse(String(init?.body)); return new Response("{}"); }) as typeof fetch), true);
  assert.deepEqual(body?.to, ["a@example.test"]);
  assert.equal(await sendEmail({ resendApiKey: "re_x", emailFrom: "x" }, "a@example.test", "s", "t", (async () => { throw new Error("down"); }) as typeof fetch), false);
});
