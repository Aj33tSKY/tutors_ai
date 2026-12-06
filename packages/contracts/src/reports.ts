import { z } from "zod";
import { plainBlock } from "./text";

/** What a person can report about a lesson. The labels are what they see; the values are what the database stores. */
export const REPORT_CATEGORIES = [
  { value: "not_delivered", label: "The lesson did not take place or was not as agreed" },
  { value: "tutor_no_show", label: "The tutor did not turn up" },
  { value: "student_no_show", label: "The student did not turn up" },
  { value: "quality", label: "A problem with the quality of the lesson" },
  { value: "wrong_charge", label: "I was charged the wrong amount, or for a lesson I did not agree to" },
  { value: "off_platform_request", label: "Someone asked me to pay or arrange lessons outside Hybridtutors" },
  { value: "safety", label: "A safety or safeguarding concern" },
  { value: "other", label: "Something else" },
] as const;
export type ReportCategory = (typeof REPORT_CATEGORIES)[number]["value"];
export const REPORT_CATEGORY_VALUES = REPORT_CATEGORIES.map((c) => c.value) as [ReportCategory, ...ReportCategory[]];
export const reportCategoryLabel = (value: string) => REPORT_CATEGORIES.find((c) => c.value === value)?.label ?? value;

export const REPORT_DESCRIPTION_MIN = 20;
export const REPORT_DESCRIPTION_MAX = 2000;
export const reportInput = z.object({
  category: z.enum(REPORT_CATEGORY_VALUES),
  description: plainBlock(REPORT_DESCRIPTION_MAX, REPORT_DESCRIPTION_MIN),
}).strict();
export type ReportInput = z.infer<typeof reportInput>;

export const resolveReportInput = z.object({
  status: z.enum(["reviewing", "resolved", "dismissed"]),
  note: plainBlock(1000, 0).optional(),
}).strict();

/** What the API gets back from the database when a report is filed (no email addresses): used to tell the admin. */
export type ReportReceipt = {
  id: string; bookingId: string; category: ReportCategory; description: string; reporterName: string; reporterRole: string;
  otherName: string; lessonName: string | null; startTime: string; amountPence: number | null; createdAt: string;
};

export type AdminReport = {
  id: string; created_at: string; status: "open" | "reviewing" | "resolved" | "dismissed"; category: ReportCategory; description: string; admin_note: string | null; resolved_at: string | null;
  booking_id: string; reporter_id: string; reporter_name: string; reporter_role: string; other_name: string; lesson_name: string | null; start_time: string;
  amount_gbp_pence: number | null; payment_status: string;
};
