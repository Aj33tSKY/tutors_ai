-- Reports, the review window before a lesson can be invoiced, and the admin tools to handle reports.
--
-- Before: a tutor could invoice the moment a lesson was marked complete, and neither person had a way to tell the platform that something went wrong (a lesson
-- that was not delivered, a no-show, a wrong charge, a request to pay outside the platform, a safeguarding worry). Now:
-- 1. bookings.completed_at and bookings.student_confirmed_at. After a lesson completes the student has 24 hours to say "all good" (which lets the tutor
--    invoice at once) or to report a problem. Until the 24 hours pass or the student confirms, the lesson cannot be invoiced.
-- 2. lesson_reports: either participant can report a problem on their lesson with a category and a description (20 to 2000 characters, at most 5 reports a
--    day each). While a report on a lesson is open or being reviewed, that lesson cannot be invoiced. Only admins can resolve or dismiss a report.
-- 3. Admin functions to list reports (with the people and the lesson) and to resolve them, audited by the audit trail.
-- The invoice gate runs before the payment provider is called, and again when the invoice is recorded.

alter table public.bookings add column completed_at timestamptz;
alter table public.bookings add column student_confirmed_at timestamptz;
update public.bookings set completed_at = end_time where status = 'completed';

create table public.lesson_reports (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  category text not null check (category in ('not_delivered','tutor_no_show','student_no_show','quality','wrong_charge','off_platform_request','safety','other')),
  description text not null check (char_length(description) between 20 and 2000),
  status text not null default 'open' check (status in ('open','reviewing','resolved','dismissed')),
  admin_note text check (admin_note is null or char_length(admin_note) <= 1000),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index lesson_reports_booking_idx on public.lesson_reports (booking_id, status);
create index lesson_reports_open_idx on public.lesson_reports (created_at desc) where status in ('open','reviewing');
create unique index lesson_reports_one_open_per_reporter on public.lesson_reports (booking_id, reporter_id) where status in ('open','reviewing');
alter table public.lesson_reports enable row level security;
revoke all on public.lesson_reports from public, anon, authenticated;
grant select on public.lesson_reports to authenticated;
create policy "reporters read their own reports" on public.lesson_reports for select to authenticated
using (reporter_id = (select auth.uid()) or (select private.app_current_role()) = 'admin'::public.user_role);

-- Why a lesson cannot be invoiced right now, or null if it can. Core rule, no caller check: used inside other platform functions.
create function private.invoice_blocker(p_booking uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when b.status <> 'completed' then 'not_completed'
    when exists (select 1 from public.lesson_reports r where r.booking_id = b.id and r.status in ('open','reviewing')) then 'reported'
    when b.student_confirmed_at is null and now() < coalesce(b.completed_at, b.end_time) + interval '24 hours' then 'review_window'
    else null end
  from public.bookings b where b.id = p_booking;
$$;
revoke all on function private.invoice_blocker(uuid) from public, anon, authenticated, service_role;

-- The same answer for the booking's tutor, for the API to ask before it calls the payment provider.
create function private.invoice_blocker_v1(p_booking_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case when exists (select 1 from public.bookings b where b.id = p_booking_id and b.tutor_id = auth.uid()) then private.invoice_blocker(p_booking_id) else 'not_found' end;
$$;
revoke all on function private.invoice_blocker_v1(uuid) from public, anon, authenticated, service_role;
grant execute on function private.invoice_blocker_v1(uuid) to authenticated;
create function public.invoice_blocker_v1(p_booking_id uuid) returns text
language sql stable security invoker set search_path = '' as $$ select private.invoice_blocker_v1(p_booking_id); $$;
revoke all on function public.invoice_blocker_v1(uuid) from public, anon;
grant execute on function public.invoice_blocker_v1(uuid) to authenticated;

-- Recording an invoice now also needs the lesson to be past its review window with no open report.
create or replace function private.record_booking_invoice(p_booking uuid, p_invoice text, p_url text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare changed integer;
begin
  update public.bookings set stripe_invoice_id = p_invoice, stripe_invoice_url = p_url, invoice_sent_at = now(), payment_status = 'pending'
   where id = p_booking and tutor_id = auth.uid() and status = 'completed' and not is_trial and stripe_invoice_id is null
     and private.invoice_blocker(p_booking) is null;
  get diagnostics changed = row_count;
  return changed = 1 or exists(select 1 from public.bookings where id = p_booking and tutor_id = auth.uid() and stripe_invoice_id = p_invoice);
end;
$$;

-- The student says the lesson was as agreed. The tutor may then invoice without waiting out the review window.
create function private.student_confirm_delivery_v1(p_booking_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); b public.bookings;
begin
  if actor is null or private.app_current_role() is distinct from 'student'::public.user_role then raise exception 'Student required' using errcode = '42501'; end if;
  select * into b from public.bookings where id = p_booking_id and student_id = actor for update;
  if not found then raise exception 'Lesson not found' using errcode = 'P0002'; end if;
  if b.status <> 'completed' then raise exception 'Only a completed lesson can be confirmed'; end if;
  if exists (select 1 from public.lesson_reports r where r.booking_id = b.id and r.status in ('open','reviewing')) then raise exception 'This lesson has an open report'; end if;
  update public.bookings set student_confirmed_at = coalesce(student_confirmed_at, now()) where id = b.id;
end;
$$;
revoke all on function private.student_confirm_delivery_v1(uuid) from public, anon, authenticated, service_role;
grant execute on function private.student_confirm_delivery_v1(uuid) to authenticated;
create function public.student_confirm_delivery_v1(p_booking_id uuid) returns void
language sql security invoker set search_path = '' as $$ select private.student_confirm_delivery_v1(p_booking_id); $$;
revoke all on function public.student_confirm_delivery_v1(uuid) from public, anon;
grant execute on function public.student_confirm_delivery_v1(uuid) to authenticated;

-- A participant reports a problem with their lesson. Returns what the API needs to tell the admin (no email addresses).
create function private.report_problem_v1(p_booking_id uuid, p_category text, p_description text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); b public.bookings; text_clean text := btrim(coalesce(p_description, '')); r public.lesson_reports; me public.profiles; other public.profiles;
begin
  if actor is null then raise exception 'Sign in required' using errcode = '42501'; end if;
  select * into b from public.bookings where id = p_booking_id and (student_id = actor or tutor_id = actor);
  if not found then raise exception 'Lesson not found' using errcode = 'P0002'; end if;
  if p_category is null or p_category not in ('not_delivered','tutor_no_show','student_no_show','quality','wrong_charge','off_platform_request','safety','other') then
    raise exception 'Choose what the problem is' using errcode = '22023'; end if;
  if char_length(text_clean) < 20 or char_length(text_clean) > 2000 then raise exception 'Describe the problem in 20 to 2000 characters' using errcode = '22023'; end if;
  if (select count(*) from public.lesson_reports where reporter_id = actor and created_at > now() - interval '24 hours') >= 5 then
    raise exception 'You have sent several reports today; we will look at them before you send more'; end if;
  if exists (select 1 from public.lesson_reports where booking_id = b.id and reporter_id = actor and status in ('open','reviewing')) then
    raise exception 'You already have an open report about this lesson'; end if;
  insert into public.lesson_reports(booking_id, reporter_id, category, description) values (b.id, actor, p_category, text_clean) returning * into r;
  select * into me from public.profiles where id = actor;
  select * into other from public.profiles where id = case when b.student_id = actor then b.tutor_id else b.student_id end;
  return jsonb_build_object('id', r.id, 'bookingId', b.id, 'category', r.category, 'description', r.description, 'reporterName', me.full_name, 'reporterRole', me.role::text,
    'otherName', other.full_name, 'lessonName', b.lesson_name, 'startTime', b.start_time, 'amountPence', b.amount_gbp_pence, 'createdAt', r.created_at);
end;
$$;
revoke all on function private.report_problem_v1(uuid, text, text) from public, anon, authenticated, service_role;
grant execute on function private.report_problem_v1(uuid, text, text) to authenticated;
create function public.report_problem_v1(p_booking_id uuid, p_category text, p_description text) returns jsonb
language sql security invoker set search_path = '' as $$ select private.report_problem_v1(p_booking_id, p_category, p_description); $$;
revoke all on function public.report_problem_v1(uuid, text, text) from public, anon;
grant execute on function public.report_problem_v1(uuid, text, text) to authenticated;

-- Admin: the reports queue (open and reviewing first, newest first) and resolving one.
create function private.admin_reports_v1(p_include_closed boolean) returns table (
  id uuid, created_at timestamptz, status text, category text, description text, admin_note text, resolved_at timestamptz,
  booking_id uuid, reporter_id uuid, reporter_name text, reporter_role text, other_name text, lesson_name text, start_time timestamptz, amount_gbp_pence integer, payment_status text)
language sql stable security definer set search_path = '' as $$
  select r.id, r.created_at, r.status, r.category, r.description, r.admin_note, r.resolved_at, r.booking_id, r.reporter_id, rp.full_name, rp.role::text,
         case when b.student_id = r.reporter_id then tp.full_name else sp.full_name end, b.lesson_name, b.start_time, b.amount_gbp_pence, b.payment_status::text
  from public.lesson_reports r
  join public.bookings b on b.id = r.booking_id
  join public.profiles rp on rp.id = r.reporter_id
  join public.profiles sp on sp.id = b.student_id
  join public.profiles tp on tp.id = b.tutor_id
  where private.app_current_role() = 'admin'::public.user_role and (coalesce(p_include_closed, false) or r.status in ('open','reviewing'))
  order by (r.status in ('open','reviewing')) desc, r.created_at desc limit 200;
$$;
revoke all on function private.admin_reports_v1(boolean) from public, anon, authenticated, service_role;
grant execute on function private.admin_reports_v1(boolean) to authenticated;
create function public.admin_reports_v1(p_include_closed boolean default false) returns table (
  id uuid, created_at timestamptz, status text, category text, description text, admin_note text, resolved_at timestamptz,
  booking_id uuid, reporter_id uuid, reporter_name text, reporter_role text, other_name text, lesson_name text, start_time timestamptz, amount_gbp_pence integer, payment_status text)
language sql stable security invoker set search_path = '' as $$ select * from private.admin_reports_v1(p_include_closed); $$;
revoke all on function public.admin_reports_v1(boolean) from public, anon;
grant execute on function public.admin_reports_v1(boolean) to authenticated;

create function private.admin_resolve_report_v1(p_id uuid, p_status text, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if private.app_current_role() is distinct from 'admin'::public.user_role then raise exception 'Admin required' using errcode = '42501'; end if;
  if p_status not in ('reviewing','resolved','dismissed') then raise exception 'Unsupported status' using errcode = '22023'; end if;
  if note is not null and char_length(note) > 1000 then raise exception 'The note is too long' using errcode = '22023'; end if;
  if p_status in ('resolved','dismissed') and note is null then raise exception 'Add a short note saying what was decided' using errcode = '22023'; end if;
  update public.lesson_reports set status = p_status, admin_note = coalesce(note, admin_note), resolved_at = case when p_status in ('resolved','dismissed') then now() else null end where id = p_id;
  if not found then raise exception 'Report not found' using errcode = 'P0002'; end if;
end;
$$;
revoke all on function private.admin_resolve_report_v1(uuid, text, text) from public, anon, authenticated, service_role;
grant execute on function private.admin_resolve_report_v1(uuid, text, text) to authenticated;
create function public.admin_resolve_report_v1(p_id uuid, p_status text, p_note text default null) returns void
language sql security invoker set search_path = '' as $$ select private.admin_resolve_report_v1(p_id, p_status, p_note); $$;
revoke all on function public.admin_resolve_report_v1(uuid, text, text) from public, anon;
grant execute on function public.admin_resolve_report_v1(uuid, text, text) to authenticated;

-- The audit trail also watches reports and the new lesson timestamps.
drop trigger if exists audit_bookings on public.bookings;
create trigger audit_bookings after insert or update or delete on public.bookings
for each row execute function private.audit_row_change('student_id', 'tutor_id', 'status', 'start_time', 'end_time', 'started_at', 'amount_gbp_pence',
  'payment_status', 'is_trial', 'stripe_invoice_id', 'accepted_at', 'accepted_via', 'completed_at', 'student_confirmed_at');
create trigger audit_lesson_reports after insert or update on public.lesson_reports
for each row execute function private.audit_row_change('booking_id', 'reporter_id', 'category', 'status', 'admin_note');

-- tutor_change_lesson_v1, as in the previous migration, recording when a lesson was completed (and clearing it on reopen).
create or replace function private.tutor_change_lesson_v1(p_id uuid, p_kind text, p_input jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); b public.bookings; changed uuid[]; new_start timestamptz; new_end timestamptz; new_name text; student_attended boolean;
begin
  if actor is null or private.app_current_role() is distinct from 'tutor'::public.user_role then raise exception 'Tutor required' using errcode='42501'; end if;
  select * into b from public.bookings where id=p_id and tutor_id=actor;
  if not found then raise exception 'Lesson not found' using errcode='P0002'; end if;
  -- All portable scheduling writers lock the two calendars in UUID order.
  perform pg_advisory_xact_lock(hashtextextended('lesson-calendar:' || least(b.student_id,b.tutor_id)::text,0));
  perform pg_advisory_xact_lock(hashtextextended('lesson-calendar:' || greatest(b.student_id,b.tutor_id)::text,0));
  select * into b from public.bookings where id=p_id and tutor_id=actor for update;
  if p_kind='complete' then
    if b.status='completed' then return jsonb_build_object('bookingIds',array[b.id]); end if;
    if b.status<>'scheduled' or b.started_at is null then raise exception 'Only started lessons can complete'; end if;
    if b.accepted_at is null then raise exception 'The student has not confirmed this lesson'; end if;
    if (select count(*) from public.lesson_attendance a where a.booking_id=b.id and a.participant_id in (b.student_id,b.tutor_id)) < 2 then
      raise exception 'A lesson can be completed only after both the tutor and the student have joined it'; end if;
    if now() - b.started_at < make_interval(secs => private.lesson_min_seconds(b.start_time,b.end_time)) then
      raise exception 'This lesson has not run long enough to be completed yet'; end if;
    update public.bookings set status='completed', completed_at=now() where id=b.id;
  elsif p_kind='reopen' then
    if b.status='scheduled' then return jsonb_build_object('bookingIds',array[b.id]); end if;
    if b.status<>'completed' then raise exception 'Only completed lessons can reopen'; end if;
    if b.stripe_invoice_id is not null or b.payment_status = 'refunded' or (b.payment_status = 'paid' and coalesce(b.amount_gbp_pence,0) > 0) then
      raise exception 'An invoiced or paid lesson cannot be reopened';
    end if;
    update public.bookings set status='scheduled', completed_at=null, student_confirmed_at=null where id=b.id;
    update public.session_analytics set summary_notes=null,talk_ratio=null,notes_markdown=null where booking_id=b.id;
    delete from public.session_embeddings where booking_id=b.id;
    delete from private.lesson_summary_state where booking_id=b.id;
  elsif p_kind='cancel' then
    if b.status='cancelled' then return jsonb_build_object('bookingIds',array[b.id]); end if;
    student_attended := exists(select 1 from public.lesson_attendance a where a.booking_id=b.id and a.participant_id=b.student_id);
    if b.status<>'scheduled' or (b.started_at is not null and student_attended) then raise exception 'Only lessons the student has not attended can cancel'; end if;
    if coalesce((p_input->>'series')::boolean,false) then
      if b.recurrence_series_id is null then raise exception 'Cancel legacy series individually'; end if;
      with cancelled as (
        update public.bookings set status='cancelled' where tutor_id=actor and student_id=b.student_id
          and recurrence_series_id=b.recurrence_series_id and start_time>=b.start_time
          and status='scheduled' and started_at is null returning id
      ) select array_agg(id) into changed from cancelled;
      return jsonb_build_object('bookingIds',changed);
    end if;
    update public.bookings set status='cancelled' where id=b.id;
  elsif p_kind='reschedule' then
    if b.status<>'scheduled' then raise exception 'Only scheduled lessons can reschedule'; end if;
    new_name := nullif(btrim(p_input->>'lessonName'),'');
    new_start := (p_input->>'startTime')::timestamptz;
    if new_name is null or length(new_name)>120 or new_start is null or new_start<=now()
      or extract(minute from new_start)::integer % 15 <> 0 or extract(second from new_start)<>0
      then raise exception 'Invalid lesson details' using errcode='22023'; end if;
    new_end := new_start+(b.end_time-b.start_time);
    if exists(select 1 from public.bookings x where x.id<>b.id and x.status='scheduled'
      and (x.tutor_id=b.tutor_id or x.student_id=b.student_id)
      and x.start_time<new_end and x.end_time>new_start) then
      raise exception 'Calendar conflict' using errcode='23P01';
    end if;
    -- A lesson moved to a new time needs the student's confirmation again (unless it has already been held).
    update public.bookings set lesson_name=new_name,start_time=new_start,end_time=new_end,
      accepted_at=case when b.started_at is null then null else accepted_at end,
      accepted_via=case when b.started_at is null then null else accepted_via end where id=b.id;
  else raise exception 'Unsupported operation' using errcode='22023';
  end if;
  return jsonb_build_object('bookingIds',array[b.id]);
end;
$$;
