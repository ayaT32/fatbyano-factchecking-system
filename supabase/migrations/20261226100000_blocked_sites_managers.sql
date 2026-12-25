-- Only managers see and unblock the blocked sites (DECISIONS.md #56). Fact-checkers can still block
-- a site for every claim at the pause after the search (insert under their own name, unchanged);
-- DEFAME reads the list with the service role, so claims keep skipping the blocked sites.
begin;

drop policy if exists "Signed-in users read the blocked sites" on public.blocked_sites;
drop policy if exists "Managers read the blocked sites" on public.blocked_sites;
create policy "Managers read the blocked sites" on public.blocked_sites
  for select to authenticated using (public.has_role(auth.uid(), 'manager'));

drop policy if exists "Users unblock their own sites, managers any" on public.blocked_sites;
drop policy if exists "Managers unblock sites" on public.blocked_sites;
create policy "Managers unblock sites" on public.blocked_sites
  for delete to authenticated using (public.has_role(auth.uid(), 'manager'));

commit;
