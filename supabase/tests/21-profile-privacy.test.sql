-- Who can read whose profile, and which columns. Contact details (email) and billing ids are private to the account holder; strangers see nothing;
-- counterparts and approved tutors show only their name and photo.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

insert into auth.users(id,email,raw_user_meta_data) values
 ('aaa21000-0000-4000-8000-000000000001','priv-student@test.local','{"role":"student","full_name":"Student"}'),
 ('bbb21000-0000-4000-8000-000000000002','priv-tutor@test.local','{"role":"tutor","full_name":"Booked Tutor"}'),
 ('ccc21000-0000-4000-8000-000000000003','priv-stranger@test.local','{"role":"student","full_name":"Stranger"}'),
 ('ddd21000-0000-4000-8000-000000000004','priv-approved@test.local','{"role":"tutor","full_name":"Approved Tutor"}'),
 ('eee21000-0000-4000-8000-000000000005','priv-admin@test.local','{"role":"student","full_name":"Admin"}'),
 ('fff21000-0000-4000-8000-000000000006','priv-other-tutor@test.local','{"role":"tutor","full_name":"Other Tutor"}');
update public.profiles set role = 'admin' where id = 'eee21000-0000-4000-8000-000000000005';
insert into public.tutor_profiles(id,hourly_rate,dbs_verified) values
 ('bbb21000-0000-4000-8000-000000000002',3500,false),
 ('ddd21000-0000-4000-8000-000000000004',3500,true),
 ('fff21000-0000-4000-8000-000000000006',3500,false);
update public.profiles set stripe_customer_id = 'cus_student_secret' where id = 'aaa21000-0000-4000-8000-000000000001';
insert into public.bookings(id,student_id,tutor_id,start_time,end_time,amount_gbp_pence) values
 ('c1000000-0000-4000-8000-000000000001','aaa21000-0000-4000-8000-000000000001','bbb21000-0000-4000-8000-000000000002',now()+interval '1 day',now()+interval '1 day 1 hour',3500);

-- A stranger
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"ccc21000-0000-4000-8000-000000000003","role":"authenticated"}',true);
select is((select count(*)::int from public.profiles where id = 'aaa21000-0000-4000-8000-000000000001'),0,'a stranger cannot read a student''s profile row');
select is((select count(*)::int from public.profiles where id = 'bbb21000-0000-4000-8000-000000000002'),0,'a stranger cannot read a tutor they have no relationship with (not yet approved)');
select is((select count(*)::int from public.profiles where id = 'ddd21000-0000-4000-8000-000000000004'),1,'an approved tutor is visible to any signed-in user (they are listed publicly)');
select throws_ok($$select email from public.profiles where id = 'ddd21000-0000-4000-8000-000000000004'$$,'42501',null,'but their email is not readable');
select throws_ok($$select stripe_customer_id from public.profiles$$,'42501',null,'billing ids are not readable through the table');
select throws_ok($$select * from public.profiles$$,'42501',null,'select * on profiles is refused (private columns)');
select is((select count(*)::int from public.profiles where id in ('aaa21000-0000-4000-8000-000000000001','bbb21000-0000-4000-8000-000000000002','ccc21000-0000-4000-8000-000000000003','ddd21000-0000-4000-8000-000000000004','eee21000-0000-4000-8000-000000000005','fff21000-0000-4000-8000-000000000006')),2,'a stranger sees only themselves and the approved tutor');

-- The student
select set_config('request.jwt.claims','{"sub":"aaa21000-0000-4000-8000-000000000001","role":"authenticated"}',true);
select is((select full_name from public.profiles where id = 'bbb21000-0000-4000-8000-000000000002'),'Booked Tutor','a student sees the name of the tutor they have a lesson with');
select throws_ok($$select email from public.profiles where id = 'bbb21000-0000-4000-8000-000000000002'$$,'42501',null,'but not their email');
select is((select email from public.my_profile),'priv-student@test.local','a student reads their own email through my_profile');
select is((select stripe_customer_id from public.my_profile),'cus_student_secret','and their own billing id');
select is((select count(*)::int from public.my_profile),1,'my_profile is exactly one row');
select is((select count(*)::int from public.admin_profile_emails),0,'a student gets nothing from the admin email view');

-- The booked tutor
select set_config('request.jwt.claims','{"sub":"bbb21000-0000-4000-8000-000000000002","role":"authenticated"}',true);
select is((select full_name from public.profiles where id = 'aaa21000-0000-4000-8000-000000000001'),'Student','a tutor sees the name of a student they teach');
select throws_ok($$select email from public.profiles where id = 'aaa21000-0000-4000-8000-000000000001'$$,'42501',null,'but not their email');
select is((select email from public.invoice_student_v1('c1000000-0000-4000-8000-000000000001')),'priv-student@test.local','the booked tutor gets the student''s details only through the invoicing function');

-- Another tutor cannot use that function for a booking that is not theirs
select set_config('request.jwt.claims','{"sub":"fff21000-0000-4000-8000-000000000006","role":"authenticated"}',true);
select is((select count(*)::int from public.invoice_student_v1('c1000000-0000-4000-8000-000000000001')),0,'another tutor gets nothing for someone else''s booking');

-- The admin
select set_config('request.jwt.claims','{"sub":"eee21000-0000-4000-8000-000000000005","role":"authenticated"}',true);
select is((select count(*)::int from public.profiles where id in ('aaa21000-0000-4000-8000-000000000001','bbb21000-0000-4000-8000-000000000002','ccc21000-0000-4000-8000-000000000003','ddd21000-0000-4000-8000-000000000004','eee21000-0000-4000-8000-000000000005','fff21000-0000-4000-8000-000000000006')),6,'an admin sees every profile row');
select is((select email from public.admin_profile_emails where id = 'bbb21000-0000-4000-8000-000000000002'),'priv-tutor@test.local','and reads emails through the admin view');

-- A visitor
reset role;
set local role anon;
select throws_ok($$select email from public.profiles$$,'42501',null,'a visitor cannot read emails even of approved tutors');

select * from finish();
rollback;
