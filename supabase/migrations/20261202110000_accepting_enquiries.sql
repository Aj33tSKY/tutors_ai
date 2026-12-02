-- A tutor can say whether they are taking new enquiries. It is shown on their public profile ("Accepting enquiries" / "Not accepting
-- enquiries") and enforced here: no new lesson request can be created for a tutor who has switched it off, whatever client tries.
-- Requests already made are untouched; the tutor can still answer them.
alter table public.tutor_profiles add column if not exists accepting_enquiries boolean not null default true;

create function private.refuse_requests_when_closed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.tutor_profiles t where t.id = new.tutor_id and t.accepting_enquiries) then
    raise exception 'not_accepting_enquiries' using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke all on function private.refuse_requests_when_closed() from public, anon, authenticated, service_role;
create trigger refuse_requests_when_closed before insert on public.lesson_requests
for each row execute function private.refuse_requests_when_closed();
