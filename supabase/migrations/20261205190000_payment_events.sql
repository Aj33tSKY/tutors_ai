-- Refunds, disputes, voided and uncollectible invoices, and a payments ledger.
--
-- Before: only invoice.paid, invoice.payment_failed and invoice.payment_action_required were handled. A refunded lesson still said "Paid"; a dispute, a void
-- or an invoice written off in the tutor's own Stripe dashboard left no trace in the app; nothing said which account an event came from.
-- Now, for each of those events (received through the signed webhook and applied by the worker):
-- 1. private.payment_ledger records it once (append-only, unique per type and Stripe object, so a replay changes nothing).
-- 2. public.payment_alerts puts it in front of the owner (admin only, resolved with a note, audited).
-- 3. A full refund marks the lesson refunded; an invoice marked uncollectible marks it failed.
-- 4. A Connect event must come from the tutor's own Stripe account; one that does not is recorded as 'suspicious_event' and changes nothing.
-- admin_event_backlog_v1 shows events the worker could not apply (the dead-letter queue).

create table private.payment_ledger (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  booking_id uuid,
  type text not null check (type in ('refunded','partially_refunded','dispute_opened','dispute_won','dispute_lost','invoice_voided','invoice_uncollectible','suspicious_event')),
  amount_pence integer check (amount_pence is null or amount_pence >= 0),
  currency text not null default 'gbp',
  stripe_object_id text not null,
  stripe_account_id text,
  invoice_id text,
  unique (type, stripe_object_id)
);
alter table private.payment_ledger enable row level security;
revoke all on private.payment_ledger from public, anon, authenticated, service_role;
create trigger payment_ledger_no_change before update or delete on private.payment_ledger for each row execute function private.audit_events_immutable();
create trigger payment_ledger_no_truncate before truncate on private.payment_ledger for each statement execute function private.audit_events_immutable();

create table public.payment_alerts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  type text not null check (type in ('refunded','partially_refunded','dispute_opened','dispute_won','dispute_lost','invoice_voided','invoice_uncollectible','suspicious_event')),
  booking_id uuid references public.bookings(id) on delete set null,
  invoice_id text,
  amount_pence integer,
  stripe_object_id text not null,
  status text not null default 'open' check (status in ('open','resolved')),
  admin_note text check (admin_note is null or char_length(admin_note) <= 1000),
  resolved_at timestamptz,
  unique (type, stripe_object_id)
);
alter table public.payment_alerts enable row level security;
revoke all on public.payment_alerts from public, anon, authenticated;
create index payment_alerts_open_idx on public.payment_alerts (created_at desc) where status = 'open';
-- Rows are read only through the admin functions below (no table privilege is granted); the policy states who the rows belong to.
create policy "admins read payment alerts" on public.payment_alerts for select to authenticated using ((select private.app_current_role()) = 'admin'::public.user_role);

-- Applies one normalized Stripe event. Returns 'applied' the first time, 'duplicate' on a replay. Called by the worker only.
create function private.record_payment_event(p_type text, p_object text, p_account text, p_invoice text, p_amount integer) returns text
language plpgsql security definer set search_path = '' as $$
declare b public.bookings; kind text := p_type; tutor_account text; ledger_id bigint;
begin
  if p_type not in ('refunded','partially_refunded','dispute_opened','dispute_won','dispute_lost','invoice_voided','invoice_uncollectible') then
    raise exception 'Unsupported payment event' using errcode = '22023'; end if;
  if p_invoice is not null then select * into b from public.bookings where stripe_invoice_id = p_invoice; end if;
  if b.id is not null and p_account is not null then
    select stripe_account_id into tutor_account from public.tutor_profiles where id = b.tutor_id;
    if tutor_account is distinct from p_account then kind := 'suspicious_event'; end if;
  end if;
  insert into private.payment_ledger(booking_id, type, amount_pence, stripe_object_id, stripe_account_id, invoice_id)
  values (b.id, kind, p_amount, p_object, p_account, p_invoice) on conflict (type, stripe_object_id) do nothing returning id into ledger_id;
  if ledger_id is null then return 'duplicate'; end if;
  insert into public.payment_alerts(type, booking_id, invoice_id, amount_pence, stripe_object_id) values (kind, b.id, p_invoice, p_amount, p_object) on conflict (type, stripe_object_id) do nothing;
  if b.id is not null then
    if kind = 'refunded' then update public.bookings set payment_status = 'refunded' where id = b.id;
    elsif kind = 'invoice_uncollectible' then update public.bookings set payment_status = 'failed' where id = b.id and payment_status = 'pending'; end if;
  end if;
  return 'applied';
