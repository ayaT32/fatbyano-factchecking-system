-- TruFor joins the image checks as a fifth, human-only check (DECISIONS.md #38; DEFAME DECISIONS.md #60).
-- Only widens the allowed check_type values: existing rows are untouched, no reset needed.
-- Apply in the SQL Editor of project fdwmnszimvfnzzgpwaba, after 20261209100000_image_checks.sql.

alter table public.image_checks drop constraint if exists image_checks_check_type_check;
alter table public.image_checks add constraint image_checks_check_type_check
  check (check_type in ('ocr', 'ai_detection', 'provenance', 'ela', 'trufor'));
