-- Migration 029: When a savings goal was first reached, and an optional reward for it
-- The app sets reached_at once, when a deposit takes a goal to its target, and celebrates only then.

alter table public.savings_goals
  add column if not exists reached_at timestamptz,
  add column if not exists reward_label text;

alter table public.savings_goals drop constraint if exists savings_goals_reward_label_length;
alter table public.savings_goals
  add constraint savings_goals_reward_label_length check (reward_label is null or char_length(reward_label) between 1 and 80);

-- Goals that are already full were reached before this feature, so they are not celebrated later.
update public.savings_goals
set reached_at = now()
where reached_at is null
  and current_amount >= target_amount;
