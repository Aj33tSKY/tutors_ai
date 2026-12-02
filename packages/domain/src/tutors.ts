import type { SupabaseClient } from "@supabase/supabase-js";
import type { Identity } from "../../contracts/src/index";
import type { ExamBoard, StemSubject } from "../../contracts/src/models";
import { AVATAR_MAX_BYTES, AVATAR_ORIGINAL_MAX_BYTES, AVATAR_TYPES, avatarFrame, tutorProfileInput, type AvatarFrame, type LessonRequestResult, type OwnTutorProfile, type PublicTutor, type TutorCatalogue, type TutorQuery } from "../../contracts/src/tutors";
import { AppError } from "./errors";
import { databaseResult, requireRole } from "./portal";

type Row = { id: string; headline: string | null; bio: string | null; subjects: StemSubject[]; boards: ExamBoard[]; hourly_rate: number; years_experience: number | null; location: string | null; qualifications: string | null; accepting_enquiries: boolean;
  profiles: { full_name: string; avatar_url: string | null } | { full_name: string; avatar_url: string | null }[] | null };
const columns = "id, headline, bio, subjects, boards, hourly_rate, years_experience, location, qualifications, accepting_enquiries, profiles!tutor_profiles_id_fkey(full_name, avatar_url)";
const toTutor = (row: Row, days: number[]): PublicTutor => {
  const profile = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
  return { id: row.id, fullName: profile?.full_name ?? "Tutor", avatarUrl: profile?.avatar_url ?? null, headline: row.headline, bio: row.bio, subjects: row.subjects, boards: row.boards,
    hourlyRatePence: row.hourly_rate, yearsExperience: row.years_experience, availableDays: days, location: row.location, qualifications: row.qualifications, acceptingEnquiries: row.accepting_enquiries };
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
  // A tutor who is not taking enquiries offers no times (the database refuses new requests for them as well).
  const open = await client.from("tutor_profiles").select("accepting_enquiries").eq("id", tutorId).maybeSingle<{ accepting_enquiries: boolean }>();
  databaseResult(open.error);
  if (open.data && !open.data.accepting_enquiries) return [];
  const result = await client.rpc("tutor_open_slots_v1", { p_tutor: tutorId });
  databaseResult(result.error);
  return (result.data ?? []) as string[];
}
const requestFailures: Record<string, [number, string, string]> = {
  slot_unavailable: [409, "slot_unavailable", "That slot is no longer available. Please choose another."],
  subject_unavailable: [409, "subject_unavailable", "That subject or exam board is no longer offered by this tutor."],
  not_accepting_enquiries: [409, "not_accepting_enquiries", "This tutor isn't accepting enquiries right now."],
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

const ORIGINALS = "avatar-originals", PUBLIC = "avatars";
type OwnRow = { headline: string | null; bio: string | null; location: string | null; qualifications: string | null; years_experience: number | null; subjects: StemSubject[]; boards: ExamBoard[];
  hourly_rate: number; dbs_verified: boolean | null; avatar_frame: AvatarFrame | null; accepting_enquiries: boolean };
/** The signed-in tutor's own profile, including whether the platform has verified them (read-only for them). */
export async function ownTutorProfile(client: SupabaseClient, identity: Identity): Promise<OwnTutorProfile> {
  requireRole(identity, ["tutor"]);
  const result = await client.from("tutor_profiles").select("headline, bio, location, qualifications, years_experience, subjects, boards, hourly_rate, dbs_verified, avatar_frame, accepting_enquiries").eq("id", identity.id).maybeSingle<OwnRow>();
  databaseResult(result.error);
  const profile = await client.from("profiles").select("full_name, avatar_url").eq("id", identity.id).maybeSingle<{ full_name: string; avatar_url: string | null }>();
  databaseResult(profile.error);
  // The full photo is private: hand back a short-lived link only to its owner.
  let avatarOriginalUrl: string | null = null;
  const newest = await client.storage.from(ORIGINALS).list(identity.id, { limit: 1, sortBy: { column: "created_at", order: "desc" } });
  const original = newest.data?.[0];
  if (original) avatarOriginalUrl = (await client.storage.from(ORIGINALS).createSignedUrl(`${identity.id}/${original.name}`, 3600)).data?.signedUrl ?? null;
  const row = result.data;
  return { fullName: profile.data?.full_name ?? identity.profile.full_name, avatarUrl: profile.data?.avatar_url ?? null, headline: row?.headline ?? null, bio: row?.bio ?? null,
    location: row?.location ?? null, qualifications: row?.qualifications ?? null, yearsExperience: row?.years_experience ?? null, subjects: row?.subjects ?? [], boards: row?.boards ?? [],
    hourlyRatePence: row?.hourly_rate ?? 3500, verified: Boolean(row?.dbs_verified), acceptingEnquiries: row?.accepting_enquiries ?? true, avatarOriginalUrl, avatarFrame: row?.avatar_frame ?? null };
}
export async function saveTutorProfile(client: SupabaseClient, identity: Identity, body: unknown): Promise<OwnTutorProfile> {
  requireRole(identity, ["tutor"]);
  const input = tutorProfileInput.parse(body);
  const current = await client.from("tutor_profiles").select("hourly_rate").eq("id", identity.id).maybeSingle<{ hourly_rate: number }>();
  databaseResult(current.error);
  const named = await client.from("profiles").select("full_name").eq("id", identity.id).maybeSingle<{ full_name: string }>();
  databaseResult(named.error);
  const nameChanged = input.fullName !== (named.data?.full_name ?? identity.profile.full_name);
  // A first save sets the rate for the first time; only changing an existing rate (or the name) needs the extra confirmation.
  const rateChanged = Boolean(current.data) && input.hourlyRatePence !== current.data!.hourly_rate;
  if ((nameChanged || rateChanged) && input.confirmSensitiveChange !== true)
    throw new AppError(409, "confirmation_required", "Changing your name or hourly rate needs confirming.");
  // Only these columns are ever written: verification, rating and demo status are not among them.
  const fields = { headline: input.headline || null, bio: input.bio || null, location: input.location || null, qualifications: input.qualifications || null,
    years_experience: input.yearsExperience, subjects: input.subjects, boards: input.boards, hourly_rate: input.hourlyRatePence, accepting_enquiries: input.acceptingEnquiries };
  const written = current.data
    ? await client.from("tutor_profiles").update(fields).eq("id", identity.id)
    : await client.from("tutor_profiles").insert({ id: identity.id, ...fields });
  databaseResult(written.error);
  if (nameChanged) databaseResult((await client.from("profiles").update({ full_name: input.fullName }).eq("id", identity.id)).error);
  return ownTutorProfile(client, identity);
}

export type ImageInfo = { type: (typeof AVATAR_TYPES)[number]; width: number; height: number };
/** What a file really is, read from its own bytes (not from what the browser claimed), with its pixel size. Null for anything else. */
export function inspectImage(bytes: Uint8Array): ImageInfo | null {
  const at = (offset: number, text: string) => [...text].every((char, i) => bytes[offset + i] === char.charCodeAt(0));
  const u16 = (o: number) => (bytes[o] << 8) | bytes[o + 1], le16 = (o: number) => bytes[o] | (bytes[o + 1] << 8), le24 = (o: number) => bytes[o] | (bytes[o + 1] << 8) | (bytes[o + 2] << 16);
  if (bytes.length > 30 && bytes[0] === 0x89 && at(1, "PNG") && at(12, "IHDR")) return { type: "image/png", width: (u16(16) << 16) | u16(18), height: (u16(20) << 16) | u16(22) };
  if (bytes.length > 32 && at(0, "RIFF") && at(8, "WEBP")) {
    if (at(12, "VP8 ")) return { type: "image/webp", width: le16(26) & 0x3fff, height: le16(28) & 0x3fff };
    if (at(12, "VP8L")) return { type: "image/webp", width: 1 + (((bytes[22] & 0x3f) << 8) | bytes[21]), height: 1 + (((bytes[24] & 0xf) << 10) | (bytes[23] << 2) | ((bytes[22] & 0xc0) >> 6)) };
    if (at(12, "VP8X")) return { type: "image/webp", width: 1 + le24(24), height: 1 + le24(27) };
    return null;
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    for (let i = 2; i + 9 < bytes.length;) {
      if (bytes[i] !== 0xff) return null;
      const marker = bytes[i + 1];
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { type: "image/jpeg", width: u16(i + 7), height: u16(i + 5) };
      if (marker === 0xd9 || marker === 0xda) return null;
      i += 2 + u16(i + 2);
    }
  }
  return null;
}
/** Drops the metadata segments of a JPEG (EXIF, with any location, and comments) and keeps the picture. Other formats are returned as they are. */
export function stripJpegMetadata(bytes: Uint8Array): Uint8Array {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return bytes;
  const parts: Uint8Array[] = [bytes.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= bytes.length && bytes[i] === 0xff) {
    const marker = bytes[i + 1];
    if (marker === 0xda) break;
    const size = 2 + ((bytes[i + 2] << 8) | bytes[i + 3]);
    if (!(marker === 0xe1 || marker === 0xed || marker === 0xfe || (marker >= 0xe2 && marker <= 0xef))) parts.push(bytes.subarray(i, i + size));
    i += size;
  }
  parts.push(bytes.subarray(i));
  const out = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) { out.set(part, offset); offset += part.length; }
  return out;
}
const extension = { "image/webp": "webp", "image/png": "png", "image/jpeg": "jpg" } as const;
function checkImage(bytes: Uint8Array, limits: { maxBytes: number; minSide: number; maxSide: number; square: boolean }, what: string): ImageInfo {
  if (bytes.byteLength === 0) throw new AppError(400, "invalid_image", `No ${what} was sent`);
  if (bytes.byteLength > limits.maxBytes) throw new AppError(413, "image_too_large", `That ${what} is too large`);
  const info = inspectImage(bytes);
  if (!info) throw new AppError(415, "unsupported_image", "Use a WebP, JPEG or PNG image");
  if (info.width < limits.minSide || info.height < limits.minSide || info.width > limits.maxSide || info.height > limits.maxSide) throw new AppError(400, "invalid_image", `The ${what} must be between ${limits.minSide} and ${limits.maxSide} pixels on each side`);
  if (limits.square && info.width !== info.height) throw new AppError(400, "invalid_image", `The ${what} must be square`);
  return info;
}
async function replaceFolder(client: SupabaseClient, bucket: string, identity: Identity, keep: string) {
  const older = await client.storage.from(bucket).list(identity.id);
  const stale = (older.data ?? []).map((file) => `${identity.id}/${file.name}`).filter((name) => name !== keep);
  if (stale.length) await client.storage.from(bucket).remove(stale).catch(() => undefined);
}
/** Saves a profile photo for the signed-in tutor: the circle-crop that is shown everywhere (public, square, small) and, optionally, the full photo
 * (private, only visible to its owner) with the frame, so the framing can be adjusted later without uploading again. Types and sizes are checked from
 * the bytes; JPEG metadata is removed; older files are deleted. */
