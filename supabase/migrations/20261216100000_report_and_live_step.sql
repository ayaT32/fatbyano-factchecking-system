-- The report page and the live step (DECISIONS.md #35; DEFAME DECISIONS.md #58).
-- Adds columns only: older claims simply have none of them, no reset needed.

-- What DEFAME is doing right now ({"kind": "searching", "detail": "<query>"}); null when idle.
-- Written by DEFAME (service role) as the claim runs, read through the existing claims policies.
alter table public.claims
  add column if not exists current_step jsonb;

-- Saved when the fact-check finishes, for the report page:
-- the Judge's per-part table: [{"part", "core", "finding", "urls"}] (part translated to Arabic)
alter table public.claims
  add column if not exists claim_parts jsonb;
-- the last geolocation result: {"precision", "most_likely_location", "top_locations"}
alter table public.claims
  add column if not exists geolocation jsonb;
