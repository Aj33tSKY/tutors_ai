-- Payment follow-up functions used by the worker: automatic invoicing, reminders, reconciliation. None is callable by browsers.
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

insert into auth.users(id,email,raw_user_meta_data) values
 ('a1270000-0000-4000-8000-000000000001','fu-a1@test.local','{"role":"student","full_name":"Student 1"}'),
 ('a2270000-0000-4000-8000-000000000002','fu-a2@test.local','{"role":"student","full_name":"Student 2"}'),
 ('a3270000-0000-4000-8000-000000000003','fu-a3@test.local','{"role":"student","full_name":"Student 3"}'),
 ('a4270000-0000-4000-8000-000000000004','fu-a4@test.local','{"role":"student","full_name":"Student 4"}'),
 ('a5270000-0000-4000-8000-000000000005','fu-a5@test.local','{"role":"student","full_name":"Student 5"}'),
 ('a6270000-0000-4000-8000-000000000006','fu-a6@test.local','{"role":"student","full_name":"Student 6"}'),
 ('a7270000-0000-4000-8000-000000000007','fu-r1@test.local','{"role":"student","full_name":"Student 7"}'),
 ('a8270000-0000-4000-8000-000000000008','fu-r2@test.local','{"role":"student","full_name":"Student 8"}'),
 ('a9270000-0000-4000-8000-000000000009','fu-r3@test.local','{"role":"student","full_name":"Student 9"}'),
 ('bbb27000-0000-4000-8000-000000000002','fu-tutor@test.local','{"role":"tutor","full_name":"Tutor"}');
insert into public.tutor_profiles(id,hourly_rate) values('bbb27000-0000-4000-8000-000000000002',3500);
update public.tutor_profiles set stripe_account_id = 'acct_t' where id = 'bbb27000-0000-4000-8000-000000000002';
insert into public.bookings(id,student_id,tutor_id,start_time,end_time,amount_gbp_pence,status,payment_status,completed_at,stripe_invoice_id,invoice_sent_at) values
 ('b2701000-0000-4000-8000-000000000001','a1270000-0000-4000-8000-000000000001','bbb27000-0000-4000-8000-000000000002',now()-interval '60 hours'-interval '1 hour',now()-interval '60 hours',3500,'completed','pending',now()-interval '60 hours',null,null),
 ('b2702000-0000-4000-8000-000000000002','a2270000-0000-4000-8000-000000000002','bbb27000-0000-4000-8000-000000000002',now()-interval '30 hours'-interval '1 hour',now()-interval '30 hours',3500,'completed','pending',now()-interval '30 hours',null,null),
 ('b2703000-0000-4000-8000-000000000003','a3270000-0000-4000-8000-000000000003','bbb27000-0000-4000-8000-000000000002',now()-interval '60 hours'-interval '1 hour',now()-interval '60 hours',3500,'completed','pending',now()-interval '60 hours',null,null),
 ('b2705000-0000-4000-8000-000000000005','a5270000-0000-4000-8000-000000000005','bbb27000-0000-4000-8000-000000000002',now()-interval '60 hours'-interval '1 hour',now()-interval '60 hours',3500,'completed','pending',now()-interval '60 hours','in_have',now()-interval '50 hours'),
 ('b2706000-0000-4000-8000-000000000006','a6270000-0000-4000-8000-000000000006','bbb27000-0000-4000-8000-000000000002',now()-interval '60 hours'-interval '1 hour',now()-interval '60 hours',3500,'completed','pending',now()-interval '60 hours',null,null),
 ('b2707000-0000-4000-8000-000000000007','a7270000-0000-4000-8000-000000000007','bbb27000-0000-4000-8000-000000000002',now()-interval '2 hours'-interval '1 hour',now()-interval '2 hours',3500,'completed','pending',now()-interval '2 hours',null,null),
 ('b2708000-0000-4000-8000-000000000008','a8270000-0000-4000-8000-000000000008','bbb27000-0000-4000-8000-000000000002',now()-interval '100 hours'-interval '1 hour',now()-interval '100 hours',3500,'completed','pending',now()-interval '100 hours','in_four',now()-interval '96 hours'),
 ('b2709000-0000-4000-8000-000000000009','a9270000-0000-4000-8000-000000000009','bbb27000-0000-4000-8000-000000000002',now()-interval '200 hours'-interval '1 hour',now()-interval '200 hours',3500,'completed','pending',now()-interval '200 hours','in_eight',now()-interval '192 hours'),
 ('b2710000-0000-4000-8000-000000000010','a1270000-0000-4000-8000-000000000001','bbb27000-0000-4000-8000-000000000002',now()-interval '40 hours'-interval '1 hour',now()-interval '40 hours',3500,'completed','pending',now()-interval '40 hours',null,null),
 ('b2704000-0000-4000-8000-000000000004','a4270000-0000-4000-8000-000000000004','bbb27000-0000-4000-8000-000000000002',now()-interval '61 hours',now()-interval '60 hours',0,'completed','paid',now()-interval '60 hours',null,null);
