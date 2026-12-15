-- Migration: 024_planned_bills.sql
-- One-off bills the user knows are coming (car rego, insurance, a dentist visit), so the
-- month forecast can count them before they are paid. Paying one turns it into an expense.

create table if not exists public.planned_bills (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  amount numeric(12, 2) not null check (amount > 0),
  due_date date not null,
  category text not null default 'Bills',
  created_at timestamptz not null default now()
);

create index if not exists planned_bills_user_due_idx on public.planned_bills (user_id, due_date);

alter table public.planned_bills enable row level security;

drop policy if exists "users can manage own planned bills" on public.planned_bills;
create policy "users can manage own planned bills"
on public.planned_bills for all to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);
