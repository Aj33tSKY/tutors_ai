-- A limit on how often one person can start saving a card (finding F-14). Each saved card is a verification against the card issuer, so a bot that signs
-- up and tests stolen card numbers through "Save a payment method" harms the platform's standing with Stripe and the card networks. Three setups in 24 hours
-- is plenty for a real person (a mistyped card, a second card) and a hard stop for card testing. The count is per person, kept in the database.
create table private.billing_setup_attempts (
  user_id uuid not null references public.profiles(id) on delete cascade,
  at timestamptz not null default now()
);
create index billing_setup_attempts_idx on private.billing_setup_attempts (user_id, at desc);
alter table private.billing_setup_attempts enable row level security;
revoke all on private.billing_setup_attempts from public, anon, authenticated, service_role;

create function private.claim_billing_setup() returns void
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if actor is null then raise exception 'Sign in required' using errcode = '42501'; end if;
  if (select count(*) from private.billing_setup_attempts where user_id = actor and at > now() - interval '24 hours') >= 3 then
    raise exception 'Too many attempts to save a card today' using errcode = 'HT004'; end if;
  insert into private.billing_setup_attempts(user_id) values (actor);
  delete from private.billing_setup_attempts where user_id = actor and at < now() - interval '7 days';
end;
$$;
revoke all on function private.claim_billing_setup() from public, anon, authenticated, service_role;
grant execute on function private.claim_billing_setup() to authenticated;
create function public.claim_billing_setup_v1() returns void
language sql security invoker set search_path = '' as $$ select private.claim_billing_setup(); $$;
revoke all on function public.claim_billing_setup_v1() from public, anon;
grant execute on function public.claim_billing_setup_v1() to authenticated;
