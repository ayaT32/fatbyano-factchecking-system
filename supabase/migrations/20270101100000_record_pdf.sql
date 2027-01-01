-- The detailed report (every step, the Reviewer's checks, statistics) as a second PDF next to the
-- Fatabyyano-style article (DEFAME DECISIONS.md #99). The file sits in the same private "reports"
-- bucket, so the existing storage and row policies already cover it.
alter table public.reports add column if not exists record_pdf_path text;