update public.bookings set is_trial = true where id = 'b2704000-0000-4000-8000-000000000004';
insert into public.lesson_reports(booking_id,reporter_id,category,description) values ('b2703000-0000-4000-8000-000000000003','a3270000-0000-4000-8000-000000000003','not_delivered','The lesson did not take place as agreed at all.');
select private.auto_invoice_failed('b2706000-0000-4000-8000-000000000006','provider_down');

-- Automatic invoicing: who is picked, and who is not.
select is((select count(*)::int from private.auto_invoice_candidates(50) where booking_id = 'b2701000-0000-4000-8000-000000000001'),1,'a paid lesson un-invoiced 60 hours after completion is picked up');
select is((select count(*)::int from private.auto_invoice_candidates(50) where booking_id = 'b2702000-0000-4000-8000-000000000002'),0,'one completed 30 hours ago is not yet (the tutor still has time)');
select is((select count(*)::int from private.auto_invoice_candidates(50) where booking_id = 'b2703000-0000-4000-8000-000000000003'),0,'a lesson with an open report is left alone');
select is((select count(*)::int from private.auto_invoice_candidates(50) where booking_id = 'b2704000-0000-4000-8000-000000000004'),0,'a free trial is never invoiced');
select is((select count(*)::int from private.auto_invoice_candidates(50) where booking_id = 'b2705000-0000-4000-8000-000000000005'),0,'an invoiced lesson is not invoiced again');
select is((select count(*)::int from private.auto_invoice_candidates(50) where booking_id = 'b2706000-0000-4000-8000-000000000006'),0,'a lesson whose last attempt failed waits for its retry time');
update private.invoice_attempts set next_try_at = now() - interval '1 minute' where booking_id = 'b2706000-0000-4000-8000-000000000006';
select is((select count(*)::int from private.auto_invoice_candidates(50) where booking_id = 'b2706000-0000-4000-8000-000000000006'),1,'and is tried again once that time comes');
select is((select attempts from private.invoice_attempts where booking_id = 'b2706000-0000-4000-8000-000000000006'),1,'the failed attempt was counted');
select private.auto_invoice_failed('b2706000-0000-4000-8000-000000000006','provider_down');
select ok((select next_try_at > now() + interval '90 minutes' from private.invoice_attempts where booking_id = 'b2706000-0000-4000-8000-000000000006'),'each failure doubles the wait');
update private.invoice_attempts set attempts = 8, next_try_at = now() - interval '1 minute' where booking_id = 'b2706000-0000-4000-8000-000000000006';
select is((select count(*)::int from private.auto_invoice_candidates(50) where booking_id = 'b2706000-0000-4000-8000-000000000006'),0,'after 8 failures it stops being tried');
select is(private.auto_invoice_claim_customer('a1270000-0000-4000-8000-000000000001','acct_t','cus_first1'),'cus_first1','the student''s customer on the tutor''s account is recorded');
select is(private.auto_invoice_claim_customer('a1270000-0000-4000-8000-000000000001','acct_t','cus_second'),'cus_first1','and the first one wins');
select is((select connected_customer from private.auto_invoice_candidates(50) where booking_id = 'b2701000-0000-4000-8000-000000000001'),'cus_first1','so later lessons reuse it');
select throws_ok($$select private.auto_invoice_claim_customer('a1270000-0000-4000-8000-000000000001','acct_t','not-a-customer')$$,'22023',null,'a malformed customer id is refused');
select ok(private.auto_invoice_record('b2701000-0000-4000-8000-000000000001','in_new','https://invoice.example/new'),'the invoice is recorded against the lesson');
select is((select payment_status::text from public.bookings where id = 'b2701000-0000-4000-8000-000000000001'),'pending','awaiting payment');
select ok(private.auto_invoice_record('b2701000-0000-4000-8000-000000000001','in_new','https://invoice.example/new'),'recording the same invoice again is harmless');
select ok(not private.auto_invoice_record('b2701000-0000-4000-8000-000000000001','in_other','https://invoice.example/other'),'but a different invoice cannot replace it');

