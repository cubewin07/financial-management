-- Migration: 025_income_entries.sql
-- Income actually received (pay days, side work, refunds), so each month can be compared with
-- the income the budget assumes.

create table if not exists public.income_entries (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  amount numeric(12, 2) not null check (amount > 0),
  received_on date not null,
  source text not null check (char_length(trim(source)) > 0),
  created_at timestamptz not null default now()
);

create index if not exists income_entries_user_received_idx on public.income_entries (user_id, received_on desc);

alter table public.income_entries enable row level security;

drop policy if exists "users can manage own income entries" on public.income_entries;
create policy "users can manage own income entries"
on public.income_entries for all to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);
