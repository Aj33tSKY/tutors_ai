-- Profile privacy.
--
-- Before: the policy "profiles are readable by authenticated users" was `using (true)` and there were no column privileges, so anyone with an account
-- (sign-up needs only an email) could list every user's email address and Stripe customer id, including students under 18, and a tutor could collect
-- any student's contact details without a relationship. The visitor policy for approved tutors also returned each tutor's email to anyone holding the
-- public key. Contact details are the raw material of off-platform payment, so this is a fee-leakage and a safeguarding problem as well as a privacy one.
--
-- After:
-- 1. Row rule: you can read a profile row only for yourself, for an admin, for an approved tutor (listed publicly anyway), or for someone you have a
--    lesson, a lesson request or a conversation with.
-- 2. Column rule: even then only the public columns (id, role, full_name, avatar_url, created_at, role_confirmed). email, stripe_customer_id and
--    auto_charge_enabled can no longer be selected by the client roles at all.
-- 3. Narrow, checked ways to read what the app genuinely needs: my_profile (your own full row), admin_profile_emails (admins only), and
--    invoice_student_v1 (the booked tutor, for one booking, to raise an invoice on the server; it is never returned to the browser).
-- The service role is unaffected.

create function private.can_see_profile(p_target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and (
    p_target = auth.uid()
    or private.app_current_role() = 'admin'::public.user_role
    or exists (select 1 from public.tutor_profiles tp where tp.id = p_target and tp.dbs_verified and not tp.is_demo)
    or exists (select 1 from public.bookings b where (b.student_id = auth.uid() and b.tutor_id = p_target) or (b.tutor_id = auth.uid() and b.student_id = p_target))
    or exists (select 1 from public.lesson_requests r where (r.student_id = auth.uid() and r.tutor_id = p_target) or (r.tutor_id = auth.uid() and r.student_id = p_target))
    or exists (select 1 from public.direct_conversations c where (c.student_id = auth.uid() and c.tutor_id = p_target) or (c.tutor_id = auth.uid() and c.student_id = p_target))
  );
$$;
revoke all on function private.can_see_profile(uuid) from public, anon, authenticated, service_role;
grant execute on function private.can_see_profile(uuid) to authenticated;

drop policy if exists "profiles are readable by authenticated users" on public.profiles;
create policy "profiles are visible to people with a relationship"
on public.profiles for select to authenticated
using ((select private.can_see_profile(id)));

revoke select on public.profiles from anon, authenticated;
grant select (id, role, full_name, avatar_url, created_at, role_confirmed) on public.profiles to anon, authenticated;

-- Your own full row (including email and billing ids). A definer view filtered on the caller; the security barrier stops a crafted predicate leaking rows.
create view public.my_profile with (security_barrier = true) as
  select id, role, role_confirmed, full_name, email, avatar_url, stripe_customer_id, auto_charge_enabled, created_at
  from public.profiles where id = auth.uid();
revoke all on public.my_profile from public, anon, authenticated;
grant select on public.my_profile to authenticated;

-- Admins only: the email addresses they need to contact tutors awaiting approval.
create view public.admin_profile_emails with (security_barrier = true) as
  select id, email from public.profiles where private.app_current_role() = 'admin'::public.user_role;
revoke all on public.admin_profile_emails from public, anon, authenticated;
grant select on public.admin_profile_emails to authenticated;

-- The booked tutor, for one of their own bookings, gets what the server needs to raise an invoice. The API uses it internally and never sends it on.
create function private.invoice_student_v1(p_booking_id uuid)
returns table (id uuid, email text, full_name text, stripe_customer_id text, auto_charge_enabled boolean)
language sql stable security definer set search_path = '' as $$
  select p.id, p.email, p.full_name, p.stripe_customer_id, p.auto_charge_enabled
  from public.bookings b join public.profiles p on p.id = b.student_id
  where b.id = p_booking_id and b.tutor_id = auth.uid() and private.app_current_role() = 'tutor'::public.user_role;
$$;
revoke all on function private.invoice_student_v1(uuid) from public, anon, authenticated, service_role;
grant execute on function private.invoice_student_v1(uuid) to authenticated;
create function public.invoice_student_v1(p_booking_id uuid)
returns table (id uuid, email text, full_name text, stripe_customer_id text, auto_charge_enabled boolean)
language sql stable security invoker set search_path = '' as $$ select * from private.invoice_student_v1(p_booking_id); $$;
revoke all on function public.invoice_student_v1(uuid) from public, anon;
grant execute on function public.invoice_student_v1(uuid) to authenticated;
