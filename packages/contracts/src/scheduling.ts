import { z } from "zod";
import { plainLine } from "./text";
import type { LessonRequest } from "./models.js";
export const scheduleInput = z.object({ studentId: z.uuid(), startTime: z.iso.datetime(), durationHours: z.number().int().min(1).max(3),
  count: z.number().int().min(1).max(12), lessonName: plainLine(120, 1), requestId: z.uuid().optional(), commandId: z.uuid() }).strict();
export const requestScheduleInput = scheduleInput.omit({ studentId: true, requestId: true, durationHours: true }).extend({ lessonName: plainLine(120) });
export const rescheduleInput = z.object({ lessonName: plainLine(120, 1), startTime: z.iso.datetime() }).strict();
export const cancelInput = z.object({ series: z.boolean().default(false) }).strict();
/** A student confirming, declining or cancelling a lesson; `series` applies it to the rest of a weekly series too (not to cancel). */
/** A lesson the tutor proposed that the student has not yet confirmed. */
export type UnconfirmedLesson = { id: string; startTime: string; endTime: string; lessonName: string | null; subject: string | null; tutorName: string; amountPence: number; seriesId: string | null };
export const studentLessonInput = z.object({ series: z.boolean().default(false) }).strict();
export type ScheduledLessons = { bookingIds: string[] };
export const requestsQuery = z.object({ page: z.coerce.number().int().min(0).max(10000).default(0) });
export type RequestInbox = { requests: LessonRequest[]; studentNames: Record<string, string>; total: number; page: number; pageSize: number };
export type RequestDetail = { request: LessonRequest; studentName: string };
