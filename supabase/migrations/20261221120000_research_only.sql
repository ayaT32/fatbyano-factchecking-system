-- Research only (DECISIONS.md #49; DEFAME DECISIONS.md #75): a check that searches and summarises
-- the sources but gives no verdict. The fact-checker may add their own verdict afterwards.
-- Adds one column and one function, and allows one more value; no row is changed.
-- Apply in the SQL Editor of project fdwmnszimvfnzzgpwaba, after the earlier migrations.
-- Safe to run twice.

begin;

alter table public.claims add column if not exists research_only boolean not null default false;
comment on column public.claims.research_only is
  'true: DEFAME only searches and summarises the sources; verdict stays null until a fact-checker adds one';

-- 'research': a verdict the fact-checker added to a finished research-only check
alter table public.human_decisions drop constraint if exists human_decisions_pause_check;
alter table public.human_decisions add constraint human_decisions_pause_check
  check (pause in ('plan', 'search', 'disagree', 'nei', 'verdict', 'research'));

-- Saves the fact-checker's verdict: a human decision (kept, also when it is changed later), and the
-- label on the claim and its report. Only for those who may read the claim, and only for a
-- finished research-only check, so it can't replace the verdict of a full fact-check.
create or replace function public.add_research_verdict(_claim_id uuid, _label text, _reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.can_read_claim(_claim_id) then
    raise exception 'This claim was not found.';
  end if;
  if _label is null or coalesce(trim(_reason), '') = '' then
    raise exception 'A label and a reason are required.';
  end if;
  update public.claims
    set verdict = _label, settled_by = 'human'
    where id = _claim_id and research_only and status = 'done';
  if not found then
    raise exception 'A verdict can only be added to a finished research-only check.';
  end if;
  -- the table's own rules refuse a label that isn't one of Fatabyyano's six
  insert into public.human_decisions (claim_id, pause, answered_at, action, label, reason, decided_by)
    values (_claim_id, 'research', now(), 'label', _label, left(trim(_reason), 2000), auth.uid());
  update public.reports set verdict = _label where claim_id = _claim_id;
end;
$$;
revoke all on function public.add_research_verdict(uuid, text, text) from public, anon;
grant execute on function public.add_research_verdict(uuid, text, text) to authenticated;

commit;
