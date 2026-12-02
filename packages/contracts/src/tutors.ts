import { z } from "zod";
import { plainBlock, plainLine } from "./text";
import { EXAM_BOARDS, SUBJECTS } from "./subjects";
import type { ExamBoard, StemSubject } from "./models";

export const PRICE_BANDS = [35, 45, 60] as const;
export const tutorQuery = z.object({
  subject: z.enum(SUBJECTS.map((s) => s.value) as [StemSubject, ...StemSubject[]]).optional().catch(undefined),
  board: z.enum(EXAM_BOARDS.map((b) => b.value) as [ExamBoard, ...ExamBoard[]]).optional().catch(undefined),
  maxPrice: z.coerce.number().refine((n) => (PRICE_BANDS as readonly number[]).includes(n)).optional().catch(undefined),
  day: z.coerce.number().int().min(0).max(6).optional().catch(undefined),
});
export type TutorQuery = z.infer<typeof tutorQuery>;
/** Everything the public pages show. Never includes contact details, ids of other accounts or rates in pence ambiguity. */
export type PublicTutor = {
  id: string; fullName: string; avatarUrl: string | null; headline: string | null; bio: string | null;
  subjects: StemSubject[]; boards: ExamBoard[]; hourlyRatePence: number; yearsExperience: number | null; availableDays: number[];
  /** A general area ("Leeds, UK"), never an address. */
  location: string | null; qualifications: string | null;
  /** Whether the tutor is taking new enquiries; no new lesson request can be made while it is off. */
  acceptingEnquiries: boolean;
};
/** `approved` ignores filters, so a page can tell "nobody yet" from "nothing matches". */
export type TutorCatalogue = { tutors: PublicTutor[]; total: number; approved: number };
export type OpenSlots = { slots: string[] };
export const lessonRequestInput = z.object({
  subject: z.enum(SUBJECTS.map((s) => s.value) as [StemSubject, ...StemSubject[]]),
  examBoard: z.enum(EXAM_BOARDS.map((b) => b.value) as [ExamBoard, ...ExamBoard[]]),
  startTime: z.iso.datetime({ offset: true }),
}).strict();
export type LessonRequestResult = { requestId: string; isTrial: boolean; duplicate: boolean };

/** What a tutor may change about their own public profile. Verification, rating and demo status are deliberately absent: `.strict()`
 * rejects them, and the database refuses them too. Empty text means "not shown". */
const subjectValues = SUBJECTS.map((s) => s.value) as [StemSubject, ...StemSubject[]];
const boardValues = EXAM_BOARDS.map((b) => b.value) as [ExamBoard, ...ExamBoard[]];
export const RATE_MIN_PENCE = 1000, RATE_MAX_PENCE = 25000;
const unique = <T,>(list: T[]) => [...new Set(list)];
/** What a tutor may change about their own public profile. Verification, rating and demo status are deliberately absent: `.strict()`
 * rejects them, and the database refuses them too. Text is cleaned by the shared rules (see text.ts); empty text means "not shown". */
export const tutorProfileInput = z.object({
  fullName: plainLine(100, 2), headline: plainLine(120), bio: plainBlock(2000), location: plainLine(80), qualifications: plainBlock(1500),
  yearsExperience: z.number().int().min(0).max(60).nullable(),
  subjects: z.array(z.enum(subjectValues)).max(subjectValues.length).overwrite(unique),
  boards: z.array(z.enum(boardValues)).max(boardValues.length).overwrite(unique),
  /** GBP pence, £10 to £250. Applies to lessons scheduled after the change; booked lessons keep their price. */
  hourlyRatePence: z.number().int().min(RATE_MIN_PENCE).max(RATE_MAX_PENCE),
  acceptingEnquiries: z.boolean(),
  /** Changing the name or the rate must be confirmed; the server refuses the change without it. */
  confirmSensitiveChange: z.boolean().optional(),
}).strict();
export type TutorProfileInput = z.input<typeof tutorProfileInput>;
/** Where the circle sits on the full photo: its centre (0 to 1 across and down the image) and the zoom (1 = the circle just fits the shorter side). */
export const avatarFrame = z.object({ zoom: z.number().min(1).max(4), cx: z.number().min(0).max(1), cy: z.number().min(0).max(1) }).strict();
export type AvatarFrame = z.infer<typeof avatarFrame>;
/** The tutor's own view: the editable fields plus read-only facts (verification). */
export type OwnTutorProfile = {
  fullName: string; avatarUrl: string | null; headline: string | null; bio: string | null; location: string | null; qualifications: string | null;
  yearsExperience: number | null; subjects: StemSubject[]; boards: ExamBoard[]; hourlyRatePence: number; verified: boolean; acceptingEnquiries: boolean;
  /** The full, uncropped photo (private; a short-lived link) and how it is framed, so the framing can be adjusted later. */
  avatarOriginalUrl: string | null; avatarFrame: AvatarFrame | null;
};
export const AVATAR_TYPES = ["image/webp", "image/jpeg", "image/png"] as const;
export const AVATAR_MAX_BYTES = 512 * 1024;
export const AVATAR_ORIGINAL_MAX_BYTES = 3 * 1024 * 1024;
