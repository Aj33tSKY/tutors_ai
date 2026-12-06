-- On-platform payment is a condition of the next lesson: no new lesson while an earlier one is un-invoiced 72 hours after it completed, or an invoice is
-- unpaid 7 days after it was sent.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users(id,email,raw_user_meta_data) values
 ('a1250000-0000-4000-8000-000000000001','gate-owes-invoice@test.local','{"role":"student","full_name":"Student 1"}'),
 ('a2250000-0000-4000-8000-000000000002','gate-overdue-pay@test.local','{"role":"student","full_name":"Student 2"}'),
 ('a3250000-0000-4000-8000-000000000003','gate-recent@test.local','{"role":"student","full_name":"Student 3"}'),
 ('a4250000-0000-4000-8000-000000000004','gate-reported@test.local','{"role":"student","full_name":"Student 4"}'),
 ('a5250000-0000-4000-8000-000000000005','gate-trial-only@test.local','{"role":"student","full_name":"Student 5"}'),
 ('a6250000-0000-4000-8000-000000000006','gate-failed-pay@test.local','{"role":"student","full_name":"Student 6"}'),
 ('a7250000-0000-4000-8000-000000000007','gate-fresh-invoice@test.local','{"role":"student","full_name":"Student 7"}'),
 ('bbb25000-0000-4000-8000-000000000002','gate-tutor@test.local','{"role":"tutor","full_name":"Tutor"}');
insert into public.tutor_profiles(id,hourly_rate) values('bbb25000-0000-4000-8000-000000000002',3500);
insert into public.bookings(id,student_id,tutor_id,start_time,end_time,amount_gbp_pence,status,payment_status,accepted_at,accepted_via) values
 ('5b250000-0000-4000-8000-000000000001','a1250000-0000-4000-8000-000000000001','bbb25000-0000-4000-8000-000000000002',now()-interval '5 minutes',now()+interval '55 minutes',3500,'scheduled','pending',now(),'legacy'),
 ('5b250000-0000-4000-8000-000000000002','a2250000-0000-4000-8000-000000000002','bbb25000-0000-4000-8000-000000000002',now()-interval '5 minutes',now()+interval '55 minutes',3500,'scheduled','pending',now(),'legacy'),
 ('5b250000-0000-4000-8000-000000000003','a3250000-0000-4000-8000-000000000003','bbb25000-0000-4000-8000-000000000002',now()-interval '5 minutes',now()+interval '55 minutes',3500,'scheduled','pending',now(),'legacy'),
 ('5b250000-0000-4000-8000-000000000004','a4250000-0000-4000-8000-000000000004','bbb25000-0000-4000-8000-000000000002',now()-interval '5 minutes',now()+interval '55 minutes',3500,'scheduled','pending',now(),'legacy'),
 ('5b250000-0000-4000-8000-000000000005','a5250000-0000-4000-8000-000000000005','bbb25000-0000-4000-8000-000000000002',now()-interval '5 minutes',now()+interval '55 minutes',3500,'scheduled','pending',now(),'legacy'),
 ('5b250000-0000-4000-8000-000000000006','a6250000-0000-4000-8000-000000000006','bbb25000-0000-4000-8000-000000000002',now()-interval '5 minutes',now()+interval '55 minutes',3500,'scheduled','pending',now(),'legacy'),
 ('5b250000-0000-4000-8000-000000000007','a7250000-0000-4000-8000-000000000007','bbb25000-0000-4000-8000-000000000002',now()-interval '5 minutes',now()+interval '55 minutes',3500,'scheduled','pending',now(),'legacy');
insert into public.bookings(id,student_id,tutor_id,start_time,end_time,amount_gbp_pence,status,payment_status,completed_at,stripe_invoice_id,invoice_sent_at) values
 ('cb250000-0000-4000-8000-000000000001','a1250000-0000-4000-8000-000000000001','bbb25000-0000-4000-8000-000000000002',now()-interval '4 days'-interval '1 hour',now()-interval '4 days',3500,'completed','pending',now()-interval '4 days',null,null),
 ('cb250000-0000-4000-8000-000000000002','a2250000-0000-4000-8000-000000000002','bbb25000-0000-4000-8000-000000000002',now()-interval '10 days'-interval '1 hour',now()-interval '10 days',3500,'completed','pending',now()-interval '10 days','in_old',now()-interval '8 days'),
 ('cb250000-0000-4000-8000-000000000003','a3250000-0000-4000-8000-000000000003','bbb25000-0000-4000-8000-000000000002',now()-interval '2 days'-interval '1 hour',now()-interval '2 days',3500,'completed','pending',now()-interval '2 days',null,null),
 ('cb250000-0000-4000-8000-000000000004','a4250000-0000-4000-8000-000000000004','bbb25000-0000-4000-8000-000000000002',now()-interval '4 days'-interval '1 hour',now()-interval '4 days',3500,'completed','pending',now()-interval '4 days',null,null),
 ('cb250000-0000-4000-8000-000000000006','a6250000-0000-4000-8000-000000000006','bbb25000-0000-4000-8000-000000000002',now()-interval '10 days'-interval '1 hour',now()-interval '10 days',3500,'completed','failed',now()-interval '10 days','in_failed',now()-interval '8 days'),
 ('cb250000-0000-4000-8000-000000000007','a7250000-0000-4000-8000-000000000007','bbb25000-0000-4000-8000-000000000002',now()-interval '4 days'-interval '1 hour',now()-interval '4 days',3500,'completed','pending',now()-interval '4 days','in_fresh',now()-interval '2 days'),
 ('cb250000-0000-4000-8000-000000000005','a5250000-0000-4000-8000-000000000005','bbb25000-0000-4000-8000-000000000002',now()-interval '6 days',now()-interval '6 days' + interval '1 hour',0,'completed','paid',now()-interval '5 days',null,null);
