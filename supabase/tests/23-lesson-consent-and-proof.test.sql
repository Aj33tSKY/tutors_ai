-- A student's consent to each lesson, proof that a lesson was delivered before it can complete, a price that follows the lesson's length, and the
-- free-trial and relationship rules.
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

insert into auth.users(id,email,raw_user_meta_data) values
 ('aaa23000-0000-4000-8000-000000000001','proof-student@test.local','{"role":"student","full_name":"Student"}'),
 ('bbb23000-0000-4000-8000-000000000002','proof-tutor@test.local','{"role":"tutor","full_name":"Tutor"}'),
 ('ccc23000-0000-4000-8000-000000000003','proof-stranger@test.local','{"role":"student","full_name":"Stranger"}'),
 ('ddd23000-0000-4000-8000-000000000004','proof-cancelled@test.local','{"role":"student","full_name":"Only Cancelled"}');
insert into public.tutor_profiles(id,hourly_rate) values('bbb23000-0000-4000-8000-000000000002',3500);

-- Fixtures are written as the owner. "S" is the student, "T" the tutor.
insert into public.bookings(id,student_id,tutor_id,start_time,end_time,amount_gbp_pence,status,payment_status,started_at,accepted_at,accepted_via,recurrence_series_id) values
 -- b1: waiting for the student, two days out
 ('b2300000-0000-4000-8000-000000000001','aaa23000-0000-4000-8000-000000000001','bbb23000-0000-4000-8000-000000000002',now()+interval '2 days',now()+interval '2 days 1 hour',3500,'scheduled','pending',null,null,null,null),
 -- b2: confirmed, but an hour away (too early to start)
 ('b2300000-0000-4000-8000-000000000002','aaa23000-0000-4000-8000-000000000001','bbb23000-0000-4000-8000-000000000002',now()+interval '3 hours',now()+interval '4 hours',3500,'scheduled','pending',null,now(),'legacy',null),
 -- b3: confirmed and in its window
 ('b2300000-0000-4000-8000-000000000003','aaa23000-0000-4000-8000-000000000001','bbb23000-0000-4000-8000-000000000002',now()-interval '5 minutes',now()+interval '55 minutes',3500,'scheduled','pending',null,now(),'legacy',null),
 -- b4, b5: two unconfirmed weeks of one series
 ('b2300000-0000-4000-8000-000000000004','aaa23000-0000-4000-8000-000000000001','bbb23000-0000-4000-8000-000000000002',now()+interval '5 days',now()+interval '5 days 1 hour',3500,'scheduled','pending',null,null,null,'51230000-0000-4000-8000-000000000001'),
 ('b2300000-0000-4000-8000-000000000005','aaa23000-0000-4000-8000-000000000001','bbb23000-0000-4000-8000-000000000002',now()+interval '12 days',now()+interval '12 days 1 hour',3500,'scheduled','pending',null,null,null,'51230000-0000-4000-8000-000000000001'),
 -- b6: unconfirmed, to be declined; b7: confirmed, to be cancelled in time; b8: confirmed but starting in 5 hours (too late to cancel)
 ('b2300000-0000-4000-8000-000000000006','aaa23000-0000-4000-8000-000000000001','bbb23000-0000-4000-8000-000000000002',now()+interval '20 days',now()+interval '20 days 1 hour',3500,'scheduled','pending',null,null,null,null),
 ('b2300000-0000-4000-8000-000000000007','aaa23000-0000-4000-8000-000000000001','bbb23000-0000-4000-8000-000000000002',now()+interval '25 days',now()+interval '25 days 1 hour',3500,'scheduled','pending',null,now(),'legacy',null),
 ('b2300000-0000-4000-8000-000000000008','aaa23000-0000-4000-8000-000000000001','bbb23000-0000-4000-8000-000000000002',now()+interval '5 hours',now()+interval '6 hours',3500,'scheduled','pending',null,now(),'legacy',null),
 -- b9: started, the student never joined; b10: started, the student joined
 ('b2300000-0000-4000-8000-000000000009','aaa23000-0000-4000-8000-000000000001','bbb23000-0000-4000-8000-000000000002',now()-interval '30 hours',now()-interval '29 hours',3500,'scheduled','pending',now()-interval '30 hours',now(),'legacy',null),
 ('b2300000-0000-4000-8000-000000000010','aaa23000-0000-4000-8000-000000000001','bbb23000-0000-4000-8000-000000000002',now()-interval '40 hours',now()-interval '39 hours',3500,'scheduled','pending',now()-interval '40 hours',now(),'legacy',null),
 -- the only booking between the tutor and "Only Cancelled" is a long-cancelled one
 ('b2300000-0000-4000-8000-000000000011','ddd23000-0000-4000-8000-000000000004','bbb23000-0000-4000-8000-000000000002',now()-interval '300 days',now()-interval '300 days' + interval '1 hour',3500,'cancelled','pending',null,now(),'legacy',null);
