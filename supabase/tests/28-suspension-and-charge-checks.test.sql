-- Pausing an account, charges on a tutor's Stripe account that are not Hybridtutors lessons, and the limit on saving a card.
begin;
create extension if not exists pgtap with schema extensions;
select plan(31);

insert into auth.users(id,email,raw_user_meta_data) values
 ('aaa28000-0000-4000-8000-000000000001','sp-student@test.local','{"role":"student","full_name":"Pausable Student"}'),
 ('bbb28000-0000-4000-8000-000000000002','sp-tutor@test.local','{"role":"tutor","full_name":"Pausable Tutor"}'),
 ('ccc28000-0000-4000-8000-000000000003','sp-student2@test.local','{"role":"student","full_name":"Other Student"}'),
 ('ddd28000-0000-4000-8000-000000000004','sp-tutor2@test.local','{"role":"tutor","full_name":"Other Tutor"}'),
 ('eee28000-0000-4000-8000-000000000005','sp-admin@test.local','{"role":"student","full_name":"Admin Person"}');
update public.profiles set role = 'admin' where id = 'eee28000-0000-4000-8000-000000000005';
insert into public.tutor_profiles(id,hourly_rate,dbs_verified) values('bbb28000-0000-4000-8000-000000000002',3500,true),('ddd28000-0000-4000-8000-000000000004',3500,true);
update public.tutor_profiles set stripe_account_id = 'acct_t28' where id = 'bbb28000-0000-4000-8000-000000000002';
insert into public.bookings(id,student_id,tutor_id,start_time,end_time,amount_gbp_pence,status,payment_status,accepted_at,accepted_via,completed_at) values
 ('b2800000-0000-4000-8000-000000000001','aaa28000-0000-4000-8000-000000000001','bbb28000-0000-4000-8000-000000000002',now()-interval '5 minutes',now()+interval '55 minutes',3500,'scheduled','pending',now(),'legacy',null),
 ('b2800000-0000-4000-8000-000000000002','aaa28000-0000-4000-8000-000000000001','bbb28000-0000-4000-8000-000000000002',now()-interval '4 days',now()-interval '4 days'+interval '1 hour',3500,'completed','pending',now(),'legacy',now()-interval '3 days');

-- Finding people and pausing them, as the admin.
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"eee28000-0000-4000-8000-000000000005","role":"authenticated"}',true);
select is((select count(*)::int from public.admin_find_users_v1('Pausable')),2,'an admin finds people by name');
select throws_ok($$select public.admin_set_suspension_v1('bbb28000-0000-4000-8000-000000000002', true, '')$$,'22023',null,'pausing needs a reason');
select throws_ok($$select public.admin_set_suspension_v1('eee28000-0000-4000-8000-000000000005', true, 'self')$$,'22023',null,'an administrator cannot be paused');
select lives_ok($$select public.admin_set_suspension_v1('bbb28000-0000-4000-8000-000000000002', true, 'Suspected fake lessons; under review.')$$,'an admin pauses a tutor with a reason');
select is((select suspended_reason from public.admin_find_users_v1('Pausable Tutor')),'Suspected fake lessons; under review.','the reason is kept for the admin');

