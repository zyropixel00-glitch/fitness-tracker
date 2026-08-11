-- Jalankan di Supabase > SQL Editor
-- Membuat tabel untuk Fitness Tracker

create table if not exists public.meta (
  id integer primary key default 1,
  "targetSteps" integer not null default 10000,
  "targetCalories" integer not null default 2000
);

create table if not exists public.days (
  date text primary key,
  steps integer not null default 0,
  calories integer not null default 0,
  foods jsonb not null default '[]'
);

alter table public.meta enable row level security;
alter table public.days enable row level security;

create policy "allow anon all" on public.meta for all using (true) with check (true);
create policy "allow anon all" on public.days for all using (true) with check (true);