insert into public.lesson_attendance(booking_id,participant_id) values
 ('b2300000-0000-4000-8000-000000000010','aaa23000-0000-4000-8000-000000000001'),
 ('b2300000-0000-4000-8000-000000000010','bbb23000-0000-4000-8000-000000000002');

-- The tutor: cannot start an unconfirmed or too-early lesson; starts one in its window.
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"bbb23000-0000-4000-8000-000000000002","role":"authenticated"}',true);
select is(public.start_booking_lesson('b2300000-0000-4000-8000-000000000001'),false,'an unconfirmed lesson cannot be started');
select is(public.start_booking_lesson('b2300000-0000-4000-8000-000000000002'),false,'a confirmed lesson cannot be started hours early');
select is(public.start_booking_lesson('b2300000-0000-4000-8000-000000000003'),true,'a confirmed lesson starts inside its window');
select throws_ok($$select public.tutor_change_lesson_v1('b2300000-0000-4000-8000-000000000003','complete','{}')$$,'P0001',null,'completing needs both people to have joined');

-- Joining: a room token records the caller, once per person; a stranger records nothing.
select public.record_lesson_join_v1('b2300000-0000-4000-8000-000000000003');
select throws_ok($$select public.tutor_change_lesson_v1('b2300000-0000-4000-8000-000000000003','complete','{}')$$,'P0001',null,'the tutor alone is not enough');
select set_config('request.jwt.claims','{"sub":"ccc23000-0000-4000-8000-000000000003","role":"authenticated"}',true);
select public.record_lesson_join_v1('b2300000-0000-4000-8000-000000000003');
select is((select count(*)::int from public.lesson_attendance),0,'a stranger cannot read anyone''s attendance');
select set_config('request.jwt.claims','{"sub":"aaa23000-0000-4000-8000-000000000001","role":"authenticated"}',true);
select public.record_lesson_join_v1('b2300000-0000-4000-8000-000000000003');
select is((select count(*)::int from public.lesson_attendance where booking_id='b2300000-0000-4000-8000-000000000003'),2,'the tutor and the student are recorded, and the stranger''s visit is not');
select throws_ok($$update public.bookings set accepted_at = now() where id='b2300000-0000-4000-8000-000000000001'$$,'42501',null,'a student cannot confirm a lesson by writing the table');
select throws_ok($$insert into public.lesson_attendance(booking_id,participant_id) values ('b2300000-0000-4000-8000-000000000001','aaa23000-0000-4000-8000-000000000001')$$,'42501',null,'and cannot write their own attendance');

-- Completion also needs the lesson to have run for a while; the tutor started it a moment ago.
select set_config('request.jwt.claims','{"sub":"bbb23000-0000-4000-8000-000000000002","role":"authenticated"}',true);
select throws_ok($$select public.tutor_change_lesson_v1('b2300000-0000-4000-8000-000000000003','complete','{}')$$,'P0001',null,'a lesson that has only just started cannot be completed');
reset role;
update public.bookings set started_at = now() - interval '1 hour' where id = 'b2300000-0000-4000-8000-000000000003';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"bbb23000-0000-4000-8000-000000000002","role":"authenticated"}',true);
select lives_ok($$select public.tutor_change_lesson_v1('b2300000-0000-4000-8000-000000000003','complete','{}')$$,'once both joined and it has run long enough, it completes');
select ok((select completed_at is not null and student_confirmed_at is null from public.bookings where id='b2300000-0000-4000-8000-000000000003'),'completing records when it happened and starts the student''s review window');

-- A lesson the student never attended can be cancelled even after it was started; one they attended cannot.
select lives_ok($$select public.tutor_change_lesson_v1('b2300000-0000-4000-8000-000000000009','cancel','{}')$$,'a no-show lesson can be cancelled');
select throws_ok($$select public.tutor_change_lesson_v1('b2300000-0000-4000-8000-000000000010','cancel','{}')$$,'P0001',null,'a lesson the student attended cannot be cancelled');

