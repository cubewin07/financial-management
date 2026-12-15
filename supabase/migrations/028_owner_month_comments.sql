-- Migration: 028_owner_month_comments.sql
-- 003 dropped the owner's month comment policy and only re-added reviewer inserts, so an owner
-- sharing a month report with their reviewers was refused by RLS. Owners may add comments to
-- their own months, mirroring "owner can insert expense comments" from 004.

drop policy if exists "owner can insert month comments" on public.month_comments;
create policy "owner can insert month comments"
on public.month_comments
for insert
with check (
  author_role = 'owner'
  and auth.uid() = user_id
  and public.is_budget_owner_account()
);
