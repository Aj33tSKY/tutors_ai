import { z } from "zod";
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
const clean = (value: string) => value.trim() || null;
/** The shape of the request, as the API document describes it. */
export const tutorProfileShape = z.object({
  headline: z.string().max(200), bio: z.string().max(3000), location: z.string().max(200), qualifications: z.string().max(3000),
  yearsExperience: z.number().int().min(0).max(60).nullable(),
  subjects: z.array(z.enum(subjectValues)).max(subjectValues.length), boards: z.array(z.enum(boardValues)).max(boardValues.length),
}).strict();
/** What the server accepts: the shape, then text trimmed (empty means "not shown"), limits applied to the trimmed text, and duplicates removed. */
export const tutorProfileInput = tutorProfileShape.transform((input, context) => {
  const limits = { headline: 120, bio: 2000, location: 80, qualifications: 1500 } as const;
  for (const [field, max] of Object.entries(limits) as [keyof typeof limits, number][])
    if (input[field].trim().length > max) context.addIssue({ code: "custom", path: [field], message: `At most ${max} characters` });
  return { headline: clean(input.headline), bio: clean(input.bio), location: clean(input.location), qualifications: clean(input.qualifications),
    yearsExperience: input.yearsExperience, subjects: [...new Set(input.subjects)], boards: [...new Set(input.boards)] };
});
export type TutorProfileInput = z.input<typeof tutorProfileInput>;
/** The tutor's own view: the editable fields plus read-only facts (verification, name, rate). */
export type OwnTutorProfile = {
  fullName: string; avatarUrl: string | null; headline: string | null; bio: string | null; location: string | null; qualifications: string | null;
  yearsExperience: number | null; subjects: StemSubject[]; boards: ExamBoard[]; hourlyRatePence: number; verified: boolean;
};
export const AVATAR_TYPES = ["image/webp", "image/jpeg", "image/png"] as const;
export const AVATAR_MAX_BYTES = 512 * 1024;