-- The student's own decisions.
select set_config('request.jwt.claims','{"sub":"aaa23000-0000-4000-8000-000000000001","role":"authenticated"}',true);
select lives_ok($$select public.student_change_lesson_v1('b2300000-0000-4000-8000-000000000001','accept')$$,'a student confirms a lesson');
select is((select accepted_via from public.bookings where id='b2300000-0000-4000-8000-000000000001'),'student','recorded as confirmed by the student');
select public.student_change_lesson_v1('b2300000-0000-4000-8000-000000000004','accept',true);
select is((select count(*)::int from public.bookings where recurrence_series_id='51230000-0000-4000-8000-000000000001' and accepted_at is not null),2,'confirming a series confirms every unconfirmed week');
select lives_ok($$select public.student_change_lesson_v1('b2300000-0000-4000-8000-000000000006','decline')$$,'a student declines an unconfirmed lesson');
select is((select status::text from public.bookings where id='b2300000-0000-4000-8000-000000000006'),'cancelled','which cancels it');
select throws_ok($$select public.student_change_lesson_v1('b2300000-0000-4000-8000-000000000007','decline')$$,'P0001',null,'but a confirmed lesson cannot be declined');
select lives_ok($$select public.student_change_lesson_v1('b2300000-0000-4000-8000-000000000007','cancel')$$,'a student cancels a lesson more than 24 hours ahead');
select throws_ok($$select public.student_change_lesson_v1('b2300000-0000-4000-8000-000000000008','cancel')$$,'P0001',null,'but not one starting within 24 hours');
select throws_ok($$select public.student_change_lesson_v1('b2300000-0000-4000-8000-000000000011','accept')$$,'P0002',null,'and a student cannot act on lessons that are not theirs');

-- Scheduling: price follows the length, and the relationship and trial rules.
select set_config('request.jwt.claims','{"sub":"bbb23000-0000-4000-8000-000000000002","role":"authenticated"}',true);
select public.schedule_lessons_v1('aaa23000-0000-4000-8000-000000000001', date_trunc('hour', now()) + interval '40 days', 2, 1, 'Two hours');
select is((select amount_gbp_pence from public.bookings where lesson_name = 'Two hours'),7000,'a 2 hour lesson costs twice the hourly rate');
select throws_ok($$select public.schedule_lessons_v1('ddd23000-0000-4000-8000-000000000004', date_trunc('hour', now()) + interval '41 days', 1, 1, 'Nope')$$,'42501',null,'a long-cancelled booking is not a relationship');

reset role;

-- Presence from the media server: replays are harmless and a visit's seconds are added when it ends.
select private.record_lesson_presence('b2300000-0000-4000-8000-000000000003','aaa23000-0000-4000-8000-000000000001',true);
select private.record_lesson_presence('b2300000-0000-4000-8000-000000000003','aaa23000-0000-4000-8000-000000000001',true);
select ok((select open_since is not null from public.lesson_attendance where booking_id='b2300000-0000-4000-8000-000000000003' and participant_id='aaa23000-0000-4000-8000-000000000001'),'a join event opens a visit (a replay changes nothing)');
select private.record_lesson_presence('b2300000-0000-4000-8000-000000000003','aaa23000-0000-4000-8000-000000000001',false);
select ok((select open_since is null and total_seconds >= 0 from public.lesson_attendance where booking_id='b2300000-0000-4000-8000-000000000003' and participant_id='aaa23000-0000-4000-8000-000000000001'),'a leave event closes it and adds the seconds');
select private.record_lesson_presence('b2300000-0000-4000-8000-000000000003','ccc23000-0000-4000-8000-000000000003',true);
select is((select count(*)::int from public.lesson_attendance where booking_id='b2300000-0000-4000-8000-000000000003'),2,'a media-server event for someone who is not in the lesson is ignored');

-- The hourly rate range is enforced by the database, not only the API.
select throws_ok($$update public.tutor_profiles set hourly_rate = 500 where id='bbb23000-0000-4000-8000-000000000002'$$,'23514',null,'a rate under 10 pounds is refused');
select throws_ok($$update public.tutor_profiles set hourly_rate = 30000 where id='bbb23000-0000-4000-8000-000000000002'$$,'23514',null,'and so is one over 250 pounds');

select * from finish();
rollback;
