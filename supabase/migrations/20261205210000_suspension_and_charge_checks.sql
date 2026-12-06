-- Suspension, and detection of charges on a tutor's Stripe account that did not come from a Hybridtutors lesson.
--
-- 1. Suspension (finding F-13). The owner can pause an account without deleting anything: a suspended tutor drops out of public search, and a suspended
--    tutor or student cannot send or receive lesson requests, be given new lessons, or start lessons; a suspended tutor's lessons cannot be invoiced (so a
--    suspected fake lesson is not billed) until the owner lifts the pause. The reason is kept, and every change is in the audit trail. A paused person can
--    still sign in and read their own data, and is told why on their dashboard. Admins find people by name or email and pause or resume them.
-- 2. Unexpected charges (finding F-03). Under direct charges the tutor controls the Stripe account that holds the student's cloned card, so the platform cannot
--    stop a tutor charging it directly. It can see it: every successful charge on a tutor's account for one of our students that is not a Hybridtutors invoice
--    becomes a Payment alert. (The worker looks the invoice up from Stripe; an invoice not recorded in the app after several tries counts as unexpected.)

alter table public.profiles add column suspended_at timestamptz;
alter table public.profiles add column suspended_reason text check (suspended_reason is null or char_length(suspended_reason) <= 500);
alter table public.tutor_profiles add column suspended boolean not null default false;

create function private.is_suspended(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = p_user and suspended_at is not null);
$$;
revoke all on function private.is_suspended(uuid) from public, anon, authenticated, service_role;

-- Clients cannot suspend or un-suspend themselves.
create function private.protect_suspension() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') and (to_jsonb(new) ->> 'suspended_at' is distinct from to_jsonb(old) ->> 'suspended_at'
      or to_jsonb(new) ->> 'suspended_reason' is distinct from to_jsonb(old) ->> 'suspended_reason' or to_jsonb(new) ->> 'suspended' is distinct from to_jsonb(old) ->> 'suspended') then
    raise exception 'Suspension is managed by the platform' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger protect_suspension before update on public.profiles for each row execute function private.protect_suspension();
create trigger protect_suspension before update on public.tutor_profiles for each row execute function private.protect_suspension();

-- A suspended tutor is not listed; people who already have a lesson, request or conversation with them still see them.
alter policy "verified real tutors are publicly readable" on public.tutor_profiles using (dbs_verified and not is_demo and not suspended);
alter policy "approved tutor names are publicly readable" on public.profiles using (role = 'tutor' and exists (
  select 1 from public.tutor_profiles tp where tp.id = profiles.id and tp.dbs_verified and not tp.is_demo and not tp.suspended));
