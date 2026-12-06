import type { Pool } from "pg";
import type Stripe from "stripe";
import type { BillingProvider } from "../../domain/src/billing";
import { PLATFORM_FEE_RATE } from "../../contracts/src/billing";

/**
 * Following up on payment, run from the hourly sweep. Three independent jobs, each safe to repeat:
 *  - autoInvoice: raises the invoice a tutor has not raised 48 hours after a lesson completed (a direct charge on the tutor's own Stripe account, exactly as when
 *    the tutor sends it), so a lesson that was delivered is billed whether or not anyone remembers.
 *  - sendReminders: asks the student how the lesson went, reminds them of an unpaid invoice at 3 and 7 days, and tells a tutor whose payouts are not set up.
 *  - reconcileInvoices: asks Stripe about invoices the app still shows as unpaid, so a missed webhook is repaired.
 * A failure for one lesson never stops the others, and nothing here ever throws to the sweep.
 */
type Candidate = { booking_id: string; tutor_account: string; amount_pence: number; subject: string | null; start_time: string; student_id: string; student_email: string; student_name: string;
  student_customer: string | null; auto_charge: boolean; connected_customer: string | null };
const subjectName = (subject: string | null) => (subject ?? "Tutoring").replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());
const code = (error: unknown) => error instanceof Error && /^[a-z_0-9]{1,40}$/.test(error.message) ? error.message : error instanceof Error ? error.name.slice(0, 40) : "failed";

export async function autoInvoice(pool: Pool, provider: BillingProvider, limit = 20): Promise<{ sent: number; failed: number }> {
  const { rows } = await pool.query<Candidate>("select * from private.auto_invoice_candidates($1)", [limit]);
  let sent = 0, failed = 0;
  for (const lesson of rows) {
    try {
      // The invoice goes on the tutor's own account, which must be able to take payments; there is no fallback to the platform's account.
      if (!(await provider.payoutsReady(lesson.tutor_account))) throw new Error("payouts_not_ready");
      let customer = lesson.connected_customer;
      if (!customer) {
        const created = await provider.createConnectedCustomer({ accountId: lesson.tutor_account, userId: lesson.student_id, email: lesson.student_email, name: lesson.student_name });
        customer = (await pool.query<{ winner: string }>("select private.auto_invoice_claim_customer($1,$2,$3) as winner", [lesson.student_id, lesson.tutor_account, created])).rows[0].winner;
      }
      const method = lesson.auto_charge && lesson.student_customer ? await provider.savedMethod(lesson.student_customer) : null;
      const invoice = await provider.sendInvoice({ bookingId: lesson.booking_id, accountId: lesson.tutor_account, customerId: customer, description: `${subjectName(lesson.subject)} lesson`,
        itemDescription: `${subjectName(lesson.subject)} lesson · ${new Date(lesson.start_time).toLocaleDateString("en-GB")}`, amountPence: lesson.amount_pence,
        chargeAutomatically: Boolean(method), autoChargeFromCustomerId: method ? lesson.student_customer : null, feePence: Math.round(lesson.amount_pence * PLATFORM_FEE_RATE) });
      const recorded = await pool.query<{ ok: boolean }>("select private.auto_invoice_record($1,$2,$3) as ok", [lesson.booking_id, invoice.id, invoice.url]);
      if (!recorded.rows[0]?.ok) throw new Error("invoice_not_recorded");
      sent++;
    } catch (error) {
      failed++;
      await pool.query("select private.auto_invoice_failed($1,$2)", [lesson.booking_id, code(error)]).catch(() => undefined);
      console.error(JSON.stringify({ event: "auto_invoice_failed", bookingId: lesson.booking_id, code: code(error) }));
    }
  }
  return { sent, failed };
}

