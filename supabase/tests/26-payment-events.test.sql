-- Refunds, disputes, voids and write-offs from Stripe: recorded once in an append-only ledger, shown to the owner as alerts, with the lesson's payment state
-- updated for a full refund or an uncollectible invoice. Events from the wrong Stripe account change nothing.
begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

insert into auth.users(id,email,raw_user_meta_data) values
 ('aaa26000-0000-4000-8000-000000000001','pe-student@test.local','{"role":"student","full_name":"Student"}'),
 ('bbb26000-0000-4000-8000-000000000002','pe-tutor@test.local','{"role":"tutor","full_name":"Tutor"}'),
 ('eee26000-0000-4000-8000-000000000005','pe-admin@test.local','{"role":"student","full_name":"Admin"}');
update public.profiles set role = 'admin' where id = 'eee26000-0000-4000-8000-000000000005';
insert into public.tutor_profiles(id,hourly_rate) values('bbb26000-0000-4000-8000-000000000002',3500);
update public.tutor_profiles set stripe_account_id = 'acct_tutor' where id = 'bbb26000-0000-4000-8000-000000000002';
insert into public.bookings(id,student_id,tutor_id,start_time,end_time,amount_gbp_pence,status,payment_status,completed_at,stripe_invoice_id,invoice_sent_at) values
 ('b2600000-0000-4000-8000-000000000001','aaa26000-0000-4000-8000-000000000001','bbb26000-0000-4000-8000-000000000002',now()-interval '5 days',now()-interval '5 days'+interval '1 hour',3500,'completed','paid',now()-interval '4 days','in_a',now()-interval '3 days'),
 ('b2600000-0000-4000-8000-000000000002','aaa26000-0000-4000-8000-000000000001','bbb26000-0000-4000-8000-000000000002',now()-interval '6 days',now()-interval '6 days'+interval '1 hour',3500,'completed','pending',now()-interval '5 days','in_b',now()-interval '2 days'),
 ('b2600000-0000-4000-8000-000000000003','aaa26000-0000-4000-8000-000000000001','bbb26000-0000-4000-8000-000000000002',now()-interval '7 days',now()-interval '7 days'+interval '1 hour',3500,'completed','pending',now()-interval '6 days','in_c',now()-interval '2 days');

select is(private.record_payment_event('refunded','ch_1','acct_tutor','in_a',3500),'applied','a full refund is applied');
select is((select payment_status::text from public.bookings where id='b2600000-0000-4000-8000-000000000001'),'refunded','and marks the lesson refunded');
select is(private.record_payment_event('refunded','ch_1','acct_tutor','in_a',3500),'duplicate','a replay of the same event changes nothing');
select is((select count(*)::int from public.payment_alerts where stripe_object_id='ch_1'),1,'and raises one alert only');
select is(private.record_payment_event('partially_refunded','ch_2','acct_tutor','in_b',1000),'applied','a partial refund is recorded');
select is((select payment_status::text from public.bookings where id='b2600000-0000-4000-8000-000000000002'),'pending','but does not change the lesson''s state');
select is(private.record_payment_event('invoice_uncollectible','in_c','acct_tutor','in_c',3500),'applied','an invoice written off as uncollectible is recorded');
select is((select payment_status::text from public.bookings where id='b2600000-0000-4000-8000-000000000003'),'failed','and the lesson is marked failed');
select is(private.record_payment_event('refunded','ch_evil','acct_evil','in_b',3500),'applied','an event from another Stripe account is recorded');
select is((select type from public.payment_alerts where stripe_object_id='ch_evil'),'suspicious_event','as a suspicious event');
select is((select payment_status::text from public.bookings where id='b2600000-0000-4000-8000-000000000002'),'pending','and changes nothing about the lesson');
select is(private.record_payment_event('dispute_opened','dp_1','acct_tutor','in_missing',3500),'applied','a dispute for an invoice the app does not know is still recorded');
select is((select booking_id from public.payment_alerts where stripe_object_id='dp_1'),null,'without a lesson');
select throws_ok($$select private.record_payment_event('made_up','x','acct_tutor','in_a',1)$$,'22023',null,'an unsupported event type is refused');
select throws_ok($$update private.payment_ledger set amount_pence = 1$$,'42501',null,'the ledger cannot be changed');
select throws_ok($$delete from private.payment_ledger$$,'42501',null,'or deleted from');

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"aaa26000-0000-4000-8000-000000000001","role":"authenticated"}',true);
select is((select count(*)::int from public.admin_payment_alerts_v1()),0,'a student sees no alerts');
select throws_ok($$select public.admin_resolve_payment_alert_v1(gen_random_uuid(),'ok')$$,'42501',null,'and cannot resolve one');
select throws_ok($$select count(*) from public.payment_alerts$$,'42501',null,'nor read the table directly');
select set_config('request.jwt.claims','{"sub":"eee26000-0000-4000-8000-000000000005","role":"authenticated"}',true);
select cmp_ok((select count(*)::int from public.admin_payment_alerts_v1()),'>=',5,'an admin sees the open alerts');
select is((select tutor_name from public.admin_payment_alerts_v1() where stripe_object_id='ch_1'),'Tutor','with the people involved');
select throws_ok($$select public.admin_resolve_payment_alert_v1((select id from public.admin_payment_alerts_v1() where stripe_object_id='ch_1'),'')$$,'22023',null,'closing an alert needs a note');
select lives_ok($$select public.admin_resolve_payment_alert_v1((select id from public.admin_payment_alerts_v1() where stripe_object_id='ch_1'),'Refunded at the tutor''s request after a no-show.')$$,'an admin closes it with a note');
select is((select count(*)::int from public.admin_payment_alerts_v1() where stripe_object_id='ch_1'),0,'it leaves the open list');
select is((select count(*)::int from public.admin_payment_alerts_v1(true) where stripe_object_id='ch_1' and status='resolved'),1,'and stays in the history');
select lives_ok($$select * from public.admin_event_backlog_v1()$$,'an admin can read the stuck-event backlog');
reset role;
select cmp_ok((select count(*)::int from private.audit_events where object_type='payment_alerts' and action='update'),'>=',1,'closing an alert is in the audit trail');
select * from finish();
rollback;
