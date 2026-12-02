import type { SupabaseClient } from "@supabase/supabase-js";
import type { Identity } from "../../contracts/src/index";
import type { ExamBoard, StemSubject } from "../../contracts/src/models";
import { AVATAR_MAX_BYTES, AVATAR_TYPES, tutorProfileInput, type LessonRequestResult, type OwnTutorProfile, type PublicTutor, type TutorCatalogue, type TutorQuery } from "../../contracts/src/tutors";
import { AppError } from "./errors";
import { databaseResult, requireRole } from "./portal";

type Row = { id: string; headline: string | null; bio: string | null; subjects: StemSubject[]; boards: ExamBoard[]; hourly_rate: number; years_experience: number | null; location: string | null; qualifications: string | null;
  profiles: { full_name: string; avatar_url: string | null } | { full_name: string; avatar_url: string | null }[] | null };
const columns = "id, headline, bio, subjects, boards, hourly_rate, years_experience, location, qualifications, profiles!tutor_profiles_id_fkey(full_name, avatar_url)";
const toTutor = (row: Row, days: number[]): PublicTutor => {
  const profile = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
  return { id: row.id, fullName: profile?.full_name ?? "Tutor", avatarUrl: profile?.avatar_url ?? null, headline: row.headline, bio: row.bio, subjects: row.subjects, boards: row.boards,
    hourlyRatePence: row.hourly_rate, yearsExperience: row.years_experience, availableDays: days, location: row.location, qualifications: row.qualifications };
};

/** The approved, non-demo catalogue. The anonymous RLS role enforces who is public; this only filters. */
export async function publicTutors(client: SupabaseClient, query: TutorQuery = {}): Promise<TutorCatalogue> {
  const result = await client.from("tutor_profiles").select(columns).eq("dbs_verified", true).eq("is_demo", false).order("hourly_rate", { ascending: true }).order("id").limit(200).returns<Row[]>();
  databaseResult(result.error);
  const rows = result.data ?? [];
  const slots = rows.length ? await client.from("availability").select("tutor_id, day_of_week").in("tutor_id", rows.map((row) => row.id)) : { data: [], error: null };
  databaseResult(slots.error);
  const days = new Map<string, number[]>();
  for (const slot of slots.data ?? []) { const list = days.get(slot.tutor_id) ?? []; if (!list.includes(slot.day_of_week)) list.push(slot.day_of_week); days.set(slot.tutor_id, list); }
  const tutors = rows.map((row) => toTutor(row, (days.get(row.id) ?? []).sort()))
    .filter((tutor) => (!query.subject || tutor.subjects.includes(query.subject)) && (!query.board || tutor.boards.includes(query.board))
      && (!query.maxPrice || tutor.hourlyRatePence <= query.maxPrice * 100) && (query.day === undefined || tutor.availableDays.includes(query.day)));
  return { tutors, total: tutors.length, approved: rows.length };
}
export async function publicTutor(client: SupabaseClient, id: string): Promise<PublicTutor> {
  const result = await client.from("tutor_profiles").select(columns).eq("id", id).eq("dbs_verified", true).eq("is_demo", false).maybeSingle<Row>();
  databaseResult(result.error);
  if (!result.data) throw new AppError(404, "not_found", "Tutor not found");
  const slots = await client.from("availability").select("day_of_week").eq("tutor_id", id);
  databaseResult(slots.error);
  return toTutor(result.data, [...new Set((slots.data ?? []).map((slot) => slot.day_of_week as number))].sort());
}
export async function openSlots(client: SupabaseClient, tutorId: string): Promise<string[]> {
  const result = await client.rpc("tutor_open_slots_v1", { p_tutor: tutorId });
  databaseResult(result.error);
  return (result.data ?? []) as string[];
}
const requestFailures: Record<string, [number, string, string]> = {
  slot_unavailable: [409, "slot_unavailable", "That slot is no longer available. Please choose another."],
  subject_unavailable: [409, "subject_unavailable", "That subject or exam board is no longer offered by this tutor."],
  too_many_requests: [429, "too_many_requests", "You already have several open requests with this tutor. Wait for a reply before sending more."],
};
export async function requestLesson(client: SupabaseClient, identity: Identity, tutorId: string, input: { subject: StemSubject; examBoard: ExamBoard; startTime: string }): Promise<LessonRequestResult> {
  requireRole(identity, ["student"]);
  const result = await client.rpc("request_lesson_v1", { p_tutor: tutorId, p_subject: input.subject, p_board: input.examBoard, p_start: input.startTime });
  const known = result.error && requestFailures[result.error.message];
  if (known) throw new AppError(...known);
  if (result.error?.code === "42501") throw new AppError(403, "forbidden", "Only students can request lessons");
  databaseResult(result.error);
  return result.data as LessonRequestResult;
}

