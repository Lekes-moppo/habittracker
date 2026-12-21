-- Habit 2027: eigene Tabelle im selben Supabase-Projekt wie der Zielplaner
-- (der Zielplaner und seine Tabelle "plans" bleiben unberührt)
-- In Supabase: SQL Editor → New query → alles einfügen → Run

create table if not exists public.habit_data (
  user_id    uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Row Level Security: jeder sieht und ändert NUR seine eigene Zeile
alter table public.habit_data enable row level security;

drop policy if exists "eigene Daten lesen"   on public.habit_data;
drop policy if exists "eigene Daten anlegen" on public.habit_data;
drop policy if exists "eigene Daten ändern"  on public.habit_data;

create policy "eigene Daten lesen" on public.habit_data
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "eigene Daten anlegen" on public.habit_data
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "eigene Daten ändern" on public.habit_data
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.habit_data from anon;
grant select, insert, update on public.habit_data to authenticated;

-- Schutz gegen Missbrauch: höchstens 2 MB pro Konto (normal sind ein paar hundert KB für Jahre)
alter table public.habit_data drop constraint if exists habit_data_size_limit;
alter table public.habit_data add constraint habit_data_size_limit check (pg_column_size(data) < 2000000);