-- The effects.
select set_config('request.jwt.claims','{"sub":"bbb28000-0000-4000-8000-000000000002","role":"authenticated"}',true);
select is(public.payment_gate_v1('b2800000-0000-4000-8000-000000000001'),'suspended','a paused tutor''s lessons are held');
select is(public.start_booking_lesson('b2800000-0000-4000-8000-000000000001'),false,'and cannot be started');
select is(public.invoice_blocker_v1('b2800000-0000-4000-8000-000000000002'),'suspended','and cannot be invoiced');
select throws_ok($$update public.profiles set suspended_at = null, suspended_reason = null where id = 'bbb28000-0000-4000-8000-000000000002'$$,'42501',null,'a paused person cannot lift their own pause');
select is((select suspended_at is not null from public.my_profile),true,'they are told it is paused');
select set_config('request.jwt.claims','{"sub":"aaa28000-0000-4000-8000-000000000001","role":"authenticated"}',true);
select throws_ok($$select public.admin_set_suspension_v1('bbb28000-0000-4000-8000-000000000002', false, null)$$,'42501',null,'only an admin can resume an account');
select is((select count(*)::int from public.admin_find_users_v1('Pausable')),0,'and only an admin can search people');
reset role;
select throws_ok($$insert into public.lesson_requests(student_id,tutor_id,subject,exam_board,requested_start_time,requested_end_time) values ('ccc28000-0000-4000-8000-000000000003','bbb28000-0000-4000-8000-000000000002','Physics','AQA',now()+interval '2 days',now()+interval '2 days 1 hour')$$,'22023',null,'nobody can send a paused tutor a lesson request');
select throws_ok($$insert into public.bookings(student_id,tutor_id,start_time,end_time,amount_gbp_pence) values ('ccc28000-0000-4000-8000-000000000003','bbb28000-0000-4000-8000-000000000002',now()+interval '3 days',now()+interval '3 days 1 hour',3500)$$,'HT003',null,'or be given a new lesson with them');
set local role anon;
select is((select count(*)::int from public.tutor_profiles where id = 'bbb28000-0000-4000-8000-000000000002'),0,'a paused tutor is not in public search');
select is((select count(*)::int from public.tutor_profiles where id = 'ddd28000-0000-4000-8000-000000000004'),1,'other tutors still are');
reset role;
select cmp_ok((select count(*)::int from private.audit_events where object_type = 'profiles' and object_id = 'bbb28000-0000-4000-8000-000000000002' and after ? 'suspended_at'),'>=',1,'the pause is in the audit trail');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"eee28000-0000-4000-8000-000000000005","role":"authenticated"}',true);
select lives_ok($$select public.admin_set_suspension_v1('bbb28000-0000-4000-8000-000000000002', false, null)$$,'an admin resumes the account');
select set_config('request.jwt.claims','{"sub":"bbb28000-0000-4000-8000-000000000002","role":"authenticated"}',true);
select is(public.start_booking_lesson('b2800000-0000-4000-8000-000000000001'),true,'and the tutor can start lessons again');
reset role;

-- Unexpected charges on a tutor's account.
insert into private.stripe_connected_customers(student_id, account_id, customer_id) values ('aaa28000-0000-4000-8000-000000000001','acct_t28','cus_t28');
update public.bookings set stripe_invoice_id = 'in_ours28', invoice_sent_at = now() where id = 'b2800000-0000-4000-8000-000000000002';
select is(private.record_charge_check('ch_ours','acct_t28','cus_t28','in_ours28',3500,false),'ours','a charge for an invoice Hybridtutors recorded is expected');
select is(private.record_charge_check('ch_other','acct_t28','cus_not_ours',null,5000,false),'ignored','a charge for someone who is not our student is none of our business');
select is(private.record_charge_check('ch_direct','acct_t28','cus_t28',null,9900,false),'alerted','a charge on our student''s customer with no invoice is raised to the owner');
select is(private.record_charge_check('ch_direct','acct_t28','cus_t28',null,9900,false),'duplicate','and only once');
select is(private.record_charge_check('ch_wait','acct_t28','cus_t28','in_unknown',3500,false),'retry','an invoice we have not recorded yet is waited for');
select is(private.record_charge_check('ch_wait','acct_t28','cus_t28','in_unknown',3500,true),'alerted','and is raised once the waiting is over');
select is((select type from public.payment_alerts where stripe_object_id = 'ch_direct'),'unexpected_charge','as an unexpected charge');

-- The limit on saving a card.
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"ccc28000-0000-4000-8000-000000000003","role":"authenticated"}',true);
select lives_ok($$select public.claim_billing_setup_v1()$$,'a person can start saving a card');
select lives_ok($$select public.claim_billing_setup_v1()$$,'again');
select lives_ok($$select public.claim_billing_setup_v1()$$,'and a third time');
select throws_ok($$select public.claim_billing_setup_v1()$$,'HT004',null,'but not a fourth within a day');
select set_config('request.jwt.claims','{"sub":"aaa28000-0000-4000-8000-000000000001","role":"authenticated"}',true);
select lives_ok($$select public.claim_billing_setup_v1()$$,'and someone else is not affected');
reset role;
select * from finish();
rollback;
