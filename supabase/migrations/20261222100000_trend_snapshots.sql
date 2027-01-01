-- Trending Topics (DEFAME DECISIONS.md #72; interface DECISIONS.md #46): snapshots of topics getting
-- more attention in GDELT's monitored online news over a window. Attention only: nothing here is a
-- claim, a classification or a verdict, and popularity is not evidence.
-- Apply in the SQL Editor of project fdwmnszimvfnzzgpwaba before running a DEFAME version with
-- /trends. It only adds a table and policies: existing data is untouched and no reset is needed.

create table if not exists public.trend_snapshots (
  id uuid primary key default gen_random_uuid(),
  params_key text not null,          -- source|window|country|language, for the cache
  source text not null default 'gdelt_doc',
  "window" text not null check ("window" in ('24h', '7d', '30d', 'custom')),
  range_start timestamptz not null,
  range_end timestamptz not null,
  country text,                      -- ISO code of the outlets' country filter, null = all
  language text,                     -- 'ar' | 'en', null = Arabic and English
  status text not null check (status in ('running', 'completed', 'partial', 'failed')),
  topics jsonb not null default '[]'::jsonb,
  sources jsonb not null default '[]'::jsonb,       -- each signal's status, kept separate
  limitations jsonb not null default '[]'::jsonb,
  gaps jsonb not null default '[]'::jsonb,
  error text,
  article_sample integer not null default 0,
  timezone text not null default 'UTC',
  requested_by uuid references auth.users (id) on delete set null,
  started_at timestamptz not null default now(),
  collected_at timestamptz,          -- when the refresh finished
  created_at timestamptz not null default now()
);

comment on table public.trend_snapshots is
  'Trending Topics snapshots (attention in monitored news, never a verdict). Written by DEFAME (service role).';

create index if not exists trend_snapshots_key_idx on public.trend_snapshots (params_key, started_at desc);

-- Any signed-in user can read snapshots (they hold public news links only); DEFAME writes them.
alter table public.trend_snapshots enable row level security;
grant select on public.trend_snapshots to authenticated;
grant all on public.trend_snapshots to service_role;

drop policy if exists "trend_snapshots read" on public.trend_snapshots;
create policy "trend_snapshots read" on public.trend_snapshots
  for select to authenticated using (true);