create or replace function private.can_see_profile(p_target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and (
    p_target = auth.uid()
    or private.app_current_role() = 'admin'::public.user_role
    or exists (select 1 from public.tutor_profiles tp where tp.id = p_target and tp.dbs_verified and not tp.is_demo and not tp.suspended)
    or exists (select 1 from public.bookings b where (b.student_id = auth.uid() and b.tutor_id = p_target) or (b.tutor_id = auth.uid() and b.student_id = p_target))
    or exists (select 1 from public.lesson_requests r where (r.student_id = auth.uid() and r.tutor_id = p_target) or (r.tutor_id = auth.uid() and r.student_id = p_target))
    or exists (select 1 from public.direct_conversations c where (c.student_id = auth.uid() and c.tutor_id = p_target) or (c.tutor_id = auth.uid() and c.student_id = p_target))
  );
$$;

-- No new requests or lessons involving a suspended person.
create function private.refuse_suspended_requests() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if private.is_suspended(new.student_id) or private.is_suspended(new.tutor_id) then raise exception 'account_suspended' using errcode = '22023'; end if;
  return new;
end;
$$;
create trigger refuse_suspended_requests before insert on public.lesson_requests for each row execute function private.refuse_suspended_requests();
create function private.refuse_suspended_bookings() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if private.is_suspended(new.student_id) or private.is_suspended(new.tutor_id) then raise exception 'account_suspended' using errcode = 'HT003'; end if;
  return new;
end;
$$;
create trigger refuse_suspended_bookings before insert on public.bookings for each row execute function private.refuse_suspended_bookings();
revoke all on function private.refuse_suspended_requests(), private.refuse_suspended_bookings() from public, anon, authenticated, service_role;

-- Starting a lesson and invoicing one both stop for a suspended person (the payment gate and the invoice blocker are checked by those functions).
create or replace function private.payment_gate(p_tutor uuid, p_student uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when private.is_suspended(p_tutor) or private.is_suspended(p_student) then 'suspended'
    when exists (select 1 from public.bookings b where b.tutor_id = p_tutor and b.student_id = p_student and b.status = 'completed' and not b.is_trial
        and coalesce(b.amount_gbp_pence, 0) > 0 and b.stripe_invoice_id is null and coalesce(b.completed_at, b.end_time) + interval '72 hours' < now()
        and not exists (select 1 from public.lesson_reports r where r.booking_id = b.id and r.status in ('open','reviewing'))) then 'invoice_due'
    when exists (select 1 from public.bookings b where b.tutor_id = p_tutor and b.student_id = p_student and b.stripe_invoice_id is not null
        and b.payment_status in ('pending','failed') and b.invoice_sent_at < now() - interval '7 days'
        and not exists (select 1 from public.lesson_reports r where r.booking_id = b.id and r.status in ('open','reviewing'))) then 'payment_overdue'
    else null end;
$$;
create or replace function private.invoice_blocker(p_booking uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when b.status <> 'completed' then 'not_completed'
    when private.is_suspended(b.tutor_id) then 'suspended'
    when exists (select 1 from public.lesson_reports r where r.booking_id = b.id and r.status in ('open','reviewing')) then 'reported'
    when b.student_confirmed_at is null and now() < coalesce(b.completed_at, b.end_time) + interval '24 hours' then 'review_window'
    else null end
  from public.bookings b where b.id = p_booking;
$$;

-- Admin: find people, and pause or resume an account.
create function private.admin_find_users_v1(p_query text) returns table (
  id uuid, full_name text, email text, role text, created_at timestamptz, suspended_at timestamptz, suspended_reason text, lessons bigint, open_reports bigint)
language sql stable security definer set search_path = '' as $$
  select p.id, p.full_name, p.email, p.role::text, p.created_at, p.suspended_at, p.suspended_reason,
         (select count(*) from public.bookings b where b.student_id = p.id or b.tutor_id = p.id),
         (select count(*) from public.lesson_reports r where r.reporter_id = p.id and r.status in ('open','reviewing'))
  from public.profiles p
  where private.app_current_role() = 'admin'::public.user_role and char_length(btrim(coalesce(p_query, ''))) >= 2
    and (p.full_name ilike '%' || btrim(p_query) || '%' or p.email ilike '%' || btrim(p_query) || '%')
  order by p.created_at desc limit 20;
$$;
revoke all on function private.admin_find_users_v1(text) from public, anon, authenticated, service_role;
grant execute on function private.admin_find_users_v1(text) to authenticated;
create function public.admin_find_users_v1(p_query text) returns table (
  id uuid, full_name text, email text, role text, created_at timestamptz, suspended_at timestamptz, suspended_reason text, lessons bigint, open_reports bigint)
language sql stable security invoker set search_path = '' as $$ select * from private.admin_find_users_v1(p_query); $$;
revoke all on function public.admin_find_users_v1(text) from public, anon;
grant execute on function public.admin_find_users_v1(text) to authenticated;

create function private.admin_set_suspension_v1(p_user uuid, p_suspend boolean, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare reason text := nullif(btrim(coalesce(p_reason, '')), ''); target public.profiles;
begin
  if private.app_current_role() is distinct from 'admin'::public.user_role then raise exception 'Admin required' using errcode = '42501'; end if;
  select * into target from public.profiles where id = p_user;
  if not found then raise exception 'Person not found' using errcode = 'P0002'; end if;
  if target.id = auth.uid() or target.role = 'admin' then raise exception 'An administrator cannot be paused here' using errcode = '22023'; end if;
  if p_suspend and (reason is null or char_length(reason) > 500) then raise exception 'Give a reason (up to 500 characters)' using errcode = '22023'; end if;
  update public.profiles set suspended_at = case when p_suspend then now() else null end, suspended_reason = case when p_suspend then reason else null end where id = p_user;
  update public.tutor_profiles set suspended = p_suspend where id = p_user;
end;
$$;
revoke all on function private.admin_set_suspension_v1(uuid, boolean, text) from public, anon, authenticated, service_role;
grant execute on function private.admin_set_suspension_v1(uuid, boolean, text) to authenticated;
create function public.admin_set_suspension_v1(p_user uuid, p_suspend boolean, p_reason text default null) returns void
language sql security invoker set search_path = '' as $$ select private.admin_set_suspension_v1(p_user, p_suspend, p_reason); $$;
revoke all on function public.admin_set_suspension_v1(uuid, boolean, text) from public, anon;
grant execute on function public.admin_set_suspension_v1(uuid, boolean, text) to authenticated;

drop trigger if exists audit_profiles on public.profiles;
create trigger audit_profiles after insert or update on public.profiles
for each row execute function private.audit_row_change('role', 'role_confirmed', '!email', '!stripe_customer_id', 'auto_charge_enabled', 'suspended_at', 'suspended_reason');
drop trigger if exists audit_tutor_profiles on public.tutor_profiles;
create trigger audit_tutor_profiles after insert or update on public.tutor_profiles
for each row execute function private.audit_row_change('hourly_rate', 'dbs_verified', 'is_demo', '!stripe_account_id', 'stripe_payouts_enabled', 'accepting_enquiries', 'suspended');

-- Unexpected charges on a tutor's account.
alter table private.payment_ledger drop constraint if exists payment_ledger_type_check;
alter table private.payment_ledger add constraint payment_ledger_type_check check (type in
  ('refunded','partially_refunded','dispute_opened','dispute_won','dispute_lost','invoice_voided','invoice_uncollectible','suspicious_event','unexpected_charge'));
alter table public.payment_alerts drop constraint if exists payment_alerts_type_check;
alter table public.payment_alerts add constraint payment_alerts_type_check check (type in
  ('refunded','partially_refunded','dispute_opened','dispute_won','dispute_lost','invoice_voided','invoice_uncollectible','suspicious_event','unexpected_charge'));

-- 'ours' (an invoice Hybridtutors recorded), 'retry' (the invoice is not recorded yet: the webhook can beat the request that records it), 'ignored' (not one of
-- our students), 'alerted' or 'duplicate'. After enough retries (p_final) an invoice that is still not recorded counts as unexpected.
create function private.record_charge_check(p_charge text, p_account text, p_customer text, p_invoice text, p_amount integer, p_final boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare ledger_id bigint;
begin
  if p_invoice is not null and exists (select 1 from public.bookings where stripe_invoice_id = p_invoice) then return 'ours'; end if;
  if p_invoice is not null and not coalesce(p_final, false) then return 'retry'; end if;
  if p_customer is null or p_account is null or not exists (select 1 from private.stripe_connected_customers c where c.customer_id = p_customer and c.account_id = p_account) then return 'ignored'; end if;
  insert into private.payment_ledger(booking_id, type, amount_pence, stripe_object_id, stripe_account_id, invoice_id)
  values (null, 'unexpected_charge', p_amount, p_charge, p_account, p_invoice) on conflict (type, stripe_object_id) do nothing returning id into ledger_id;
  if ledger_id is null then return 'duplicate'; end if;
  insert into public.payment_alerts(type, invoice_id, amount_pence, stripe_object_id) values ('unexpected_charge', p_invoice, p_amount, p_charge) on conflict (type, stripe_object_id) do nothing;
  return 'alerted';
end;
$$;
revoke all on function private.record_charge_check(text, text, text, text, integer, boolean) from public, anon, authenticated, service_role;

-- A person's own view now says whether their account is paused (the reason stays with the admin).
create or replace view public.my_profile with (security_barrier = true) as
  select id, role, role_confirmed, full_name, email, avatar_url, stripe_customer_id, auto_charge_enabled, created_at, suspended_at
  from public.profiles where id = auth.uid();