/** The signed-in tutor's own profile, including whether the platform has verified them (read-only for them). */
export async function ownTutorProfile(client: SupabaseClient, identity: Identity): Promise<OwnTutorProfile> {
  requireRole(identity, ["tutor"]);
  const result = await client.from("tutor_profiles").select("headline, bio, location, qualifications, years_experience, subjects, boards, hourly_rate, dbs_verified").eq("id", identity.id)
    .maybeSingle<{ headline: string | null; bio: string | null; location: string | null; qualifications: string | null; years_experience: number | null; subjects: StemSubject[]; boards: ExamBoard[]; hourly_rate: number; dbs_verified: boolean | null }>();
  databaseResult(result.error);
  const profile = await client.from("profiles").select("full_name, avatar_url").eq("id", identity.id).maybeSingle<{ full_name: string; avatar_url: string | null }>();
  databaseResult(profile.error);
  const row = result.data;
  return { fullName: profile.data?.full_name ?? identity.profile.full_name, avatarUrl: profile.data?.avatar_url ?? null, headline: row?.headline ?? null, bio: row?.bio ?? null,
    location: row?.location ?? null, qualifications: row?.qualifications ?? null, yearsExperience: row?.years_experience ?? null, subjects: row?.subjects ?? [], boards: row?.boards ?? [],
    hourlyRatePence: row?.hourly_rate ?? 3500, verified: Boolean(row?.dbs_verified) };
}
export async function saveTutorProfile(client: SupabaseClient, identity: Identity, body: unknown): Promise<OwnTutorProfile> {
  requireRole(identity, ["tutor"]);
  const input = tutorProfileInput.parse(body);
  // A new tutor has no row until their first save; the rate is the platform default and is not editable here. Existing rows are never overwritten
  // wholesale: only the fields below are written, so verification and the rate cannot be touched.
  const existing = await client.from("tutor_profiles").select("id").eq("id", identity.id).maybeSingle();
  databaseResult(existing.error);
  const fields = { headline: input.headline, bio: input.bio, location: input.location, qualifications: input.qualifications, years_experience: input.yearsExperience, subjects: input.subjects, boards: input.boards };
  const written = existing.data
    ? await client.from("tutor_profiles").update(fields).eq("id", identity.id)
    : await client.from("tutor_profiles").insert({ id: identity.id, hourly_rate: 3500, ...fields });
  databaseResult(written.error);
  return ownTutorProfile(client, identity);
}

const sniff = (bytes: Uint8Array): (typeof AVATAR_TYPES)[number] | null => {
  const at = (offset: number, text: string) => [...text].every((char, i) => bytes[offset + i] === char.charCodeAt(0));
  if (at(0, "RIFF") && at(8, "WEBP")) return "image/webp";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes[0] === 0x89 && at(1, "PNG")) return "image/png";
  return null;
};
/** Stores an already-cropped profile photo for the signed-in tutor, points their profile at it and removes older photos. The file type is checked
 * from its bytes, not from what the browser claims. */
export async function saveTutorAvatar(client: SupabaseClient, identity: Identity, bytes: Uint8Array): Promise<{ avatarUrl: string }> {
  requireRole(identity, ["tutor"]);
  if (bytes.byteLength === 0) throw new AppError(400, "invalid_image", "No image was sent");
  if (bytes.byteLength > AVATAR_MAX_BYTES) throw new AppError(413, "image_too_large", "That photo is too large; choose a smaller crop");
  const type = sniff(bytes);
  if (!type) throw new AppError(415, "unsupported_image", "Use a WebP, JPEG or PNG image");
  const path = `${identity.id}/${crypto.randomUUID()}.${type === "image/webp" ? "webp" : type === "image/png" ? "png" : "jpg"}`;
  const upload = await client.storage.from("avatars").upload(path, bytes, { contentType: type, upsert: false, cacheControl: "31536000" });
  if (upload.error) throw new AppError(503, "upload_failed", "Could not upload the photo; please try again");
  const url = client.storage.from("avatars").getPublicUrl(path).data.publicUrl;
  const updated = await client.from("profiles").update({ avatar_url: url }).eq("id", identity.id);
  if (updated.error) { await client.storage.from("avatars").remove([path]).catch(() => undefined); databaseResult(updated.error); }
  const older = await client.storage.from("avatars").list(identity.id);
  const stale = (older.data ?? []).map((file) => `${identity.id}/${file.name}`).filter((name) => name !== path);
  if (stale.length) await client.storage.from("avatars").remove(stale).catch(() => undefined);
  return { avatarUrl: url };
}
