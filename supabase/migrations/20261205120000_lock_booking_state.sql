-- Lock a lesson's state against direct writes by its participants.
--
-- The row policy "participants update their bookings" lets either participant UPDATE any column of their own booking, and the earlier billing trigger
-- only listed the money columns. So a tutor could PATCH a lesson to completed (without teaching it) and invoice it; a student could cancel a lesson they
-- had received to dodge the invoice; either could re-open or rewrite a paid lesson and nothing recorded it.
--
-- 1. An allowlist trigger: through the client roles (authenticated, anon) the ONLY column of a booking that may change is lesson_name (the rename
--    function and the lesson-name box). Every other column, including ones added later, is changed only by the platform's own SECURITY DEFINER functions
--    (scheduling, start, complete, reopen, cancel, invoicing) or by the service role, whose current_user is not a client role.
-- 2. start_booking_lesson used to run with the caller's rights, so it relied on that direct write. It now runs through a private definer function that
--    checks the caller itself, like the other lesson functions.
-- 3. A lesson that has been invoiced, paid (for money) or refunded can no longer be re-opened: re-opening deleted its notes and summary and put a paid
--    lesson back into "upcoming". A cancelled lesson was already terminal inside the functions; the trigger now stops anyone else reviving it.

create function private.protect_booking_state() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') and (to_jsonb(new) - 'lesson_name') is distinct from (to_jsonb(old) - 'lesson_name') then
    raise exception 'A lesson''s status, times and billing are managed by the platform' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger protect_booking_state before update on public.bookings
for each row execute function private.protect_booking_state();

create function private.start_booking_lesson_v1(p_booking_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); started boolean;
begin
  if actor is null or private.app_current_role() is distinct from 'tutor'::public.user_role then return false; end if;
  update public.bookings set started_at = coalesce(started_at, now()),
    last_joined_at = case when started_at is null then now() else last_joined_at end
    where id = p_booking_id and tutor_id = actor and status = 'scheduled'
    returning true into started;
  return coalesce(started, false);
end;
$$;
revoke all on function private.start_booking_lesson_v1(uuid) from public, anon, authenticated, service_role;
grant execute on function private.start_booking_lesson_v1(uuid) to authenticated;
create or replace function public.start_booking_lesson(p_booking_id uuid) returns boolean
language sql security invoker set search_path = '' as $$ select private.start_booking_lesson_v1(p_booking_id); $$;

-- Same function as before with one new rule: a lesson with an invoice, a refund, or money paid cannot be re-opened.
create or replace function private.tutor_change_lesson_v1(p_id uuid, p_kind text, p_input jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); b public.bookings; changed uuid[]; new_start timestamptz; new_end timestamptz; new_name text;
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
    update public.bookings set status='completed' where id=b.id;
  elsif p_kind='reopen' then
    if b.status='scheduled' then return jsonb_build_object('bookingIds',array[b.id]); end if;
    if b.status<>'completed' then raise exception 'Only completed lessons can reopen'; end if;
    if b.stripe_invoice_id is not null or b.payment_status = 'refunded' or (b.payment_status = 'paid' and coalesce(b.amount_gbp_pence,0) > 0) then
      raise exception 'An invoiced or paid lesson cannot be reopened';
    end if;
    update public.bookings set status='scheduled' where id=b.id;
    update public.session_analytics set summary_notes=null,talk_ratio=null,notes_markdown=null where booking_id=b.id;
    delete from public.session_embeddings where booking_id=b.id;
    delete from private.lesson_summary_state where booking_id=b.id;
  elsif p_kind='cancel' then
    if b.status='cancelled' then return jsonb_build_object('bookingIds',array[b.id]); end if;
    if b.status<>'scheduled' or b.started_at is not null then raise exception 'Only unstarted lessons can cancel'; end if;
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
    update public.bookings set lesson_name=new_name,start_time=new_start,end_time=new_end where id=b.id;
  else raise exception 'Unsupported operation' using errcode='22023';
  end if;
  return jsonb_build_object('bookingIds',array[b.id]);
end;
$$;
