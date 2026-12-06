-- A lesson's status, times and billing are not writable by its participants; the platform functions are the only way to change them, and a paid or
-- invoiced lesson cannot be put back to "upcoming".
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

insert into auth.users(id,email,raw_user_meta_data) values
 ('aaa20000-0000-4000-8000-000000000001','lock-student@test.local','{"role":"student","full_name":"Student"}'),
 ('bbb20000-0000-4000-8000-000000000002','lock-tutor@test.local','{"role":"tutor","full_name":"Tutor"}');
insert into public.tutor_profiles(id,hourly_rate) values('bbb20000-0000-4000-8000-000000000002',3500);

-- Fixtures are written as the owner. Each lesson sits in its own slot so the calendar never conflicts.
insert into public.bookings(id,student_id,tutor_id,start_time,end_time,amount_gbp_pence,status,payment_status,started_at,is_trial,stripe_invoice_id) values
 ('c0000000-0000-4000-8000-000000000001','aaa20000-0000-4000-8000-000000000001','bbb20000-0000-4000-8000-000000000002',now()-interval '5 minutes',now()+interval '55 minutes',3500,'scheduled','pending',null,false,null),
 ('c0000000-0000-4000-8000-000000000002','aaa20000-0000-4000-8000-000000000001','bbb20000-0000-4000-8000-000000000002',now()-interval '10 hours',now()-interval '9 hours',3500,'completed','pending',now()-interval '10 hours',false,null),
 ('c0000000-0000-4000-8000-000000000003','aaa20000-0000-4000-8000-000000000001','bbb20000-0000-4000-8000-000000000002',now()-interval '20 hours',now()-interval '19 hours',3500,'completed','paid',now()-interval '20 hours',false,null),
 ('c0000000-0000-4000-8000-000000000004','aaa20000-0000-4000-8000-000000000001','bbb20000-0000-4000-8000-000000000002',now()-interval '30 hours',now()-interval '29 hours',3500,'completed','pending',now()-interval '30 hours',false,'in_open'),
 ('c0000000-0000-4000-8000-000000000005','aaa20000-0000-4000-8000-000000000001','bbb20000-0000-4000-8000-000000000002',now()-interval '40 hours',now()-interval '39 hours',3500,'completed','refunded',now()-interval '40 hours',false,null),
 ('c0000000-0000-4000-8000-000000000006','aaa20000-0000-4000-8000-000000000001','bbb20000-0000-4000-8000-000000000002',now()-interval '50 hours',now()-interval '49 hours',0,'completed','paid',now()-interval '50 hours',true,null),
 ('c0000000-0000-4000-8000-000000000007','aaa20000-0000-4000-8000-000000000001','bbb20000-0000-4000-8000-000000000002',now()+interval '3 days',now()+interval '3 days 1 hour',3500,'cancelled','pending',null,false,null),
 ('c0000000-0000-4000-8000-000000000008','aaa20000-0000-4000-8000-000000000001','bbb20000-0000-4000-8000-000000000002',now()+interval '5 days',now()+interval '5 days 1 hour',3500,'scheduled','pending',null,false,null);

-- The lesson the tutor will start is confirmed by the student and inside its start window.
update public.bookings set accepted_at = now(), accepted_via = 'legacy' where id = 'c0000000-0000-4000-8000-000000000001';

-- The student, writing straight to the table.
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"aaa20000-0000-4000-8000-000000000001","role":"authenticated"}',true);
select throws_ok($$update public.bookings set status='cancelled' where id='c0000000-0000-4000-8000-000000000003'$$,'42501',null,'a student cannot cancel a paid lesson by writing the status');
select throws_ok($$update public.bookings set status='scheduled' where id='c0000000-0000-4000-8000-000000000003'$$,'42501',null,'a student cannot put a paid lesson back to upcoming');
select throws_ok($$update public.bookings set status='completed' where id='c0000000-0000-4000-8000-000000000007'$$,'42501',null,'a cancelled lesson cannot be revived to completed');
select throws_ok($$update public.bookings set started_at=now() where id='c0000000-0000-4000-8000-000000000001'$$,'42501',null,'a student cannot mark a lesson started');
select throws_ok($$update public.bookings set start_time=now()-interval '1 hour', end_time=now() where id='c0000000-0000-4000-8000-000000000001'$$,'42501',null,'a student cannot move a lesson in time');
select throws_ok($$update public.bookings set webrtc_room_url='https://elsewhere.example/call' where id='c0000000-0000-4000-8000-000000000001'$$,'42501',null,'a student cannot point a lesson at an outside call');
select lives_ok($$update public.bookings set lesson_name='Revision' where id='c0000000-0000-4000-8000-000000000001'$$,'the lesson name stays editable');
select ok(not public.start_booking_lesson('c0000000-0000-4000-8000-000000000001'),'a student cannot start a lesson');
select throws_ok($$select public.tutor_change_lesson_v1('c0000000-0000-4000-8000-000000000002','reopen','{}')$$,'42501',null,'a student cannot use the tutor functions');

-- The tutor, writing straight to the table.
select set_config('request.jwt.claims','{"sub":"bbb20000-0000-4000-8000-000000000002","role":"authenticated"}',true);
select throws_ok($$update public.bookings set status='completed' where id='c0000000-0000-4000-8000-000000000001'$$,'42501',null,'a tutor cannot mark a lesson completed by writing the status');
select throws_ok($$update public.bookings set end_time=end_time+interval '2 hours' where id='c0000000-0000-4000-8000-000000000001'$$,'42501',null,'a tutor cannot lengthen a lesson directly');

-- The tutor, through the platform functions.
select ok(public.start_booking_lesson('c0000000-0000-4000-8000-000000000001'),'the tutor starts a lesson through the function');
select lives_ok($$select public.tutor_change_lesson_v1('c0000000-0000-4000-8000-000000000002','reopen','{}')$$,'a completed, unpaid, uninvoiced lesson can be reopened');
select throws_ok($$select public.tutor_change_lesson_v1('c0000000-0000-4000-8000-000000000003','reopen','{}')$$,'P0001',null,'a paid lesson cannot be reopened');
select throws_ok($$select public.tutor_change_lesson_v1('c0000000-0000-4000-8000-000000000004','reopen','{}')$$,'P0001',null,'an invoiced lesson cannot be reopened');
select throws_ok($$select public.tutor_change_lesson_v1('c0000000-0000-4000-8000-000000000005','reopen','{}')$$,'P0001',null,'a refunded lesson cannot be reopened');
select lives_ok($$select public.tutor_change_lesson_v1('c0000000-0000-4000-8000-000000000006','reopen','{}')$$,'a free trial lesson (nothing paid) can be reopened');
select throws_ok($$select public.tutor_change_lesson_v1('c0000000-0000-4000-8000-000000000007','reopen','{}')$$,'P0001',null,'a cancelled lesson cannot be reopened');
select lives_ok($$select public.tutor_change_lesson_v1('c0000000-0000-4000-8000-000000000008','cancel','{}')$$,'an unstarted lesson can still be cancelled by the tutor');

select * from finish();
rollback;
