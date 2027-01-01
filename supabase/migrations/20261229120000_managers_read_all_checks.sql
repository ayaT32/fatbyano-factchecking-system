-- Managers can read every check, including private drafts, with its report and photo
-- (DECISIONS.md #65). Reading only: who may change or delete something stays as it is.
-- It only adds three rules, so nothing is removed and no saved check is touched.
-- Replaces 20261123130000_management_all_claim_activity.sql, which uses the old role name 'admin'.

begin;

drop policy if exists "claims read by managers" on public.claims;
create policy "claims read by managers" on public.claims
  for select to authenticated
  using ((select public.has_role(auth.uid(), 'manager')));

drop policy if exists "reports read by managers" on public.reports;
create policy "reports read by managers" on public.reports
  for select to authenticated
  using ((select public.has_role(auth.uid(), 'manager')));

drop policy if exists "claim images read by managers" on storage.objects;
create policy "claim images read by managers" on storage.objects
  for select to authenticated
  using (bucket_id = 'claim-images' and (select public.has_role(auth.uid(), 'manager')));

commit;

-- To undo it:
--   drop policy if exists "claims read by managers" on public.claims;
--   drop policy if exists "reports read by managers" on public.reports;
--   drop policy if exists "claim images read by managers" on storage.objects;
