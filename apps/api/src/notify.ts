import { reportCategoryLabel, type ReportReceipt } from "../../../packages/contracts/src/reports.js";
import type { ApiConfig } from "./config.js";

/**
 * Tells the platform owner about a new report by email, through Resend (the same provider that sends sign-in emails). It is a convenience on top of the
 * database: the report is already saved and shows in the admin dashboard, so a missing key, a slow provider or an error never fails the person's request.
 * Returns whether the provider accepted the message. The email names the people and the lesson but carries no email addresses, card or billing details.
 */
export async function sendAdminReportEmail(config: ApiConfig, report: ReportReceipt, send: typeof fetch = fetch): Promise<boolean> {
  if (!config.resendApiKey || !config.adminEmail || !config.emailFrom) return false;
  const when = new Date(report.startTime).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" });
  const price = report.amountPence ? `£${(report.amountPence / 100).toFixed(report.amountPence % 100 ? 2 : 0)}` : "no charge";
  const text = [
    `A ${report.reporterRole} has reported a problem with a lesson.`,
    "",
    `Category: ${reportCategoryLabel(report.category)}`,
    `Reported by: ${report.reporterName} (${report.reporterRole})`,
    `Other person: ${report.otherName}`,
    `Lesson: ${report.lessonName ?? "Untitled"} on ${when} (${price})`,
    "",
    "What they said:",
    report.description,
    "",
    `Review it in the admin dashboard: ${config.webOrigin}/dashboard/admin`,
    `Report ${report.id}`,
  ].join("\n");
  try {
    const response = await send("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${config.resendApiKey}`, "content-type": "application/json" },
      body: JSON.stringify({ from: config.emailFrom, to: [config.adminEmail], subject: `Report: ${reportCategoryLabel(report.category)} (${report.reporterRole})`, text }),
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) console.error(JSON.stringify({ event: "report_email_rejected", status: response.status }));
    return response.ok;
  } catch {
    console.error(JSON.stringify({ event: "report_email_failed" }));
    return false;
  }
}
