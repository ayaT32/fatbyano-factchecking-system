-- Image checks: OCR, AI-image detection, provenance (C2PA + metadata) and Error Level Analysis
-- for a claim's uploaded image (DEFAME DECISIONS.md #56; interface DECISIONS.md, "Image checks").
-- These are supporting evidence for the fact-checker only: they are never a verdict and DEFAME
-- never uses them to set claims.final_verdict.
-- Apply in the SQL Editor of project fdwmnszimvfnzzgpwaba, after the earlier migrations, and
-- before running a DEFAME version with /image-checks. It only adds a table, a bucket and
-- policies: existing claims are untouched and no reset is needed.

create table if not exists public.image_checks (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null references public.claims (id) on delete cascade,
  check_type text not null check (check_type in ('ocr', 'ai_detection', 'provenance', 'ela')),
  provider text not null default '',
  status text not null check (status in ('running', 'completed', 'no_result', 'pending', 'inconclusive',
                                         'unsupported', 'not_configured', 'failed')),
  label text,                       -- the provider's own label, as returned
  score double precision,           -- 0..1 where given; an estimate that may be wrong
  details jsonb not null default '{}'::jsonb,
  error text,
  image_path text,                  -- e.g. the ELA view, in the image-checks bucket
  -- OCR text as corrected by a fact-checker (the original stays in details->>'text')
  edited_text text,
  edited_by uuid references auth.users (id) on delete set null,
  edited_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (claim_id, check_type)
);

comment on table public.image_checks is
  'Automated image checks for review (supporting evidence), never a verdict. Written by DEFAME (service role).';

create index if not exists image_checks_claim_id_idx on public.image_checks (claim_id);

create or replace function public.touch_image_checks()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists image_checks_touch on public.image_checks;
create trigger image_checks_touch before update on public.image_checks
  for each row execute function public.touch_image_checks();

-- Access: whoever can read the claim can read its checks; a fact-checker may only correct the
-- OCR text (column grants), DEFAME writes everything else with the service role.
alter table public.image_checks enable row level security;
grant select on public.image_checks to authenticated;
grant update (edited_text, edited_by, edited_at) on public.image_checks to authenticated;
grant all on public.image_checks to service_role;

drop policy if exists "image_checks read" on public.image_checks;
create policy "image_checks read" on public.image_checks
  for select to authenticated using (public.can_read_claim(claim_id));

drop policy if exists "image_checks edit ocr" on public.image_checks;
create policy "image_checks edit ocr" on public.image_checks
  for update to authenticated
  using (check_type = 'ocr' and public.can_read_claim(claim_id))
  with check (check_type = 'ocr' and edited_by = auth.uid() and public.can_read_claim(claim_id));

-- Live updates, so the screen fills in as each check finishes (RLS still applies)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'image_checks') then
    alter publication supabase_realtime add table public.image_checks;
  end if;
end $$;

-- Private bucket for the ELA views, stored as <claim id>/ela.png by DEFAME
insert into storage.buckets (id, name, public)
values ('image-checks', 'image-checks', false)
on conflict (id) do nothing;

drop policy if exists "image check files read" on storage.objects;
create policy "image check files read" on storage.objects
  for select to authenticated
  using (bucket_id = 'image-checks' and public.can_read_claim_file(name));
