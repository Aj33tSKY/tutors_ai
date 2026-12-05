import { z } from "zod";
import { plainBlock } from "./text";

export const availabilityInput = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
}).strict().refine((input) => input.startTime < input.endTime, { message: "End time must follow start time" });
export type AvailabilitySlot = { id: string; tutor_id: string; day_of_week: number; start_time: string; end_time: string };
/** A person you have lessons with. No email address: contact stays inside the platform. */
export type Contact = { id: string; fullName: string; sessionCount: number };
export type PendingTutor = { id: string; hourly_rate: number; dbs_verified: boolean; subjects: string[];
  profiles: { full_name: string; email: string } | { full_name: string; email: string }[] };
export type AdminOverview = { profileCount: number; bookingCount: number; pendingTutors: PendingTutor[] };
export const tutorApproval = z.object({ evidenceNote: plainBlock(1000, 20), confirmed: z.literal(true) }).strict();
