-- Health Claim / General Claim modes (DECISIONS.md #34; DEFAME DECISIONS.md #57).
-- Adds columns only: existing claims become "general" and keep all their data, no reset needed.

-- Which mode the fact-checker chose when starting the check
alter table public.claims
  add column if not exists claim_type text not null default 'general';
do $$ begin
  alter table public.claims
    add constraint claims_claim_type_check check (claim_type in ('general', 'health'));
exception when duplicate_object then null;
end $$;

-- A health claim DEFAME's Judge flagged as high impact (e.g. it could lead someone to stop a
-- treatment). Flagged claims pause for a human even in "auto" mode.
alter table public.claims
  add column if not exists high_impact boolean not null default false,
  add column if not exists high_impact_reason text;

-- Per source: who published it, the passage DEFAME took from the page, and which claim part
-- the Judge used it for (with its finding for that part)
alter table public.evidence_sources
  add column if not exists publisher text,
  add column if not exists passage text,
  add column if not exists claim_part text,
  add column if not exists part_finding text;
do $$ begin
  alter table public.evidence_sources
    add constraint evidence_sources_part_finding_check
    check (part_finding is null or part_finding in ('supported', 'refuted', 'unverified'));
exception when duplicate_object then null;
end $$;
