-- On-platform payment as a condition of the next lesson (the rule that closes the fee-leakage route).
--
-- Before: a tutor could take a lesson's payment in cash or by bank transfer, never invoice it, and carry on teaching the student; a student could ignore an
-- invoice and keep booking. The platform learned nothing and earned nothing. Now, for one tutor and one student:
-- * 'invoice_due': an earlier paid lesson is still un-invoiced 72 hours after it completed (24 hours of student review plus 48 hours to invoice).
-- * 'payment_overdue': an earlier invoice is still unpaid (pending or failed) 7 days after it was sent.
-- While either applies, the tutor cannot start a new lesson with that student or add lessons for them. A lesson with an open or reviewed report is
-- left out (it is being looked at), and free trials are never affected. The tutor and the student can both ask why a lesson will not start.

create function private.payment_gate(p_tutor uuid, p_student uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when exists (select 1 from public.bookings b where b.tutor_id = p_tutor and b.student_id = p_student and b.status = 'completed' and not b.is_trial
        and coalesce(b.amount_gbp_pence, 0) > 0 and b.stripe_invoice_id is null and coalesce(b.completed_at, b.end_time) + interval '72 hours' < now()
        and not exists (select 1 from public.lesson_reports r where r.booking_id = b.id and r.status in ('open','reviewing'))) then 'invoice_due'
    when exists (select 1 from public.bookings b where b.tutor_id = p_tutor and b.student_id = p_student and b.stripe_invoice_id is not null
        and b.payment_status in ('pending','failed') and b.invoice_sent_at < now() - interval '7 days'
        and not exists (select 1 from public.lesson_reports r where r.booking_id = b.id and r.status in ('open','reviewing'))) then 'payment_overdue'
    else null end;
$$;
revoke all on function private.payment_gate(uuid, uuid) from public, anon, authenticated, service_role;

-- Why a lesson cannot be started right now (for the API to explain), for the lesson's two participants.
create function private.payment_gate_v1(p_booking_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select private.payment_gate(b.tutor_id, b.student_id) from public.bookings b
  where b.id = p_booking_id and (b.tutor_id = auth.uid() or b.student_id = auth.uid());
$$;
revoke all on function private.payment_gate_v1(uuid) from public, anon, authenticated, service_role;
grant execute on function private.payment_gate_v1(uuid) to authenticated;
create function public.payment_gate_v1(p_booking_id uuid) returns text
language sql stable security invoker set search_path = '' as $$ select private.payment_gate_v1(p_booking_id); $$;
revoke all on function public.payment_gate_v1(uuid) from public, anon;
grant execute on function public.payment_gate_v1(uuid) to authenticated;

create or replace function private.start_booking_lesson_v1(p_booking_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); started boolean;
begin
  if actor is null or private.app_current_role() is distinct from 'tutor'::public.user_role then return false; end if;
  update public.bookings set started_at = coalesce(started_at, now()),
    last_joined_at = case when started_at is null then now() else last_joined_at end
    where id = p_booking_id and tutor_id = actor and status = 'scheduled' and accepted_at is not null
      and now() >= start_time - interval '15 minutes' and now() <= end_time + interval '3 hours'
      and private.payment_gate(tutor_id, student_id) is null
    returning true into started;
  return coalesce(started, false);
end;
$$;

create or replace function private.schedule_lessons_v1(p_student_id uuid,p_start timestamptz,p_hours integer,p_count integer,
  p_name text,p_request_id uuid default null,p_command_id uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); request public.lesson_requests; tutor public.tutor_profiles;
  is_trial boolean; linked_request uuid; series uuid; ids uuid[]; booking_id uuid;
  session_start timestamptz; session_end timestamptz; i integer; conversation uuid;
  command private.scheduling_commands; fingerprint jsonb; result jsonb; gate text;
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
  -- On-platform payment is a condition of the next lesson (for lessons from a request and lessons the tutor adds alike): no new lessons while an earlier
  -- one is un-invoiced too long or an invoice is badly overdue.
  gate := private.payment_gate(actor, p_student_id);
  if gate = 'invoice_due' then raise exception 'Invoice your earlier lesson with this student before scheduling another' using errcode = 'HT001'; end if;
  if gate = 'payment_overdue' then raise exception 'This student has an invoice that is more than 7 days overdue; new lessons can be scheduled once it is paid' using errcode = 'HT002'; end if;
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
