-- Reverse image search pages that show the claim image but could not be read (e.g. Facebook,
-- Instagram, TikTok): kept as sources marked "seen on, not read" (DEFAME DECISIONS.md #51).
-- Apply in the SQL Editor of project fdwmnszimvfnzzgpwaba, after the earlier migrations,
-- and before running a DEFAME version that writes this column.

alter table public.evidence_sources add column if not exists seen_only boolean not null default false;
comment on column public.evidence_sources.seen_only is
  'true when reverse image search found the claim image on this page but the page could not be read';
