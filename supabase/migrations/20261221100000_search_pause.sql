-- The pause after the search (DECISIONS.md #46; DEFAME DECISIONS.md #71): a fourth review choice,
-- 'search', for general claims. DEFAME stores a mode's choices in this order, comma-separated:
-- plan, search, verdict, disagreement (e.g. 'plan,search'). At the pause the human's action can be
-- 'search' (their own searches); the new searches and the sources removed are saved as text in
-- human_decisions.feedback.
-- Only allows more values; no row is changed. Apply in the SQL Editor of project
-- fdwmnszimvfnzzgpwaba, after the earlier migrations. Safe to run twice.

begin;

alter table public.claims drop constraint if exists claims_mode_check;
alter table public.claims add constraint claims_mode_check
  check (mode in (
    'auto', 'supervised', 'plan', 'search', 'verdict', 'disagreement',
    'plan,search', 'plan,verdict', 'plan,disagreement',
    'search,verdict', 'search,disagreement', 'verdict,disagreement',
    'plan,search,verdict', 'plan,search,disagreement', 'plan,verdict,disagreement',
    'search,verdict,disagreement', 'plan,search,verdict,disagreement'));
comment on column public.claims.mode is
  'Review mode: auto, or a combination of plan, search, verdict and disagreement in that order (e.g. plan,verdict)';

alter table public.human_decisions drop constraint if exists human_decisions_switched_mode_to_check;
alter table public.human_decisions add constraint human_decisions_switched_mode_to_check
  check (switched_mode_to is null or switched_mode_to in (
    'auto', 'supervised', 'plan', 'search', 'verdict', 'disagreement',
    'plan,search', 'plan,verdict', 'plan,disagreement',
    'search,verdict', 'search,disagreement', 'verdict,disagreement',
    'plan,search,verdict', 'plan,search,disagreement', 'plan,verdict,disagreement',
    'search,verdict,disagreement', 'plan,search,verdict,disagreement'));

alter table public.human_decisions drop constraint if exists human_decisions_pause_check;
alter table public.human_decisions add constraint human_decisions_pause_check
  check (pause in ('plan', 'search', 'disagree', 'nei', 'verdict'));

alter table public.human_decisions drop constraint if exists human_decisions_action_check;
alter table public.human_decisions add constraint human_decisions_action_check
  check (action is null or action in ('continue', 'feedback', 'label', 'comment', 'search'));

commit;
