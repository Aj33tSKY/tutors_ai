-- Tutors edit their own public profile: a general location, qualifications, and a profile photo.
-- Verification (dbs_verified), rating and demo status stay platform-managed: private.protect_tutor_trust_fields
-- (20261015201611) already rejects any change to them by anyone who is not an admin, so nothing here widens that.

alter table public.tutor_profiles add column if not exists location text;
alter table public.tutor_profiles add column if not exists qualifications text;
alter table public.tutor_profiles drop constraint if exists tutor_profiles_location_length;
alter table public.tutor_profiles add constraint tutor_profiles_location_length check (location is null or char_length(location) <= 80);
alter table public.tutor_profiles drop constraint if exists tutor_profiles_qualifications_length;
alter table public.tutor_profiles add constraint tutor_profiles_qualifications_length check (qualifications is null or char_length(qualifications) <= 1500);
alter table public.tutor_profiles drop constraint if exists tutor_profiles_headline_length;
alter table public.tutor_profiles add constraint tutor_profiles_headline_length check (headline is null or char_length(headline) <= 120);
alter table public.tutor_profiles drop constraint if exists tutor_profiles_bio_length;
alter table public.tutor_profiles add constraint tutor_profiles_bio_length check (bio is null or char_length(bio) <= 2000);
alter table public.tutor_profiles drop constraint if exists tutor_profiles_experience_range;
alter table public.tutor_profiles add constraint tutor_profiles_experience_range check (years_experience is null or years_experience between 0 and 60);

-- Profile photos: a public bucket (the pictures are shown on public tutor pages), written only by the tutor into their own folder.
-- The browser sends an already-cropped 512 px image; the bucket still refuses anything over 512 KB or that is not webp/jpeg/png.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 524288, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "tutors read their own avatar folder" on storage.objects for select to authenticated
using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "tutors upload their own avatar" on storage.objects for insert to authenticated
with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text and (select private.app_current_role()) = 'tutor');
create policy "tutors replace their own avatar" on storage.objects for update to authenticated
using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text and (select private.app_current_role()) = 'tutor')
with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "tutors delete their own avatar" on storage.objects for delete to authenticated
using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
