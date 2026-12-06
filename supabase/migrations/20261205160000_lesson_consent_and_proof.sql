-- A student's consent to each lesson, proof that a lesson was delivered, and a price that follows the lesson's length.
--
-- Before: a tutor could schedule up to 12 lessons for any student they had ever had a booking with (even a cancelled one), with no confirmation from the
-- student and no price shown; start a lesson at any time (even one scheduled for next month), complete it at once, and invoice it, so a card on file could
-- be charged for a lesson the student never knew about. A 3 hour lesson was priced as 1 hour, and cancelling a free trial made the next lesson a "first"
-- one again. Nothing stored whether the student ever joined.
--
-- 1. bookings.accepted_at / accepted_via: a lesson the student asked for (it came from their request) is confirmed when it is created; every other lesson
--    (the later weeks of a weekly series, extra lessons the tutor proposes) is unconfirmed until the student confirms it. An unconfirmed lesson cannot
--    start, complete or be invoiced. Existing lessons are confirmed as 'legacy'.
-- 2. Student functions: confirm (one lesson or the rest of a series), decline an unconfirmed lesson, and cancel a confirmed one up to 24 hours before it.
-- 3. lesson_attendance: who joined which lesson and for how long, written only by the platform (when a room token is issued, and from LiveKit's signed
--    join and leave events).
-- 4. Starting: not before 15 minutes ahead of the scheduled time, not more than 3 hours after it ended, and only once confirmed.
--    Completing: needs both people to have joined, and enough time since the start (10 minutes, or half of a short lesson).
--    Cancelling: a started lesson can still be cancelled if the student never joined (so a no-show cannot leave a lesson stuck).
-- 5. Scheduling: price = rate x hours; a free trial is a pair's first lesson that was not cancelled before it was held; a tutor can only add lessons for a
--    student with a pending request or a lesson in the last 120 days that was not cancelled; at most 12 unconfirmed lessons per student; and the
--    hourly rate must be between 10 and 250 pounds in the database, not only in the API.

alter table public.bookings add column accepted_at timestamptz;
alter table public.bookings add column accepted_via text check (accepted_via in ('request', 'student', 'legacy'));
update public.bookings set accepted_at = coalesce(created_at, now()), accepted_via = 'legacy';
alter table public.bookings add constraint bookings_acceptance_pair check ((accepted_at is null) = (accepted_via is null));

alter table public.tutor_profiles add constraint tutor_profiles_hourly_rate_range check (hourly_rate between 1000 and 25000) not valid;

create table public.lesson_attendance (
  booking_id uuid not null references public.bookings(id) on delete cascade,
  participant_id uuid not null references public.profiles(id) on delete cascade,
  first_joined_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  open_since timestamptz,
  total_seconds integer not null default 0 check (total_seconds >= 0),
  primary key (booking_id, participant_id)
);
alter table public.lesson_attendance enable row level security;
revoke all on public.lesson_attendance from public, anon, authenticated;
grant select on public.lesson_attendance to authenticated;
create policy "participants read their lesson's attendance" on public.lesson_attendance for select to authenticated
using (exists (select 1 from public.bookings b where b.id = booking_id and (b.student_id = (select auth.uid()) or b.tutor_id = (select auth.uid())
  or (select private.app_current_role()) = 'admin'::public.user_role)));

