begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

insert into auth.users (id, email, raw_user_meta_data) values
  ('bbbbbbbb-0000-0000-0000-000000000181', 'tutor-a@test.local', '{"role":"tutor","full_name":"Tutor A"}'),
  ('bbbbbbbb-0000-0000-0000-000000000182', 'tutor-b@test.local', '{"role":"tutor","full_name":"Tutor B"}');
insert into public.tutor_profiles (id, hourly_rate) values ('bbbbbbbb-0000-0000-0000-000000000181', 3500), ('bbbbbbbb-0000-0000-0000-000000000182', 3500);

create or replace function pg_temp.act_as(user_id uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', user_id::text, 'role', 'authenticated')::text, true);
end;
$$;

select ok((select public from storage.buckets where id = 'avatars'), 'the avatar bucket is public (the photos appear on public pages)');
select is((select file_size_limit from storage.buckets where id = 'avatars'), 524288::bigint, 'the bucket enforces the 512 KB limit');
select ok((select not ('image/svg+xml' = any(allowed_mime_types)) from storage.buckets where id = 'avatars'), 'scriptable SVG is not accepted');

select ok((select not public from storage.buckets where id = 'avatar-originals'), 'the full-photo bucket is private');
select is((select file_size_limit from storage.buckets where id = 'avatar-originals'), 3145728::bigint, 'the full-photo bucket enforces 3 MB');

select pg_temp.act_as('bbbbbbbb-0000-0000-0000-000000000181');
update public.tutor_profiles set avatar_frame = '{"zoom":1.5,"cx":0.4,"cy":0.5}' where id = 'bbbbbbbb-0000-0000-0000-000000000181';
select is((select avatar_frame->>'zoom' from public.tutor_profiles where id = 'bbbbbbbb-0000-0000-0000-000000000181'), '1.5', 'a tutor can record how their photo is framed');
select throws_ok(
  $$update public.tutor_profiles set avatar_frame = '{"zoom":9,"cx":0.4,"cy":0.5}' where id = 'bbbbbbbb-0000-0000-0000-000000000181'$$,
  '23514', null, 'the frame must stay within range'
);
update public.tutor_profiles set location = 'Leeds, UK', qualifications = 'BSc Physics', bio = 'Hello' where id = 'bbbbbbbb-0000-0000-0000-000000000181';
select is((select location from public.tutor_profiles where id = 'bbbbbbbb-0000-0000-0000-000000000181'), 'Leeds, UK', 'a tutor can edit their own location');
select throws_ok(
  $$update public.tutor_profiles set location = repeat('x', 81) where id = 'bbbbbbbb-0000-0000-0000-000000000181'$$,
  '23514', null, 'the location has a length limit'
);
select throws_ok(
  $$update public.tutor_profiles set dbs_verified = true where id = 'bbbbbbbb-0000-0000-0000-000000000181'$$,
  'P0001', 'Tutor trust fields are managed by the platform', 'editing a profile still cannot verify it'
);
select lives_ok(
  $$insert into storage.objects (bucket_id, name, owner, metadata) values ('avatars', 'bbbbbbbb-0000-0000-0000-000000000181/a.webp', 'bbbbbbbb-0000-0000-0000-000000000181', '{"mimetype":"image/webp"}')$$,
  'a tutor can store a photo in their own folder'
);
select throws_ok(
  $$insert into storage.objects (bucket_id, name, owner, metadata) values ('avatars', 'bbbbbbbb-0000-0000-0000-000000000182/a.webp', 'bbbbbbbb-0000-0000-0000-000000000181', '{"mimetype":"image/webp"}')$$,
  '42501', null, 'a tutor cannot write into someone else''s folder'
);
select pg_temp.act_as('bbbbbbbb-0000-0000-0000-000000000182');
select is((select count(*)::int from public.tutor_profiles where id = 'bbbbbbbb-0000-0000-0000-000000000181' and location is not null), 0, 'an unverified tutor profile is not readable by another tutor');
select is((select count(*)::int from storage.objects where bucket_id = 'avatars' and name like 'bbbbbbbb-0000-0000-0000-000000000181/%'), 0, 'another tutor cannot list this tutor''s photo folder');
select pg_temp.act_as('bbbbbbbb-0000-0000-0000-000000000181');
insert into storage.objects (bucket_id, name, owner, metadata) values ('avatar-originals', 'bbbbbbbb-0000-0000-0000-000000000181/full.webp', 'bbbbbbbb-0000-0000-0000-000000000181', '{"mimetype":"image/webp"}');
select pg_temp.act_as('bbbbbbbb-0000-0000-0000-000000000182');
select is((select count(*)::int from storage.objects where bucket_id = 'avatar-originals'), 0, 'another tutor cannot see a full photo');

select * from finish();
rollback;
