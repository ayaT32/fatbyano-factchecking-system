-- Community Forensics joins the image checks, for the fact-checker only (DECISIONS.md #56; DEFAME DECISIONS.md #81).
-- Only widens the allowed check_type values: existing rows are untouched, no reset needed.
-- Apply in the SQL Editor of project fdwmnszimvfnzzgpwaba, after 20261216120000_trufor_image_check.sql.

alter table public.image_checks drop constraint if exists image_checks_check_type_check;
alter table public.image_checks add constraint image_checks_check_type_check
  check (check_type in ('ocr', 'ai_detection', 'community_forensics', 'provenance', 'ela', 'trufor'));
