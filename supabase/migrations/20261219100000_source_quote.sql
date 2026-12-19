-- Each source's exact quote (DECISIONS.md #45; DEFAME DECISIONS.md #68).
-- Adds a column only: older sources simply have none, no reset needed.

-- The page's most relevant sentence(s), copied word for word by DEFAME and checked to be on the
-- page; the interface links to the page at exactly this text (#:~:text=...)
alter table public.evidence_sources
  add column if not exists quote text;