export async function saveTutorAvatar(client: SupabaseClient, identity: Identity, input: { cropped: Uint8Array; original?: Uint8Array; frame?: unknown }): Promise<{ avatarUrl: string }> {
  requireRole(identity, ["tutor"]);
  const frame = input.frame === undefined ? undefined : avatarFrame.parse(input.frame);
  const cropped = stripJpegMetadata(input.cropped);
  const croppedInfo = checkImage(cropped, { maxBytes: AVATAR_MAX_BYTES, minSide: 128, maxSide: 1024, square: true }, "photo");
  const original = input.original ? stripJpegMetadata(input.original) : undefined;
  const originalInfo = original ? checkImage(original, { maxBytes: AVATAR_ORIGINAL_MAX_BYTES, minSide: 128, maxSide: 8000, square: false }, "full photo") : undefined;
  const name = crypto.randomUUID();
  const path = `${identity.id}/${name}.${extension[croppedInfo.type]}`;
  const upload = await client.storage.from(PUBLIC).upload(path, cropped, { contentType: croppedInfo.type, upsert: false, cacheControl: "31536000" });
  if (upload.error) throw new AppError(503, "upload_failed", "Could not upload the photo; please try again");
  let originalPath: string | null = null;
  const undo = async () => { await client.storage.from(PUBLIC).remove([path]).catch(() => undefined); if (originalPath) await client.storage.from(ORIGINALS).remove([originalPath]).catch(() => undefined); };
  if (original && originalInfo) {
    originalPath = `${identity.id}/${name}.${extension[originalInfo.type]}`;
    const kept = await client.storage.from(ORIGINALS).upload(originalPath, original, { contentType: originalInfo.type, upsert: false });
    if (kept.error) { originalPath = null; await undo(); throw new AppError(503, "upload_failed", "Could not upload the photo; please try again"); }
  }
  const url = client.storage.from(PUBLIC).getPublicUrl(path).data.publicUrl;
  // The tutor row may not exist before a first save; create it with the platform default rate, then record the frame.
  const row = await client.from("tutor_profiles").upsert({ id: identity.id, hourly_rate: 3500, subjects: [], boards: [] }, { onConflict: "id", ignoreDuplicates: true });
  if (row.error) { await undo(); databaseResult(row.error); }
  if (frame) { const saved = await client.from("tutor_profiles").update({ avatar_frame: frame }).eq("id", identity.id); if (saved.error) { await undo(); databaseResult(saved.error); } }
  const updated = await client.from("profiles").update({ avatar_url: url }).eq("id", identity.id);
  if (updated.error) { await undo(); databaseResult(updated.error); }
  await replaceFolder(client, PUBLIC, identity, path);
  if (originalPath) await replaceFolder(client, ORIGINALS, identity, originalPath);
  return { avatarUrl: url };
}
