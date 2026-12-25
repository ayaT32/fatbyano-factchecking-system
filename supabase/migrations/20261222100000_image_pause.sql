-- The image pause (DECISIONS.md #50; DEFAME DECISIONS.md #78): after the pause on the text search,
-- the reverse image search runs and the claim pauses again. The fact-checker may search again with
-- another image: the pause is called 'image', and so is that answer. Nothing else changes; existing
-- rows stay as they are.
begin;

alter table public.human_decisions drop constraint if exists human_decisions_pause_check;
alter table public.human_decisions add constraint human_decisions_pause_check
  check (pause in ('plan', 'search', 'image', 'disagree', 'nei', 'verdict', 'research'));

alter table public.human_decisions drop constraint if exists human_decisions_action_check;
alter table public.human_decisions add constraint human_decisions_action_check
  check (action is null or action in ('continue', 'feedback', 'label', 'comment', 'search', 'image'));

commit;
