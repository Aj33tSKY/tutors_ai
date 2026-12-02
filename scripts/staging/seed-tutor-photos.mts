// Gives the seeded demo tutors on STAGING a profile photo, using the mock images beside this script. Safe to run repeatedly.
// Refuses to touch any project other than staging. Needs the `avatars` storage bucket, which the tutor-profile-editor migration creates, so
// run it after that migration has been deployed to staging. Without --apply it only reports what it would do.
//
// Usage: npx tsx scripts/staging/seed-tutor-photos.mts [--apply]
import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import pg from "pg";
import { createClient } from "@supabase/supabase-js";
import { MOCK_TUTORS_RAW } from "../../supabase/seed-data.mjs";

const STAGING_REF = "khxcdmtppyzslxjecbgq";
const apply = process.argv.includes("--apply");
const env = Object.fromEntries(readFileSync(".env.local", "utf8").split("\n").filter((l) => l.includes("=") && !l.startsWith("#"))
  .map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).trim().replace(/^"|"$/g, "")]; }));
if (!env.NEXT_PUBLIC_SUPABASE_URL?.includes(STAGING_REF) || !env.TUTORS_DEV_DATABASE_URL?.includes(STAGING_REF)) throw new Error("Refusing to run: .env.local does not point at the staging project.");

const dir = new URL("./mock-photos/", import.meta.url).pathname;
const photos = new Map(readdirSync(dir).filter((f) => f.endsWith(".jpg")).map((f) => [basename(f, ".jpg"), join(dir, f)]));
const db = new pg.Client({ connectionString: env.TUTORS_DEV_DATABASE_URL });
await db.connect();
const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
const bucket = await admin.storage.getBucket("avatars");
if (apply && bucket.error) throw new Error("The `avatars` bucket does not exist on staging yet: deploy the tutor-profile-editor migration first.");

for (const tutor of MOCK_TUTORS_RAW) {
  const email = `${tutor.id.replace(/-/g, ".")}@demo.kindling.app`;   // same rule as supabase/seed.mjs
  const found = await db.query("select id from auth.users where email = $1", [email]);
  const file = photos.get(tutor.id);
  if (!found.rows[0]) { console.log(`${tutor.name}: not on staging, skipped`); continue; }
  if (!file) { console.log(`${tutor.name}: no mock photo (initial-letter fallback stays)`); continue; }
  if (!apply) { console.log(`${tutor.name}: would set photo ${basename(file)}`); continue; }
  const id = found.rows[0].id as string;
  const path = `${id}/${crypto.randomUUID()}.jpg`;
  const up = await admin.storage.from("avatars").upload(path, readFileSync(file), { contentType: "image/jpeg", cacheControl: "31536000" });
  if (up.error) throw up.error;
  const url = admin.storage.from("avatars").getPublicUrl(path).data.publicUrl;
  await db.query("update public.profiles set avatar_url = $1 where id = $2", [url, id]);
  const older = await admin.storage.from("avatars").list(id);
  const stale = (older.data ?? []).map((f) => `${id}/${f.name}`).filter((n) => n !== path);
  if (stale.length) await admin.storage.from("avatars").remove(stale);
  console.log(`${tutor.name}: photo set`);
}
await db.end();