end;
$$;
revoke all on function private.record_payment_event(text, text, text, text, integer) from public, anon, authenticated, service_role;

-- Admin: the alerts, and resolving one with a note.
create function private.admin_payment_alerts_v1(p_include_closed boolean) returns table (
  id uuid, created_at timestamptz, type text, status text, amount_pence integer, invoice_id text, stripe_object_id text, admin_note text, resolved_at timestamptz,
  booking_id uuid, lesson_name text, start_time timestamptz, tutor_name text, student_name text, payment_status text)
language sql stable security definer set search_path = '' as $$
  select a.id, a.created_at, a.type, a.status, a.amount_pence, a.invoice_id, a.stripe_object_id, a.admin_note, a.resolved_at,
         a.booking_id, b.lesson_name, b.start_time, tp.full_name, sp.full_name, b.payment_status::text
  from public.payment_alerts a
  left join public.bookings b on b.id = a.booking_id
  left join public.profiles tp on tp.id = b.tutor_id
  left join public.profiles sp on sp.id = b.student_id
  where private.app_current_role() = 'admin'::public.user_role and (coalesce(p_include_closed, false) or a.status = 'open')
  order by (a.status = 'open') desc, a.created_at desc limit 200;
$$;
revoke all on function private.admin_payment_alerts_v1(boolean) from public, anon, authenticated, service_role;
grant execute on function private.admin_payment_alerts_v1(boolean) to authenticated;
create function public.admin_payment_alerts_v1(p_include_closed boolean default false) returns table (
  id uuid, created_at timestamptz, type text, status text, amount_pence integer, invoice_id text, stripe_object_id text, admin_note text, resolved_at timestamptz,
  booking_id uuid, lesson_name text, start_time timestamptz, tutor_name text, student_name text, payment_status text)
language sql stable security invoker set search_path = '' as $$ select * from private.admin_payment_alerts_v1(p_include_closed); $$;
revoke all on function public.admin_payment_alerts_v1(boolean) from public, anon;
grant execute on function public.admin_payment_alerts_v1(boolean) to authenticated;

create function private.admin_resolve_payment_alert_v1(p_id uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if private.app_current_role() is distinct from 'admin'::public.user_role then raise exception 'Admin required' using errcode = '42501'; end if;
  if note is null or char_length(note) > 1000 then raise exception 'Add a short note (up to 1000 characters) saying what was done' using errcode = '22023'; end if;
  update public.payment_alerts set status = 'resolved', admin_note = note, resolved_at = now() where id = p_id and status = 'open';
  if not found then raise exception 'Alert not found' using errcode = 'P0002'; end if;
end;
$$;
revoke all on function private.admin_resolve_payment_alert_v1(uuid, text) from public, anon, authenticated, service_role;
grant execute on function private.admin_resolve_payment_alert_v1(uuid, text) to authenticated;
create function public.admin_resolve_payment_alert_v1(p_id uuid, p_note text) returns void
language sql security invoker set search_path = '' as $$ select private.admin_resolve_payment_alert_v1(p_id, p_note); $$;
revoke all on function public.admin_resolve_payment_alert_v1(uuid, text) from public, anon;
grant execute on function public.admin_resolve_payment_alert_v1(uuid, text) to authenticated;

-- Admin: events the worker could not apply (retries exhausted), so a stuck payment is not silent.
create function private.admin_event_backlog_v1() returns table (provider text, dead bigint, pending bigint, oldest timestamptz)
language sql stable security definer set search_path = '' as $$
  select b.provider, b.dead, b.pending, b.oldest from private.provider_event_backlog b where private.app_current_role() = 'admin'::public.user_role;
$$;
revoke all on function private.admin_event_backlog_v1() from public, anon, authenticated, service_role;
grant execute on function private.admin_event_backlog_v1() to authenticated;
create function public.admin_event_backlog_v1() returns table (provider text, dead bigint, pending bigint, oldest timestamptz)
language sql stable security invoker set search_path = '' as $$ select * from private.admin_event_backlog_v1(); $$;
revoke all on function public.admin_event_backlog_v1() from public, anon;
grant execute on function public.admin_event_backlog_v1() to authenticated;

create trigger audit_payment_alerts after insert or update on public.payment_alerts
for each row execute function private.audit_row_change('type', 'booking_id', 'status', 'admin_note');
