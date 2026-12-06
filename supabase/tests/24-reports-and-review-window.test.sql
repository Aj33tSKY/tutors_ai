-- The student's 24 hour review window before a lesson can be invoiced, problem reports (which hold the invoice), and the admin tools for reports.
begin;
create extension if not exists pgtap with schema extensions;
select plan(28);

insert into auth.users(id,email,raw_user_meta_data) values
 ('aaa24000-0000-4000-8000-000000000001','rep-student@test.local','{"role":"student","full_name":"Student"}'),
 ('bbb24000-0000-4000-8000-000000000002','rep-tutor@test.local','{"role":"tutor","full_name":"Tutor"}'),
 ('ccc24000-0000-4000-8000-000000000003','rep-stranger@test.local','{"role":"student","full_name":"Stranger"}'),
 ('eee24000-0000-4000-8000-000000000005','rep-admin@test.local','{"role":"student","full_name":"Admin"}');
update public.profiles set role = 'admin' where id = 'eee24000-0000-4000-8000-000000000005';
insert into public.tutor_profiles(id,hourly_rate) values('bbb24000-0000-4000-8000-000000000002',3500);
insert into public.bookings(id,student_id,tutor_id,start_time,end_time,amount_gbp_pence,status,payment_status,completed_at,student_confirmed_at) values
 ('b2400000-0000-4000-8000-000000000001','aaa24000-0000-4000-8000-000000000001','bbb24000-0000-4000-8000-000000000002',now()-interval '3 hours',now()-interval '2 hours',3500,'completed','pending',now()-interval '1 hour',null),
 ('b2400000-0000-4000-8000-000000000002','aaa24000-0000-4000-8000-000000000001','bbb24000-0000-4000-8000-000000000002',now()-interval '33 hours',now()-interval '32 hours',3500,'completed','pending',now()-interval '30 hours',null),
 ('b2400000-0000-4000-8000-000000000003','aaa24000-0000-4000-8000-000000000001','bbb24000-0000-4000-8000-000000000002',now()-interval '6 hours',now()-interval '5 hours',3500,'completed','pending',now()-interval '4 hours',now()-interval '3 hours'),
 ('b2400000-0000-4000-8000-000000000004','aaa24000-0000-4000-8000-000000000001','bbb24000-0000-4000-8000-000000000002',now()+interval '2 days',now()+interval '2 days 1 hour',3500,'scheduled','pending',null,null),
 ('b2400000-0000-4000-8000-000000000005','aaa24000-0000-4000-8000-000000000001','bbb24000-0000-4000-8000-000000000002',now()-interval '43 hours',now()-interval '42 hours',3500,'completed','pending',now()-interval '40 hours',null);

-- The review window, as the tutor sees it.
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"bbb24000-0000-4000-8000-000000000002","role":"authenticated"}',true);
select is(public.invoice_blocker_v1('b2400000-0000-4000-8000-000000000001'),'review_window','a lesson completed an hour ago is still inside the student''s review window');
select is(public.invoice_blocker_v1('b2400000-0000-4000-8000-000000000002'),null,'a lesson completed 30 hours ago can be invoiced');
select is(public.invoice_blocker_v1('b2400000-0000-4000-8000-000000000003'),null,'a lesson the student confirmed can be invoiced at once');
select is(public.invoice_blocker_v1('b2400000-0000-4000-8000-000000000004'),'not_completed','a lesson that has not been completed cannot be invoiced');
select ok(not public.record_booking_invoice_v1('b2400000-0000-4000-8000-000000000001','in_early','https://invoice.example/early'),'an invoice cannot be recorded inside the review window');
select ok(public.record_booking_invoice_v1('b2400000-0000-4000-8000-000000000002','in_ok','https://invoice.example/ok'),'but can once the window has passed');

-- A stranger gets nothing about someone else's lesson.
select set_config('request.jwt.claims','{"sub":"ccc24000-0000-4000-8000-000000000003","role":"authenticated"}',true);
select is(public.invoice_blocker_v1('b2400000-0000-4000-8000-000000000001'),'not_found','only the booked tutor can ask whether a lesson can be invoiced');
select throws_ok($$select public.student_confirm_delivery_v1('b2400000-0000-4000-8000-000000000001')$$,'P0002',null,'a stranger cannot confirm someone else''s lesson');
select throws_ok($$select public.report_problem_v1('b2400000-0000-4000-8000-000000000005','quality','This is a long enough description of a problem.')$$,'P0002',null,'a stranger cannot report on someone else''s lesson');

