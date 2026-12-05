-- An append-only audit trail for status, price, billing and trust changes.
--
-- Before: nothing recorded who changed a lesson's status, a tutor's rate, a payment state or an account's role. A bad actor could rewrite history and there
-- was nothing to look at afterwards. Now every such change writes a row inside the same transaction, from a trigger, so no code path can skip it, and
-- nobody (not even the application's owner role) can alter or delete a row once written.
--
-- What is recorded: who (the signed-in user, or null for the platform's own jobs and webhooks), what changed (only the columns that changed, before and
-- after), when, through which database role, and best-effort where from (the request headers PostgREST exposes: the gateway-observed address and the
-- visitor address our API forwards). Email addresses and billing ids are recorded only as "changed", never as values.
-- Reading: nobody through the client API. Admins read through admin_audit_v1.

create table private.audit_events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_id uuid,
  db_role text not null,
  action text not null,
  object_type text not null,
  object_id uuid not null,
  before jsonb,
  after jsonb,
  request jsonb
);
create index audit_events_object_idx on private.audit_events (object_type, object_id, at desc);
create index audit_events_actor_idx on private.audit_events (actor_id, at desc);
alter table private.audit_events enable row level security;
revoke all on private.audit_events from public, anon, authenticated, service_role;

create function private.audit_events_immutable() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'The audit trail is append-only' using errcode = '42501';
end;
$$;
create trigger audit_events_no_change before update or delete on private.audit_events
for each row execute function private.audit_events_immutable();
create trigger audit_events_no_truncate before truncate on private.audit_events
for each statement execute function private.audit_events_immutable();

-- Generic row trigger. Arguments are the watched columns; a leading "!" means "record that it changed, not its value".
create function private.audit_row_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  watched text; col text; secret boolean; old_j jsonb; new_j jsonb;
  b jsonb := '{}'::jsonb; a jsonb := '{}'::jsonb; headers jsonb; req jsonb;
begin
  if tg_op = 'DELETE' then old_j := to_jsonb(old); new_j := null;
  elsif tg_op = 'INSERT' then old_j := null; new_j := to_jsonb(new);
  else old_j := to_jsonb(old); new_j := to_jsonb(new); end if;
  foreach watched in array tg_argv loop
    secret := left(watched, 1) = '!'; col := case when secret then substr(watched, 2) else watched end;
    if tg_op = 'UPDATE' and (old_j -> col) is not distinct from (new_j -> col) then continue; end if;
    if old_j is not null then b := b || jsonb_build_object(col, case when secret then to_jsonb('<set>'::text) else old_j -> col end); end if;
    if new_j is not null then a := a || jsonb_build_object(col, case when secret then to_jsonb('<set>'::text) else new_j -> col end); end if;
  end loop;
  if tg_op = 'UPDATE' and a = '{}'::jsonb then return null; end if;
  begin
    headers := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then headers := null;
  end;
  if headers is not null then
    req := jsonb_strip_nulls(jsonb_build_object('client_ip', headers ->> 'x-client-ip', 'forwarded_for', headers ->> 'x-forwarded-for',
      'cf_connecting_ip', headers ->> 'cf-connecting-ip', 'user_agent', left(headers ->> 'user-agent', 200)));
  end if;
  insert into private.audit_events(actor_id, db_role, action, object_type, object_id, before, after, request)
  values (auth.uid(), coalesce(nullif(current_setting('role', true), 'none'), session_user), lower(tg_op), tg_table_name, coalesce((new_j ->> 'id'), (old_j ->> 'id'))::uuid,
          nullif(b, '{}'::jsonb), nullif(a, '{}'::jsonb), req);
  return null;
end;
$$;
revoke all on function private.audit_row_change() from public, anon, authenticated, service_role;

create trigger audit_bookings after insert or update or delete on public.bookings
for each row execute function private.audit_row_change('student_id', 'tutor_id', 'status', 'start_time', 'end_time', 'started_at', 'amount_gbp_pence',
  'payment_status', 'is_trial', 'stripe_invoice_id');
create trigger audit_tutor_profiles after insert or update on public.tutor_profiles
for each row execute function private.audit_row_change('hourly_rate', 'dbs_verified', 'is_demo', '!stripe_account_id', 'stripe_payouts_enabled', 'accepting_enquiries');
create trigger audit_profiles after insert or update on public.profiles
for each row execute function private.audit_row_change('role', 'role_confirmed', '!email', '!stripe_customer_id', 'auto_charge_enabled');
create trigger audit_lesson_requests after insert or update on public.lesson_requests
for each row execute function private.audit_row_change('student_id', 'tutor_id', 'status');

-- Admins read the trail through one checked function. Reading is deliberately limited to one object at a time, newest first.
create function private.admin_audit_v1(p_object_type text, p_object_id uuid, p_limit integer)
returns table (id bigint, at timestamptz, actor_id uuid, db_role text, action text, object_type text, object_id uuid, before jsonb, after jsonb, request jsonb)
language sql stable security definer set search_path = '' as $$
  select e.id, e.at, e.actor_id, e.db_role, e.action, e.object_type, e.object_id, e.before, e.after, e.request
  from private.audit_events e
  where private.app_current_role() = 'admin'::public.user_role and e.object_type = p_object_type and e.object_id = p_object_id
  order by e.at desc, e.id desc limit least(greatest(coalesce(p_limit, 100), 1), 500);
$$;
revoke all on function private.admin_audit_v1(text, uuid, integer) from public, anon, authenticated, service_role;
grant execute on function private.admin_audit_v1(text, uuid, integer) to authenticated;
create function public.admin_audit_v1(p_object_type text, p_object_id uuid, p_limit integer default 100)
returns table (id bigint, at timestamptz, actor_id uuid, db_role text, action text, object_type text, object_id uuid, before jsonb, after jsonb, request jsonb)
language sql stable security invoker set search_path = '' as $$ select * from private.admin_audit_v1(p_object_type, p_object_id, p_limit); $$;
revoke all on function public.admin_audit_v1(text, uuid, integer) from public, anon;
grant execute on function public.admin_audit_v1(text, uuid, integer) to authenticated;
