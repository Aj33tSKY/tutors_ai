-- Status, price, billing and trust changes are recorded in an append-only trail that nobody can alter and clients cannot read; admins read one object's
-- history through a checked function.
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

insert into auth.users(id,email,raw_user_meta_data) values
 ('aaa22000-0000-4000-8000-000000000001','audit-student@test.local','{"role":"student","full_name":"Student"}'),
 ('bbb22000-0000-4000-8000-000000000002','audit-tutor@test.local','{"role":"tutor","full_name":"Tutor"}'),
 ('eee22000-0000-4000-8000-000000000005','audit-admin@test.local','{"role":"student","full_name":"Admin"}');
update public.profiles set role = 'admin' where id = 'eee22000-0000-4000-8000-000000000005';
insert into public.tutor_profiles(id,hourly_rate) values('bbb22000-0000-4000-8000-000000000002',3500);
insert into public.bookings(id,student_id,tutor_id,start_time,end_time,amount_gbp_pence,accepted_at,accepted_via) values
 ('c2200000-0000-4000-8000-000000000001','aaa22000-0000-4000-8000-000000000001','bbb22000-0000-4000-8000-000000000002',now()-interval '5 minutes',now()+interval '55 minutes',3500,now(),'legacy');

select is((select count(*)::int from private.audit_events where object_type='bookings' and object_id='c2200000-0000-4000-8000-000000000001' and action='insert'),1,'creating a lesson is recorded');

-- The tutor starts and completes the lesson through the platform functions.
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"bbb22000-0000-4000-8000-000000000002","role":"authenticated"}',true);
select public.start_booking_lesson('c2200000-0000-4000-8000-000000000001');
-- Completing needs both people to have joined and the lesson to have run for a while (see test 23).
reset role;
select set_config('request.jwt.claims','',true);
insert into public.lesson_attendance(booking_id,participant_id) values ('c2200000-0000-4000-8000-000000000001','aaa22000-0000-4000-8000-000000000001'),('c2200000-0000-4000-8000-000000000001','bbb22000-0000-4000-8000-000000000002');
update public.bookings set started_at = now() - interval '1 hour' where id = 'c2200000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"bbb22000-0000-4000-8000-000000000002","role":"authenticated"}',true);
select public.tutor_change_lesson_v1('c2200000-0000-4000-8000-000000000001','complete','{}');
update public.tutor_profiles set hourly_rate = 4000 where id = 'bbb22000-0000-4000-8000-000000000002';
update public.bookings set lesson_name = 'Renamed' where id = 'c2200000-0000-4000-8000-000000000001';
reset role;

select is((select count(*)::int from private.audit_events where object_id='c2200000-0000-4000-8000-000000000001' and action='update' and after ? 'started_at' and actor_id='bbb22000-0000-4000-8000-000000000002'),1,'starting a lesson is recorded against the tutor');
select is((select (before->>'status') || '>' || (after->>'status') from private.audit_events where object_id='c2200000-0000-4000-8000-000000000001' and after->>'status' = 'completed'),'scheduled>completed','completing records the before and after status');
select is((select db_role from private.audit_events where object_id='c2200000-0000-4000-8000-000000000001' and after->>'status' = 'completed'),'authenticated','and the role the request ran as');
select is((select (before->>'hourly_rate') || '>' || (after->>'hourly_rate') from private.audit_events where object_type='tutor_profiles' and object_id='bbb22000-0000-4000-8000-000000000002' and action='update'),'3500>4000','a rate change is recorded with before and after');

-- Email is recorded as "changed", never as a value.
update public.profiles set email = 'brand-new@test.local' where id = 'aaa22000-0000-4000-8000-000000000001';
select is((select count(*)::int from private.audit_events where object_type='profiles' and object_id='aaa22000-0000-4000-8000-000000000001' and action='update' and after->>'email' = '<set>' and after::text not like '%brand-new%'),1,'an email change is recorded without the address');
select is((select count(*)::int from private.audit_events where object_id='c2200000-0000-4000-8000-000000000001' and after ? 'lesson_name'),0,'a rename is not a watched change');

-- A refused direct write leaves no trace of having happened.
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"aaa22000-0000-4000-8000-000000000001","role":"authenticated"}',true);
select throws_ok($$update public.bookings set status='cancelled' where id='c2200000-0000-4000-8000-000000000001'$$,'42501',null,'a student cannot cancel by writing the table');
reset role;
select is((select count(*)::int from private.audit_events where object_id='c2200000-0000-4000-8000-000000000001' and after->>'status'='cancelled'),0,'and the refused attempt is not recorded as a change');

-- Append-only, even for the owner.
select throws_ok($$update private.audit_events set action = 'tampered'$$,'42501',null,'an audit row cannot be updated');
select throws_ok($$delete from private.audit_events$$,'42501',null,'an audit row cannot be deleted');
select throws_ok($$truncate private.audit_events$$,'42501',null,'the trail cannot be truncated');

-- Clients cannot read it; admins read one object's history through the function.
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"aaa22000-0000-4000-8000-000000000001","role":"authenticated"}',true);
select throws_ok($$select count(*) from private.audit_events$$,'42501',null,'a client cannot read the trail directly');
select is((select count(*)::int from public.admin_audit_v1('bookings','c2200000-0000-4000-8000-000000000001')),0,'a student gets nothing from the admin history function');
select set_config('request.jwt.claims','{"sub":"eee22000-0000-4000-8000-000000000005","role":"authenticated"}',true);
select cmp_ok((select count(*)::int from public.admin_audit_v1('bookings','c2200000-0000-4000-8000-000000000001')),'>=',3,'an admin reads the lesson''s history (insert, start, complete)');

select * from finish();
rollback;
