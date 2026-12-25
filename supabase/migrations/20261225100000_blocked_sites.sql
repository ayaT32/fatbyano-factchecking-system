-- Sites blocked for every future claim (DECISIONS.md #53; DEFAME DECISIONS.md #80). At the pause
-- after the search, a fact-checker may block a whole site "for all claims", with a required reason.
-- The list is the team's: DEFAME reads it when a claim starts and never shows those sites again
-- (text searches, trusted health sites, reverse image search pages and images). Everyone signed in
-- can read it; anyone may add a site under their own name; a fact-checker may unblock their own
-- sites, a manager any. Nothing else changes.
begin;

create table if not exists public.blocked_sites (
  site text primary key
    check (site = lower(site) and site ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$'),
  reason text not null check (length(btrim(reason)) between 3 and 300),
  blocked_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  blocked_by_name text,
  claim_id uuid references public.claims (id) on delete set null,
  created_at timestamptz not null default now()
);

grant select, insert, delete on public.blocked_sites to authenticated;
grant all on public.blocked_sites to service_role;
alter table public.blocked_sites enable row level security;

drop policy if exists "Signed-in users read the blocked sites" on public.blocked_sites;
create policy "Signed-in users read the blocked sites" on public.blocked_sites
  for select to authenticated using (true);

drop policy if exists "Users block sites under their own name" on public.blocked_sites;
create policy "Users block sites under their own name" on public.blocked_sites
  for insert to authenticated with check (blocked_by = auth.uid());

drop policy if exists "Users unblock their own sites, managers any" on public.blocked_sites;
create policy "Users unblock their own sites, managers any" on public.blocked_sites
  for delete to authenticated
  using (blocked_by = auth.uid() or public.has_role(auth.uid(), 'manager'));

commit;
