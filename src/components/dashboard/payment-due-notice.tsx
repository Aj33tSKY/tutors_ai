import { AppLink as Link } from "@/components/navigation";
import type { UnpaidLesson } from "../../../packages/contracts/src/billing";

const OVERDUE_DAYS = 7;
const pounds = (pence: number) => `£${(pence / 100).toFixed(pence % 100 ? 2 : 0)}`;

/** Invoices that are more than 7 days old and still unpaid: the point at which a tutor can no longer start a new lesson with this student. */
export const overdueLessons = (unpaid: UnpaidLesson[], now = Date.now()) => unpaid.filter((lesson) => lesson.invoice_sent_at && now - Date.parse(lesson.invoice_sent_at) > OVERDUE_DAYS * 86_400_000);

/** A notice on the student's dashboard when a lesson is waiting for payment, stronger once an invoice is overdue. Hidden when nothing is owed. */
export function PaymentDueNotice({ unpaid }: { unpaid: UnpaidLesson[] }) {
  if (!unpaid.length) return null;
  const overdue = overdueLessons(unpaid);
  const total = unpaid.reduce((sum, lesson) => sum + lesson.amount_gbp_pence, 0);
  return <section aria-labelledby="payment-due-title" className={`rounded-3xl border p-6 ${overdue.length ? "border-destructive/40 bg-destructive/5" : "border-border bg-card"}`}>
    <h2 id="payment-due-title" className="font-heading text-lg font-semibold">{overdue.length ? "A payment is overdue" : `${unpaid.length} lesson${unpaid.length === 1 ? "" : "s"} to pay for`}</h2>
    <p className="mt-1 text-sm text-muted-foreground">
      {overdue.length
        ? `You have ${overdue.length === 1 ? "an invoice" : `${overdue.length} invoices`} more than ${OVERDUE_DAYS} days old. Your tutor cannot start a new lesson with you until ${overdue.length === 1 ? "it is" : "they are"} paid.`
        : `${pounds(total)} is waiting for payment. Pay within ${OVERDUE_DAYS} days of the invoice so your next lesson can go ahead without a hold-up.`}
    </p>
    <Link href="/dashboard/student/billing" className="mt-4 inline-flex text-sm font-semibold text-brand-strong">Go to payments</Link>
  </section>;
}
