import type { SupabaseClient } from "@supabase/supabase-js";
import type { Identity } from "../../contracts/src/index";
import { calendarRange } from "../../contracts/src/index";
import type { CalendarSession, CalendarBooking } from "../../contracts/src/models.js";
import { databaseResult, requireRole } from "./portal";
import { AppError } from "./errors";
import type { UnconfirmedLesson } from "../../contracts/src/scheduling.js";

export async function calendarSessions(client: SupabaseClient, identity: Identity, from: string, to: string): Promise<CalendarSession[]> {
  requireRole(identity, ["student", "tutor"]);
  const input = calendarRange.parse({ from, to });
  const own = identity.profile.role === "student" ? "student_id" : "tutor_id";
  const other = own === "student_id" ? "tutor_id" : "student_id";
  const rows = await client.from("bookings").select("id,student_id,tutor_id,subject,start_time,end_time,status,lesson_name,is_trial,stripe_invoice_id,amount_gbp_pence,started_at,recurrence_rule,recurrence_series_id,accepted_at,completed_at,student_confirmed_at")
    .eq(own, identity.id).gte("start_time", input.from).lt("start_time", input.to).neq("status", "cancelled").order("start_time").returns<CalendarBooking[]>();
  databaseResult(rows.error);
  const ids = [...new Set((rows.data ?? []).map((row) => row[other]))];
  const people = ids.length ? await client.from("profiles").select("id,full_name").in("id", ids) : { data: [], error: null };
  databaseResult(people.error);
  const names = new Map((people.data ?? []).map((p) => [p.id, p.full_name as string]));
  return (rows.data ?? []).map((row) => ({ ...row, counterpartId: row[other], counterpartName: names.get(row[other]) ?? (own === "student_id" ? "Your tutor" : "Student") }));
}
/** Upcoming lessons waiting for this student to confirm them, soonest first (a tutor-proposed lesson cannot start until they do). */
export async function unconfirmedLessons(client: SupabaseClient, identity: Identity): Promise<UnconfirmedLesson[]> {
  const rows = await client.from("bookings").select("id,tutor_id,subject,lesson_name,start_time,end_time,amount_gbp_pence,recurrence_series_id")
    .eq("student_id", identity.id).eq("status", "scheduled").is("accepted_at", null).gt("start_time", new Date().toISOString()).order("start_time").limit(60)
    .returns<{ id: string; tutor_id: string; subject: string | null; lesson_name: string | null; start_time: string; end_time: string; amount_gbp_pence: number | null; recurrence_series_id: string | null }[]>();
  databaseResult(rows.error);
  const ids = [...new Set((rows.data ?? []).map((row) => row.tutor_id))];
  const people = ids.length ? await client.from("profiles").select("id,full_name").in("id", ids) : { data: [], error: null };
  databaseResult(people.error);
  const names = new Map((people.data ?? []).map((p) => [p.id, p.full_name as string]));
  return (rows.data ?? []).map((row) => ({ id: row.id, startTime: row.start_time, endTime: row.end_time, lessonName: row.lesson_name, subject: row.subject,
    tutorName: names.get(row.tutor_id) ?? "Your tutor", amountPence: row.amount_gbp_pence ?? 0, seriesId: row.recurrence_series_id }));
}
/** Maps the database's report and review errors to clear API errors (the messages are written for the person who sees them). */
export function reportFailure(error: { code?: string; message?: string } | null) {
  if (!error) return;
  if (error.code === "P0002") throw new AppError(404, "not_found", "Lesson or report not found");
  if (error.code === "42501") throw new AppError(403, "forbidden", "You cannot do that for this lesson");
  if (error.code === "22023") throw new AppError(400, "invalid_report", error.message ?? "Check what you entered");
  if (error.code === "P0001") throw new AppError(409, "report_conflict", error.message ?? "That cannot be done in the lesson's current state");
  throw new AppError(503, "database_unavailable", "Could not save that; please try again");
}
export function schedulingError(error: { code?: string } | null) {
  if (!error) return;
  if (error.code === "23P01") throw new AppError(409, "calendar_conflict", "That time overlaps another lesson");
  if (error.code === "HT003") throw new AppError(403, "account_suspended", "One of these accounts is paused, so lessons cannot be added right now.");
  if (error.code === "HT001") throw new AppError(409, "invoice_due", "Invoice your earlier lesson with this student before scheduling another: lessons cannot be added while one is still un-invoiced after 3 days.");
  if (error.code === "HT002") throw new AppError(409, "payment_overdue", "This student has an invoice that is more than 7 days overdue. You can schedule new lessons once it is paid.");
  if (error.code === "P0002") throw new AppError(404, "not_found", "Lesson or request not found");
  if (error.code === "42501") throw new AppError(403, "forbidden", "Only the booked tutor can make this change");
  if (["22023", "22P02", "22007"].includes(error.code ?? "")) throw new AppError(400, "invalid_schedule", "Check the lesson name, time and recurrence");
  if (["P0001", "23505"].includes(error.code ?? "")) throw new AppError(409, "lesson_state_changed", "This lesson cannot be changed in its current state; refresh and check the tutor's rate and schedule");
  throw new AppError(503, "database_unavailable", "Could not save the schedule; please try again");
}
