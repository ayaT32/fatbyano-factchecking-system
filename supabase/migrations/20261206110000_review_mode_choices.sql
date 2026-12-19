-- Review modes are any combination of three choices (DECISIONS.md #32; DEFAME DECISIONS.md #54):
-- plan (pause after the first plan), verdict (pause after the verdict, NEI or not) and
-- disagreement (pause when the agent and the Reviewer disagree). None of them is 'auto'.
-- DEFAME stores them in this order, comma-separated, e.g. 'plan,verdict'.
-- 'supervised' was removed; it stays allowed so older claims keep their mode. ('disagreement'
-- and 'verdict' keep their names, but older claims with them also paused at NEI.)
-- Apply in the SQL Editor of project fdwmnszimvfnzzgpwaba, after the earlier migrations.

alter table public.claims drop constraint if exists claims_mode_check;
alter table public.claims add constraint claims_mode_check
  check (mode in ('auto', 'plan', 'verdict', 'disagreement', 'plan,verdict', 'plan,disagreement',
                  'verdict,disagreement', 'plan,verdict,disagreement', 'supervised'));
comment on column public.claims.mode is
  'Review mode: auto, or a combination of plan, verdict and disagreement in that order (e.g. plan,verdict)';

alter table public.human_decisions drop constraint if exists human_decisions_switched_mode_to_check;
alter table public.human_decisions add constraint human_decisions_switched_mode_to_check
  check (switched_mode_to is null or switched_mode_to in (
    'auto', 'plan', 'verdict', 'disagreement', 'plan,verdict', 'plan,disagreement',
    'verdict,disagreement', 'plan,verdict,disagreement', 'supervised'));