-- Reminders: the right person gets the right one, once.
select is((select count(*)::int from private.reminder_candidates(100) where kind = 'student_review' and booking_id = 'b2707000-0000-4000-8000-000000000007' and recipient_id = 'a7270000-0000-4000-8000-000000000007'),1,'a student is asked how a lesson went, soon after it');
select is((select count(*)::int from private.reminder_candidates(100) where kind = 'student_payment_due' and booking_id = 'b2708000-0000-4000-8000-000000000008'),1,'an invoice unpaid for 4 days earns a reminder');
select is((select count(*)::int from private.reminder_candidates(100) where kind = 'student_payment_overdue' and booking_id = 'b2708000-0000-4000-8000-000000000008'),0,'but not the overdue notice yet');
select is((select count(*)::int from private.reminder_candidates(100) where kind = 'student_payment_overdue' and booking_id = 'b2709000-0000-4000-8000-000000000009'),1,'an invoice unpaid for 8 days earns the overdue notice');
select is((select count(*)::int from private.reminder_candidates(100) where kind = 'tutor_payouts_needed' and booking_id = 'b2710000-0000-4000-8000-000000000010' and recipient_id = 'bbb27000-0000-4000-8000-000000000002'),1,'a tutor without payouts is told their lesson cannot be invoiced');
select is((select count(*)::int from private.reminder_candidates(100) where booking_id = 'b2703000-0000-4000-8000-000000000003'),0,'a lesson with an open report gets no payment reminders');
select private.reminder_sent('student_payment_due','b2708000-0000-4000-8000-000000000008','a8270000-0000-4000-8000-000000000008');
select is((select count(*)::int from private.reminder_candidates(100) where kind = 'student_payment_due' and booking_id = 'b2708000-0000-4000-8000-000000000008'),0,'a reminder that was sent is not sent again');
select private.reminder_sent('student_payment_due','b2708000-0000-4000-8000-000000000008','a8270000-0000-4000-8000-000000000008');
select is((select count(*)::int from private.notification_log where booking_id = 'b2708000-0000-4000-8000-000000000008'),1,'and recording it twice is harmless');

-- Reconciliation: unpaid invoices are checked on a rotation.
select is((select count(*)::int from private.reconcile_candidates(50) where booking_id = 'b2708000-0000-4000-8000-000000000008'),1,'an invoice unpaid in the app is checked against Stripe');
select private.reconcile_checked('b2708000-0000-4000-8000-000000000008');
select is((select count(*)::int from private.reconcile_candidates(50) where booking_id = 'b2708000-0000-4000-8000-000000000008'),0,'and not again for 12 hours');
select is((select count(*)::int from private.reconcile_candidates(50) where booking_id = 'b2705000-0000-4000-8000-000000000005'),1,'an invoice sent 50 hours ago is checked too');

-- None of it is for browsers.
select ok(not exists (
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'private' and p.proname in ('auto_invoice_candidates','auto_invoice_claim_customer','auto_invoice_record','auto_invoice_failed','reminder_candidates','reminder_sent','reconcile_candidates','reconcile_checked')
    and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('service_role', p.oid, 'execute'))
), 'no browser or service-role caller can run the follow-up functions');
select * from finish();
rollback;
