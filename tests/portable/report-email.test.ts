import assert from "node:assert/strict";
import test from "node:test";
import { sendAdminReportEmail } from "../../apps/api/src/notify.js";
import type { ApiConfig } from "../../apps/api/src/config.js";
import { REPORT_CATEGORIES, reportInput } from "../../packages/contracts/src/reports.js";
import type { ReportReceipt } from "../../packages/contracts/src/reports.js";

const base: ApiConfig = { webOrigin: "https://app.test", supabaseUrl: "https://x.supabase.co", supabaseAnonKey: "anon", secureCookies: true, commit: "t" };
const configured: ApiConfig = { ...base, resendApiKey: "re_test", adminEmail: "owner@example.test", emailFrom: "Hybridtutors <noreply@example.test>" };
const receipt: ReportReceipt = { id: "11111111-1111-4111-8111-111111111111", bookingId: "22222222-2222-4222-8222-222222222222", category: "not_delivered", description: "The tutor did not turn up.",
  reporterName: "Maya Patel", reporterRole: "student", otherName: "Daniel Osei", lessonName: "Titrations", startTime: "2026-12-05T17:00:00.000Z", amountPence: 4200, createdAt: "2026-12-05T18:00:00.000Z" };

test("without a key, an owner address and a sender the email is skipped (the report is still saved elsewhere)", async () => {
  let called = false;
  const send = (async () => { called = true; return new Response("{}"); }) as typeof fetch;
  assert.equal(await sendAdminReportEmail(base, receipt, send), false);
  assert.equal(await sendAdminReportEmail({ ...configured, adminEmail: undefined }, receipt, send), false);
  assert.equal(called, false);
});

test("a configured report email goes to the owner, names the people and lesson, and carries no email addresses", async () => {
  let seen: { url: string; headers: Headers; body: { from: string; to: string[]; subject: string; text: string } } | undefined;
  const send = (async (input: RequestInfo | URL, init?: RequestInit) => { seen = { url: String(input), headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)) }; return new Response("{}", { status: 200 }); }) as typeof fetch;
  assert.equal(await sendAdminReportEmail(configured, receipt, send), true);
  assert.equal(seen?.url, "https://api.resend.com/emails");
  assert.equal(seen?.headers.get("authorization"), "Bearer re_test");
  assert.deepEqual(seen?.body.to, ["owner@example.test"]);
  assert.match(seen?.body.subject ?? "", /not take place|did not take place|Report/);
  for (const part of ["Maya Patel", "Daniel Osei", "Titrations", "£42", "The tutor did not turn up.", "https://app.test/dashboard/admin"]) assert.ok(seen?.body.text.includes(part), part);
  assert.ok(!/[\w.+-]+@[\w-]+\.[\w.]+/.test((seen?.body.text ?? "").replace("owner@example.test", "")), "no email addresses in the body");
});

test("a rejecting or failing provider never throws; the answer is simply false", async () => {
  assert.equal(await sendAdminReportEmail(configured, receipt, (async () => new Response("no", { status: 403 })) as typeof fetch), false);
  assert.equal(await sendAdminReportEmail(configured, receipt, (async () => { throw new Error("network down"); }) as typeof fetch), false);
});

test("report input: a category from the list and a 20 to 2000 character plain description", () => {
  const ok = { category: "quality", description: "The lesson ended after ten minutes with no explanation." };
  assert.deepEqual(reportInput.parse(ok), ok);
  assert.equal(reportInput.safeParse({ ...ok, description: "too short" }).success, false);
  assert.equal(reportInput.safeParse({ ...ok, description: "x".repeat(2001) }).success, false);
  assert.equal(reportInput.safeParse({ ...ok, category: "made_up" }).success, false);
  assert.equal(reportInput.safeParse({ ...ok, extra: true }).success, false, "unknown fields are refused");
  assert.equal(REPORT_CATEGORIES.length, 8);
  assert.equal(reportInput.parse({ ...ok, description: "  Padding is trimmed   from the ends.  " }).description, "Padding is trimmed   from the ends.".replace(/\s{3}/, "   "));
});