-- The caller has been issued a room token for this lesson: they are who they say they are (server-authenticated) and they went to the room.
create function private.record_lesson_join_v1(p_booking_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if actor is null or not exists (select 1 from public.bookings b where b.id = p_booking_id and (b.student_id = actor or b.tutor_id = actor)) then return; end if;
  insert into public.lesson_attendance(booking_id, participant_id) values (p_booking_id, actor)
  on conflict (booking_id, participant_id) do update set last_seen_at = now();
end;
$$;
revoke all on function private.record_lesson_join_v1(uuid) from public, anon, authenticated, service_role;
grant execute on function private.record_lesson_join_v1(uuid) to authenticated;
create function public.record_lesson_join_v1(p_booking_id uuid) returns void
language sql security invoker set search_path = '' as $$ select private.record_lesson_join_v1(p_booking_id); $$;
revoke all on function public.record_lesson_join_v1(uuid) from public, anon;
grant execute on function public.record_lesson_join_v1(uuid) to authenticated;

-- From LiveKit's signed join and leave events (the worker). The identity is the user id used when the token was issued; only the booking's two
-- participants are recorded. Safe to replay: a second "joined" while already in the room changes nothing, and a "left" with no open visit is ignored.
create function private.record_lesson_presence(p_booking_id uuid, p_identity text, p_joined boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare who uuid;
begin
  begin who := p_identity::uuid; exception when others then return; end;
  if not exists (select 1 from public.bookings b where b.id = p_booking_id and (b.student_id = who or b.tutor_id = who)) then return; end if;
  if p_joined then
    insert into public.lesson_attendance(booking_id, participant_id, open_since) values (p_booking_id, who, now())
    on conflict (booking_id, participant_id) do update set open_since = coalesce(public.lesson_attendance.open_since, now()), last_seen_at = now();
  else
    update public.lesson_attendance set total_seconds = total_seconds + greatest(0, floor(extract(epoch from (now() - open_since)))::integer), open_since = null, last_seen_at = now()
    where booking_id = p_booking_id and participant_id = who and open_since is not null;
  end if;
end;
$$;
revoke all on function private.record_lesson_presence(uuid, text, boolean) from public, anon, authenticated, service_role;

-- The shortest time a lesson must have run before it can be marked complete: 10 minutes, or half of a shorter lesson.
create function private.lesson_min_seconds(p_start timestamptz, p_end timestamptz) returns integer
language sql immutable set search_path = '' as $$ select least(600, (floor(extract(epoch from (p_end - p_start)) / 2))::integer); $$;
revoke all on function private.lesson_min_seconds(timestamptz, timestamptz) from public, anon, authenticated, service_role;

create or replace function private.start_booking_lesson_v1(p_booking_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); started boolean;
begin
  if actor is null or private.app_current_role() is distinct from 'tutor'::public.user_role then return false; end if;
  update public.bookings set started_at = coalesce(started_at, now()),
    last_joined_at = case when started_at is null then now() else last_joined_at end
    where id = p_booking_id and tutor_id = actor and status = 'scheduled' and accepted_at is not null
      and now() >= start_time - interval '15 minutes' and now() <= end_time + interval '3 hours'
    returning true into started;
  return coalesce(started, false);
end;
$$;

create function private.student_change_lesson_v1(p_id uuid, p_kind text, p_series boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); b public.bookings; ids uuid[];
begin
  if actor is null or private.app_current_role() is distinct from 'student'::public.user_role then raise exception 'Student required' using errcode = '42501'; end if;
  select * into b from public.bookings where id = p_id and student_id = actor for update;
  if not found then raise exception 'Lesson not found' using errcode = 'P0002'; end if;
  if p_kind = 'accept' then
    if b.status <> 'scheduled' then raise exception 'Only upcoming lessons can be confirmed'; end if;
    with accepted as (
      update public.bookings set accepted_at = now(), accepted_via = 'student'
      where student_id = actor and status = 'scheduled' and accepted_at is null and started_at is null and start_time > now()
        and (id = b.id or (coalesce(p_series, false) and b.recurrence_series_id is not null and recurrence_series_id = b.recurrence_series_id))
      returning id
    ) select array_agg(id) into ids from accepted;
    return jsonb_build_object('bookingIds', coalesce(ids, '{}'::uuid[]));
  elsif p_kind = 'decline' then
    if b.status = 'cancelled' then return jsonb_build_object('bookingIds', array[b.id]); end if;
    if b.status <> 'scheduled' or b.accepted_at is not null or b.started_at is not null then raise exception 'Only lessons you have not confirmed can be declined'; end if;
    with declined as (
      update public.bookings set status = 'cancelled'
      where student_id = actor and status = 'scheduled' and accepted_at is null and started_at is null
        and (id = b.id or (coalesce(p_series, false) and b.recurrence_series_id is not null and recurrence_series_id = b.recurrence_series_id))
      returning id
    ) select array_agg(id) into ids from declined;
    return jsonb_build_object('bookingIds', coalesce(ids, '{}'::uuid[]));
  elsif p_kind = 'cancel' then
    if b.status = 'cancelled' then return jsonb_build_object('bookingIds', array[b.id]); end if;
    if b.status <> 'scheduled' or b.started_at is not null then raise exception 'Only upcoming lessons can be cancelled'; end if;
    if b.start_time - now() < interval '24 hours' then raise exception 'Lessons can be cancelled up to 24 hours before they start'; end if;
    update public.bookings set status = 'cancelled' where id = b.id;
    return jsonb_build_object('bookingIds', array[b.id]);
  end if;
  raise exception 'Unsupported operation' using errcode = '22023';
end;
$$;
revoke all on function private.student_change_lesson_v1(uuid, text, boolean) from public, anon, authenticated, service_role;
grant execute on function private.student_change_lesson_v1(uuid, text, boolean) to authenticated;
create function public.student_change_lesson_v1(p_id uuid, p_kind text, p_series boolean default false) returns jsonb
language sql security invoker set search_path = '' as $$ select private.student_change_lesson_v1(p_id, p_kind, p_series); $$;
revoke all on function public.student_change_lesson_v1(uuid, text, boolean) from public, anon;
grant execute on function public.student_change_lesson_v1(uuid, text, boolean) to authenticated;

-- tutor_change_lesson_v1, as in the previous migration, with the delivery rules added to complete and cancel.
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

create or replace function private.schedule_lessons_v1(p_student_id uuid,p_start timestamptz,p_hours integer,p_count integer,
  p_name text,p_request_id uuid default null,p_command_id uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); request public.lesson_requests; tutor public.tutor_profiles;
  is_trial boolean; linked_request uuid; series uuid; ids uuid[]; booking_id uuid;
  session_start timestamptz; session_end timestamptz; i integer; conversation uuid;
  command private.scheduling_commands; fingerprint jsonb; result jsonb;
begin
  if actor is null or private.app_current_role() is distinct from 'tutor'::public.user_role then raise exception 'Tutor required' using errcode='42501'; end if;
  fingerprint:=jsonb_build_object('student',p_student_id,'start',p_start,'hours',p_hours,'count',p_count,'name',btrim(p_name),'request',p_request_id);
  if p_command_id is not null then
    select * into command from private.scheduling_commands where actor_id=actor and command_id=p_command_id;
    if found then
      if command.input<>fingerprint then raise exception 'Idempotency key reused for different input' using errcode='22023'; end if;
      return command.result;
    end if;
  end if;
  if p_student_id is null or p_student_id=actor or p_start is null or p_start<=now() or p_hours not between 1 and 3
    or p_hours is null or p_count is null or p_count not between 1 and 12 or nullif(btrim(p_name),'') is null or length(p_name)>120
    or extract(minute from p_start)::integer%15<>0 or extract(second from p_start)<>0
    then raise exception 'Invalid schedule' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('lesson-calendar:' || least(p_student_id,actor)::text,0));
  perform pg_advisory_xact_lock(hashtextextended('lesson-calendar:' || greatest(p_student_id,actor)::text,0));
  if p_command_id is not null then
    select * into command from private.scheduling_commands where actor_id=actor and command_id=p_command_id;
    if found then
      if command.input<>fingerprint then raise exception 'Idempotency key reused for different input' using errcode='22023'; end if;
      return command.result;
    end if;
  end if;
  select * into tutor from public.tutor_profiles where id=actor;
  if not found or tutor.hourly_rate<=0 then raise exception 'Set a tutor rate before scheduling'; end if;
  if p_request_id is not null then
    select * into request from public.lesson_requests where id=p_request_id and tutor_id=actor and student_id=p_student_id for update;
    if not found then raise exception 'Request not found' using errcode='P0002'; end if;
    if request.status='scheduled' then
      select array_agg(id order by start_time) into ids from public.bookings where lesson_request_id=request.id;
      result:=jsonb_build_object('bookingIds',coalesce(ids,'{}'::uuid[]));
      if p_command_id is not null then insert into private.scheduling_commands(actor_id,command_id,input,result)
        values(actor,p_command_id,fingerprint,result); end if;
      return result;
    end if;
    if request.status<>'pending' then raise exception 'Request is no longer pending'; end if;
  else
    select * into request from public.lesson_requests where tutor_id=actor and student_id=p_student_id and status='pending'
      order by created_at limit 1 for update;
    -- Without a pending request, a tutor may add lessons only for a student they taught or have upcoming lessons with: a lesson that was not
    -- cancelled and that ended within the last 120 days. A long-cancelled booking is not a relationship.
    if not found and not exists(select 1 from public.bookings where tutor_id=actor and student_id=p_student_id and status in ('scheduled','completed')
      and end_time > now() - interval '120 days') then
      raise exception 'Student relationship required' using errcode='42501';
    end if;
    if (select count(*) from public.bookings where tutor_id=actor and student_id=p_student_id and status='scheduled' and accepted_at is null and start_time>now()) + p_count > 12 then
      raise exception 'Too many lessons are waiting for the student to confirm them' using errcode='22023';
    end if;
  end if;
  -- A pair's free trial is used by a lesson that was not cancelled before it was held; cancelling a held lesson does not make the next one "first" again.
  is_trial := not exists(select 1 from public.bookings where tutor_id=actor and student_id=p_student_id and (status<>'cancelled' or started_at is not null));
  -- A request's recorded trial decision is authoritative when explicitly accepted.
  if p_request_id is not null then is_trial := is_trial and request.is_trial; end if;
  linked_request := case when p_request_id is not null or is_trial then request.id else null end;
  series := case when p_count>1 then gen_random_uuid() else null end;
  for i in 0..p_count-1 loop
    session_start := p_start+i*interval '7 days'; session_end:=session_start+p_hours*interval '1 hour';
    if exists(select 1 from public.bookings b where b.status='scheduled'
      and (b.tutor_id=actor or b.student_id=p_student_id) and b.start_time<session_end and b.end_time>session_start) then
      raise exception 'Calendar conflict' using errcode='23P01';
    end if;
    insert into public.bookings(student_id,tutor_id,subject,exam_board,lesson_name,lesson_request_id,start_time,end_time,
      status,is_trial,payment_status,amount_gbp_pence,recurrence_rule,recurrence_series_id,accepted_at,accepted_via)
    values(p_student_id,actor,case when i=0 then request.subject else null end,case when i=0 then request.exam_board else null end,
      btrim(p_name),linked_request,session_start,session_end,'scheduled',is_trial and i=0,
      case when is_trial and i=0 then 'paid'::public.payment_status else 'pending'::public.payment_status end,
      case when is_trial and i=0 then 0 else tutor.hourly_rate*p_hours end,
      case when p_count>1 then 'weekly:'||p_count::text else null end,series,
      case when i=0 and linked_request is not null then now() else null end,
      case when i=0 and linked_request is not null then 'request' else null end) returning id into booking_id;
    ids:=array_append(ids,booking_id);
  end loop;
  if linked_request is not null then update public.lesson_requests set status='scheduled',responded_at=now() where id=linked_request; end if;
  insert into public.direct_conversations(student_id,tutor_id) values(p_student_id,actor)
    on conflict(student_id,tutor_id) do update set updated_at=now() returning id into conversation;
  insert into public.direct_messages(conversation_id,sender_id,body)
    values(conversation,actor,case when p_count=1 and linked_request is not null then 'Lesson confirmed' else 'Lesson proposed' end||E'\n\n'||btrim(p_name)||E'\nStarts: '||to_char(p_start at time zone 'Europe/London','YYYY-MM-DD HH24:MI')||' Europe/London'||
      case when p_count>1 then E'\nWeekly for '||p_count::text||' sessions.' else E'\nOne session scheduled.' end||
      case when is_trial then E'\nYour first session is a free trial.' else '' end||
      case when p_count>1 or linked_request is null then E'\nPlease confirm the lesson'||case when p_count>1 then 's' else '' end||E' in your dashboard.' else '' end);
  result:=jsonb_build_object('bookingIds',ids);
  if p_command_id is not null then insert into private.scheduling_commands(actor_id,command_id,input,result)
    values(actor,p_command_id,fingerprint,result); end if;
  return result;
end;
$$;
