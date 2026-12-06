-- Following up on payment: automatic invoicing, reminders, and reconciliation against Stripe. These are the database functions the background worker uses on its
-- hourly sweep; none is callable from a browser.
--
-- Before: a lesson was invoiced only if the tutor remembered to; a student who ignored an invoice, or whose card failed, heard nothing from the platform; and a
-- lost webhook left a lesson showing the wrong payment state for ever. Now:
-- 1. auto_invoice_candidates: completed paid lessons the tutor has not invoiced 48 hours after completion (24 hours of student review plus 24 hours for the
--    tutor), with no open report. The worker raises the invoice on the tutor's own Stripe account (a direct charge, as before), and retries with a growing
--    delay (1, 2, 4 ... up to 24 hours, at most 8 times) through invoice_attempts.
-- 2. reminder_candidates: a student is asked how the lesson went (and told they can report a problem), reminded 3 days after an invoice and again at 7 days
--    (when new lessons are held), and a tutor whose payouts are not set up is told that their lesson cannot be invoiced. Each reminder is sent once per
--    person and lesson (notification_log).
-- 3. reconcile_candidates: invoices still unpaid in the app, checked against Stripe on a rotation so a missed webhook is repaired within a day.

create table private.invoice_attempts (
  booking_id uuid primary key references public.bookings(id) on delete cascade,
  attempts integer not null default 0,
  last_error text,
  next_try_at timestamptz not null default now()
);
create table private.notification_log (
  kind text not null,
  booking_id uuid not null references public.bookings(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  sent_at timestamptz not null default now(),
  primary key (kind, booking_id, recipient_id)
);
create table private.invoice_checks (
  booking_id uuid primary key references public.bookings(id) on delete cascade,
  checked_at timestamptz not null default now()
);
alter table private.invoice_attempts enable row level security;
alter table private.notification_log enable row level security;
alter table private.invoice_checks enable row level security;
revoke all on private.invoice_attempts, private.notification_log, private.invoice_checks from public, anon, authenticated, service_role;

create function private.auto_invoice_candidates(p_limit integer) returns table (
  booking_id uuid, tutor_account text, amount_pence integer, subject text, start_time timestamptz,
  student_id uuid, student_email text, student_name text, student_customer text, auto_charge boolean, connected_customer text)
language sql stable security definer set search_path = '' as $$
  select b.id, t.stripe_account_id, b.amount_gbp_pence, b.subject::text, b.start_time, s.id, s.email, s.full_name, s.stripe_customer_id, s.auto_charge_enabled,
         (select c.customer_id from private.stripe_connected_customers c where c.student_id = s.id and c.account_id = t.stripe_account_id)
  from public.bookings b
  join public.tutor_profiles t on t.id = b.tutor_id
  join public.profiles s on s.id = b.student_id
  left join private.invoice_attempts a on a.booking_id = b.id
  where b.status = 'completed' and not b.is_trial and coalesce(b.amount_gbp_pence, 0) > 0 and b.stripe_invoice_id is null
    and private.invoice_blocker(b.id) is null
    and coalesce(b.completed_at, b.end_time) + interval '48 hours' < now()
    and t.stripe_account_id is not null
    and (a.booking_id is null or (a.attempts < 8 and a.next_try_at <= now()))
  order by coalesce(b.completed_at, b.end_time) limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

-- The student's customer on the tutor's account: first write wins, one per (student, account).
create function private.auto_invoice_claim_customer(p_student uuid, p_account text, p_customer text) returns text
language plpgsql security definer set search_path = '' as $$
declare winner text;
begin
  if p_customer is null or p_customer !~ '^cus_[A-Za-z0-9]+$' or p_account is null then raise exception 'Invalid customer' using errcode = '22023'; end if;
  insert into private.stripe_connected_customers(student_id, account_id, customer_id) values (p_student, p_account, p_customer) on conflict do nothing;
  select customer_id into winner from private.stripe_connected_customers where student_id = p_student and account_id = p_account;
  return winner;
end;
$$;

-- Records the invoice the worker raised, once, for a lesson that is still invoiceable.
create function private.auto_invoice_record(p_booking uuid, p_invoice text, p_url text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare changed integer;
begin
  update public.bookings set stripe_invoice_id = p_invoice, stripe_invoice_url = p_url, invoice_sent_at = now(), payment_status = 'pending'
   where id = p_booking and status = 'completed' and not is_trial and stripe_invoice_id is null and private.invoice_blocker(p_booking) is null;
  get diagnostics changed = row_count;
  if changed = 1 then delete from private.invoice_attempts where booking_id = p_booking; end if;
  return changed = 1 or exists(select 1 from public.bookings where id = p_booking and stripe_invoice_id = p_invoice);
end;
$$;

create function private.auto_invoice_failed(p_booking uuid, p_code text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into private.invoice_attempts(booking_id, attempts, last_error, next_try_at) values (p_booking, 1, left(coalesce(p_code, 'failed'), 60), now() + interval '1 hour')
  on conflict (booking_id) do update set attempts = private.invoice_attempts.attempts + 1, last_error = left(coalesce(p_code, 'failed'), 60),
    next_try_at = now() + least(power(2, private.invoice_attempts.attempts + 1) * interval '1 hour', interval '24 hours');
end;
$$;

create function private.reminder_candidates(p_limit integer) returns table (
  kind text, booking_id uuid, recipient_id uuid, email text, full_name text, lesson_name text, amount_pence integer, counterpart_name text)
language sql stable security definer set search_path = '' as $$
  select * from (
    select 'student_review'::text as kind, b.id as booking_id, s.id as recipient_id, s.email, s.full_name, b.lesson_name, b.amount_gbp_pence as amount_pence, tp.full_name as counterpart_name
      from public.bookings b join public.profiles s on s.id = b.student_id join public.profiles tp on tp.id = b.tutor_id
     where b.status = 'completed' and not b.is_trial and coalesce(b.amount_gbp_pence, 0) > 0 and b.student_confirmed_at is null and b.stripe_invoice_id is null
       and b.completed_at between now() - interval '23 hours' and now() - interval '30 minutes'
       and not exists (select 1 from public.lesson_reports r where r.booking_id = b.id and r.status in ('open','reviewing'))
       and not exists (select 1 from private.notification_log n where n.kind = 'student_review' and n.booking_id = b.id and n.recipient_id = s.id)
    union all
    select 'student_payment_due', b.id, s.id, s.email, s.full_name, b.lesson_name, b.amount_gbp_pence, tp.full_name
      from public.bookings b join public.profiles s on s.id = b.student_id join public.profiles tp on tp.id = b.tutor_id
     where b.stripe_invoice_id is not null and b.payment_status in ('pending','failed') and b.invoice_sent_at < now() - interval '3 days'
       and not exists (select 1 from public.lesson_reports r where r.booking_id = b.id and r.status in ('open','reviewing'))
       and not exists (select 1 from private.notification_log n where n.kind = 'student_payment_due' and n.booking_id = b.id and n.recipient_id = s.id)
    union all
    select 'student_payment_overdue', b.id, s.id, s.email, s.full_name, b.lesson_name, b.amount_gbp_pence, tp.full_name
      from public.bookings b join public.profiles s on s.id = b.student_id join public.profiles tp on tp.id = b.tutor_id
     where b.stripe_invoice_id is not null and b.payment_status in ('pending','failed') and b.invoice_sent_at < now() - interval '7 days'
       and not exists (select 1 from public.lesson_reports r where r.booking_id = b.id and r.status in ('open','reviewing'))
       and not exists (select 1 from private.notification_log n where n.kind = 'student_payment_overdue' and n.booking_id = b.id and n.recipient_id = s.id)
    union all
    select 'tutor_payouts_needed', b.id, tp.id, tp.email, tp.full_name, b.lesson_name, b.amount_gbp_pence, s.full_name
      from public.bookings b join public.profiles tp on tp.id = b.tutor_id join public.profiles s on s.id = b.student_id join public.tutor_profiles t on t.id = b.tutor_id
     where b.status = 'completed' and not b.is_trial and coalesce(b.amount_gbp_pence, 0) > 0 and b.stripe_invoice_id is null and not t.stripe_payouts_enabled
       and coalesce(b.completed_at, b.end_time) < now() - interval '30 hours'
       and not exists (select 1 from public.lesson_reports r where r.booking_id = b.id and r.status in ('open','reviewing'))
       and not exists (select 1 from private.notification_log n where n.kind = 'tutor_payouts_needed' and n.booking_id = b.id and n.recipient_id = tp.id)
  ) r order by r.booking_id limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;

create function private.reminder_sent(p_kind text, p_booking uuid, p_recipient uuid) returns void
language sql security definer set search_path = '' as $$
  insert into private.notification_log(kind, booking_id, recipient_id) values (p_kind, p_booking, p_recipient) on conflict do nothing;
$$;

create function private.reconcile_candidates(p_limit integer) returns table (booking_id uuid, invoice_id text, tutor_account text, amount_pence integer)
language sql stable security definer set search_path = '' as $$
  select b.id, b.stripe_invoice_id, t.stripe_account_id, b.amount_gbp_pence
  from public.bookings b join public.tutor_profiles t on t.id = b.tutor_id left join private.invoice_checks c on c.booking_id = b.id
  where b.stripe_invoice_id is not null and b.payment_status in ('pending','failed') and b.invoice_sent_at < now() - interval '6 hours'
    and b.invoice_sent_at > now() - interval '90 days' and t.stripe_account_id is not null and (c.checked_at is null or c.checked_at < now() - interval '12 hours')
  order by coalesce(c.checked_at, 'epoch'::timestamptz) limit least(greatest(coalesce(p_limit, 25), 1), 50);
$$;
create function private.reconcile_checked(p_booking uuid) returns void
language sql security definer set search_path = '' as $$
  insert into private.invoice_checks(booking_id, checked_at) values (p_booking, now()) on conflict (booking_id) do update set checked_at = now();
$$;

revoke all on function private.auto_invoice_candidates(integer), private.auto_invoice_claim_customer(uuid, text, text), private.auto_invoice_record(uuid, text, text),
  private.auto_invoice_failed(uuid, text), private.reminder_candidates(integer), private.reminder_sent(text, uuid, uuid), private.reconcile_candidates(integer),
  private.reconcile_checked(uuid) from public, anon, authenticated, service_role;
