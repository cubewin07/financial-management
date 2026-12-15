-- Migration: 026_net_worth_snapshots.sql
-- One net worth reading per month, refreshed while the month is open, so the Investments page
-- can show how the total has moved over time.

create table if not exists public.net_worth_snapshots (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  month text not null check (month ~ '^\d{4}-\d{2}$'),
  net_worth numeric(14, 2) not null,
  liquid numeric(14, 2) not null default 0,
  recorded_at timestamptz not null default now(),
  unique (user_id, month)
);

alter table public.net_worth_snapshots enable row level security;

drop policy if exists "users can manage own net worth snapshots" on public.net_worth_snapshots;
create policy "users can manage own net worth snapshots"
on public.net_worth_snapshots for all to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);
