-- Migration: 027_expense_splits.sql
-- Costs shared with another person. Only the user's own share is recorded as an expense; the
-- rest is a balance with that person until it is settled.
-- amount > 0: they owe the user. amount < 0: the user owes them.

create table if not exists public.expense_splits (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  expense_id bigint references public.expenses(id) on delete set null,
  person text not null check (char_length(trim(person)) > 0),
  description text not null check (char_length(trim(description)) > 0),
  total numeric(12, 2) not null check (total > 0),
  amount numeric(12, 2) not null check (amount <> 0),
  date date not null,
  settled_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists expense_splits_user_open_idx on public.expense_splits (user_id, settled_at);

alter table public.expense_splits enable row level security;

drop policy if exists "users can manage own expense splits" on public.expense_splits;
create policy "users can manage own expense splits"
on public.expense_splits for all to authenticated
using (auth.uid() = user_id)
with check (
  auth.uid() = user_id
  -- A split may only point at one of the user's own expenses.
  and (
    expense_id is null
    or exists (select 1 from public.expenses e where e.id = expense_id and e.user_id = auth.uid())
  )
);