type Reminder = { kind: string; booking_id: string; recipient_id: string; email: string; full_name: string; lesson_name: string | null; amount_pence: number | null; counterpart_name: string };
const pounds = (pence: number | null) => pence ? `£${(pence / 100).toFixed(pence % 100 ? 2 : 0)}` : "";
/** What each reminder says. Plain text, no card or contact details: only names, the lesson, the amount and a link to the dashboard. */
export function reminderEmail(reminder: Reminder, origin: string): { subject: string; text: string } {
  const lesson = reminder.lesson_name || "your lesson";
  const first = reminder.full_name.split(" ")[0] || "there";
  const link = (path: string) => `${origin}${path}`;
  switch (reminder.kind) {
    case "student_review": return { subject: `How was ${lesson} with ${reminder.counterpart_name}?`,
      text: `Hi ${first},\n\nYour lesson "${lesson}" with ${reminder.counterpart_name} has finished. If it went as agreed you can confirm it in your dashboard, and your tutor can invoice ${pounds(reminder.amount_pence)} straight away. If something was wrong, use "Report a problem" there and we will hold the invoice while we look into it. If you do nothing, your tutor can invoice it after 24 hours.\n\n${link("/dashboard/student")}\n\nHybridtutors` };
    case "student_payment_due": return { subject: `A lesson is waiting for payment`,
      text: `Hi ${first},\n\nYour lesson "${lesson}" with ${reminder.counterpart_name} (${pounds(reminder.amount_pence)}) has not been paid yet. Please pay it within the next few days so your next lesson can go ahead without a hold-up.\n\n${link("/dashboard/student/billing")}\n\nHybridtutors` };
    case "student_payment_overdue": return { subject: `A payment is overdue`,
      text: `Hi ${first},\n\nYour lesson "${lesson}" with ${reminder.counterpart_name} (${pounds(reminder.amount_pence)}) is now more than 7 days overdue. Until it is paid, ${reminder.counterpart_name} cannot start a new lesson with you.\n\n${link("/dashboard/student/billing")}\n\nIf something is wrong with the charge, use "Report a problem" on the lesson instead.\n\nHybridtutors` };
    default: return { subject: `Connect your payout account so we can invoice your lesson`,
      text: `Hi ${first},\n\nYour lesson "${lesson}" with ${reminder.counterpart_name} has finished, but it cannot be invoiced until you finish connecting your Stripe payout account. After 3 days without an invoice you cannot start or schedule new lessons with that student.\n\n${link("/dashboard/tutor/payouts")}\n\nHybridtutors` };
  }
}

export async function sendReminders(pool: Pool, mail: (to: string, subject: string, text: string) => Promise<boolean>, origin: string, limit = 50): Promise<number> {
  const { rows } = await pool.query<Reminder>("select * from private.reminder_candidates($1)", [limit]);
  let sent = 0;
  for (const reminder of rows) {
    const { subject, text } = reminderEmail(reminder, origin);
    // Only a delivered email is logged as sent, so a failure is tried again on the next sweep.
    if (await mail(reminder.email, subject, text)) { await pool.query("select private.reminder_sent($1,$2,$3)", [reminder.kind, reminder.booking_id, reminder.recipient_id]); sent++; }
  }
  return sent;
}

type Check = { booking_id: string; invoice_id: string; tutor_account: string; amount_pence: number };
export async function reconcileInvoices(pool: Pool, stripe: Pick<Stripe, "invoices">, limit = 25): Promise<{ checked: number; repaired: number }> {
  const { rows } = await pool.query<Check>("select * from private.reconcile_candidates($1)", [limit]);
  let checked = 0, repaired = 0;
  for (const row of rows) {
    try {
      const invoice = await stripe.invoices.retrieve(row.invoice_id, {}, { stripeAccount: row.tutor_account });
      if (invoice.status === "paid") {
        // The webhook was missed or is still waiting: apply what Stripe says now.
        const applied = await pool.query<{ applied: boolean }>("select private.apply_invoice_status($1,$2,'paid') as applied", [row.booking_id, row.invoice_id]);
        if (applied.rows[0]?.applied) { repaired++; console.info(JSON.stringify({ event: "invoice_reconciled_paid", bookingId: row.booking_id })); }
      } else if (invoice.status === "void" || invoice.status === "uncollectible") {
        await pool.query("select private.record_payment_event($1,$2,$3,$4,$5)", [invoice.status === "void" ? "invoice_voided" : "invoice_uncollectible", row.invoice_id, row.tutor_account, row.invoice_id, row.amount_pence]);
        repaired++;
      }
      await pool.query("select private.reconcile_checked($1)", [row.booking_id]);
      checked++;
    } catch (error) {
      console.error(JSON.stringify({ event: "invoice_reconcile_failed", bookingId: row.booking_id, code: code(error) }));
    }
  }
  return { checked, repaired };
}
