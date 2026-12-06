import { z } from "zod";
import { plainBlock } from "./text";

/** What the owner is told about money events from Stripe, in words. */
export const PAYMENT_ALERT_LABELS: Record<string, string> = {
  refunded: "Lesson refunded in full",
  partially_refunded: "Lesson partly refunded",
  dispute_opened: "Card dispute opened",
  dispute_won: "Card dispute won",
  dispute_lost: "Card dispute lost",
  invoice_voided: "Invoice cancelled (voided) in Stripe",
  invoice_uncollectible: "Invoice written off as uncollectible",
  suspicious_event: "Event from an unexpected Stripe account",
  unexpected_charge: "A charge on a tutor's Stripe account that is not a Hybridtutors lesson",
};
export const paymentAlertLabel = (type: string) => PAYMENT_ALERT_LABELS[type] ?? type;

export const resolveAlertInput = z.object({ note: plainBlock(1000, 1) }).strict();

export type PaymentAlert = {
  id: string; created_at: string; type: string; status: "open" | "resolved"; amount_pence: number | null; invoice_id: string | null; stripe_object_id: string; admin_note: string | null;
  resolved_at: string | null; booking_id: string | null; lesson_name: string | null; start_time: string | null; tutor_name: string | null; student_name: string | null; payment_status: string | null;
};
/** Stripe events the worker could not apply (dead) or has not applied yet (pending). */
export type EventBacklog = { provider: string; dead: number | string; pending: number | string; oldest: string | null };