-- The student confirms, and reports.
select set_config('request.jwt.claims','{"sub":"aaa24000-0000-4000-8000-000000000001","role":"authenticated"}',true);
select throws_ok($$select public.student_confirm_delivery_v1('b2400000-0000-4000-8000-000000000004')$$,'P0001',null,'a lesson that has not happened cannot be confirmed');
select lives_ok($$select public.student_confirm_delivery_v1('b2400000-0000-4000-8000-000000000001')$$,'the student confirms a lesson went well');
select is((select (public.report_problem_v1('b2400000-0000-4000-8000-000000000005','quality','The tutor left early and we did not cover the topic.'))->>'category'),'quality','a student reports a problem');
select throws_ok($$select public.report_problem_v1('b2400000-0000-4000-8000-000000000005','quality','Reporting the same lesson twice should be refused.')$$,'P0001',null,'a second open report about the same lesson is refused');
select throws_ok($$select public.report_problem_v1('b2400000-0000-4000-8000-000000000002','quality','too short')$$,'22023',null,'a description under 20 characters is refused');
select throws_ok($$select public.report_problem_v1('b2400000-0000-4000-8000-000000000002','made_up','This is a long enough description of a problem.')$$,'22023',null,'an unknown category is refused');
select throws_ok($$insert into public.lesson_reports(booking_id,reporter_id,category,description) values ('b2400000-0000-4000-8000-000000000002','aaa24000-0000-4000-8000-000000000001','other','Written straight into the table, not through the function.')$$,'42501',null,'reports cannot be written straight into the table');
select is((select count(*)::int from public.lesson_reports),1,'a reporter reads their own report');

-- The tutor cannot read the report, and the lesson is held.
select set_config('request.jwt.claims','{"sub":"bbb24000-0000-4000-8000-000000000002","role":"authenticated"}',true);
select is((select count(*)::int from public.lesson_reports),0,'the other person does not read the report');
select is(public.invoice_blocker_v1('b2400000-0000-4000-8000-000000000005'),'reported','an open report holds the lesson''s invoice');

-- Admin: queue and resolve.
select set_config('request.jwt.claims','{"sub":"aaa24000-0000-4000-8000-000000000001","role":"authenticated"}',true);
select throws_ok($$select public.admin_resolve_report_v1((select id from public.lesson_reports limit 1),'resolved','ok')$$,'42501',null,'a student cannot resolve a report');
select is((select count(*)::int from public.admin_reports_v1()),0,'a student sees nothing in the admin queue');
select set_config('request.jwt.claims','{"sub":"eee24000-0000-4000-8000-000000000005","role":"authenticated"}',true);
select is((select count(*)::int from public.admin_reports_v1()),1,'an admin sees the open report');
select is((select other_name from public.admin_reports_v1() limit 1),'Tutor','with the other person''s name');
select throws_ok($$select public.admin_resolve_report_v1((select id from public.lesson_reports limit 1),'resolved',null)$$,'22023',null,'closing a report needs a note saying what was decided');
select lives_ok($$select public.admin_resolve_report_v1((select id from public.lesson_reports limit 1),'resolved','Spoke to both; the lesson ran short. Invoice reduced by agreement.')$$,'an admin resolves it with a note');
select set_config('request.jwt.claims','{"sub":"bbb24000-0000-4000-8000-000000000002","role":"authenticated"}',true);
select is(public.invoice_blocker_v1('b2400000-0000-4000-8000-000000000005'),null,'once resolved, the lesson can be invoiced');

-- A reporter cannot flood the queue.
reset role;
insert into public.lesson_reports(booking_id,reporter_id,category,description,status,resolved_at,admin_note)
select 'b2400000-0000-4000-8000-000000000003','aaa24000-0000-4000-8000-000000000001','other','A previous report that was already looked at.','dismissed',now(),'n/a' from generate_series(1,4);
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"aaa24000-0000-4000-8000-000000000001","role":"authenticated"}',true);
select throws_ok($$select public.report_problem_v1('b2400000-0000-4000-8000-000000000002','other','A sixth report in one day should be refused.')$$,'P0001',null,'more than five reports in a day are refused');

reset role;
select cmp_ok((select count(*)::int from private.audit_events where object_type='lesson_reports' and action='update'),'>=',1,'closing a report is recorded in the audit trail');
select * from finish();
rollback;