update public.bookings set is_trial = true where id = 'cb250000-0000-4000-8000-000000000005';
insert into public.lesson_reports(booking_id,reporter_id,category,description) values ('cb250000-0000-4000-8000-000000000004','a4250000-0000-4000-8000-000000000004','not_delivered','The lesson did not take place as agreed at all.');

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"bbb25000-0000-4000-8000-000000000002","role":"authenticated"}',true);
select is(public.payment_gate_v1('5b250000-0000-4000-8000-000000000001'),'invoice_due','a lesson still un-invoiced 4 days after it completed blocks the next one');
select is(public.start_booking_lesson('5b250000-0000-4000-8000-000000000001'),false,'so the tutor cannot start a new lesson with that student');
select is(public.payment_gate_v1('5b250000-0000-4000-8000-000000000002'),'payment_overdue','an invoice unpaid 8 days after it was sent blocks the next lesson');
select is(public.start_booking_lesson('5b250000-0000-4000-8000-000000000002'),false,'so the lesson cannot be started');
select is(public.payment_gate_v1('5b250000-0000-4000-8000-000000000006'),'payment_overdue','a failed payment counts as unpaid too');
select is(public.payment_gate_v1('5b250000-0000-4000-8000-000000000003'),null,'a lesson completed 2 days ago is still within the time to invoice');
select is(public.start_booking_lesson('5b250000-0000-4000-8000-000000000003'),true,'so the next lesson with that student starts normally');
select is(public.payment_gate_v1('5b250000-0000-4000-8000-000000000004'),null,'a lesson with an open report is left out while it is looked at');
select is(public.payment_gate_v1('5b250000-0000-4000-8000-000000000005'),null,'a free trial never blocks anything');
select is(public.payment_gate_v1('5b250000-0000-4000-8000-000000000007'),null,'an invoice sent 2 days ago is not overdue yet');
select throws_ok($$select public.schedule_lessons_v1('a1250000-0000-4000-8000-000000000001', date_trunc('hour', now()) + interval '50 days', 1, 1, 'Next')$$,'HT001',null,'a tutor cannot add lessons for a student they have not invoiced');
select throws_ok($$select public.schedule_lessons_v1('a2250000-0000-4000-8000-000000000002', date_trunc('hour', now()) + interval '50 days', 1, 1, 'Next')$$,'HT002',null,'or one whose invoice is badly overdue');
select lives_ok($$select public.schedule_lessons_v1('a3250000-0000-4000-8000-000000000003', date_trunc('hour', now()) + interval '50 days', 1, 1, 'Next')$$,'but can for a student with nothing outstanding');

-- The student can ask why, a stranger cannot.
select set_config('request.jwt.claims','{"sub":"a2250000-0000-4000-8000-000000000002","role":"authenticated"}',true);
select is(public.payment_gate_v1('5b250000-0000-4000-8000-000000000002'),'payment_overdue','the student can see why a lesson will not start');
select set_config('request.jwt.claims','{"sub":"a3250000-0000-4000-8000-000000000003","role":"authenticated"}',true);
select is(public.payment_gate_v1('5b250000-0000-4000-8000-000000000002'),null,'someone else learns nothing about the lesson');

-- Invoicing and paying clears it.
reset role;
update public.bookings set stripe_invoice_id = 'in_now', invoice_sent_at = now(), payment_status = 'pending' where id = 'cb250000-0000-4000-8000-000000000001';
update public.bookings set payment_status = 'paid' where id = 'cb250000-0000-4000-8000-000000000002';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"bbb25000-0000-4000-8000-000000000002","role":"authenticated"}',true);
select is(public.payment_gate_v1('5b250000-0000-4000-8000-000000000001'),null,'once the tutor invoices, the pair is free again');
select is(public.payment_gate_v1('5b250000-0000-4000-8000-000000000002'),null,'and once the student pays, theirs is too');

reset role;
select * from finish();
rollback;
