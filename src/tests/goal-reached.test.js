// Reaching a savings goal is celebrated once: not again after more deposits, a reload, an edit or on another device.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSupabase, loadHook, mountHook, renderPage, settle } from './helpers/harness.js';

console.log('--- Running goal reached tests ---');

const useSavingsGoals = await loadHook('hooks/useSavingsGoals.js');

/** A database with one goal. `rows` can be changed by the test, as another device would. */
function database(goal, { reachedError = null, depositError = null } = {}) {
  const row = { id: 7, name: 'Trip', target_amount: 100, current_amount: 0, currency: 'NZD', reached_at: null, ...goal };
  const client = createSupabase((q) => {
    if (q.rpc) {
      if (depositError) return { data: null, error: depositError };
      row.current_amount += q.payload.deposit_amount;
      return { data: row.current_amount, error: null };
    }
    if (q.action === 'update' && 'reached_at' in q.payload) {
      if (reachedError) return { data: null, error: reachedError };
      if (row.reached_at) return { data: [], error: null };
      row.reached_at = q.payload.reached_at;
      return { data: [{ id: row.id }], error: null };
    }
    return { data: [{ ...row }], error: null };
  });
  globalThis.__SUPABASE__ = client;
  return { row, client };
}

async function open() {
  const hook = mountHook(useSavingsGoals, { userId: 'a' });
  await settle();
  return hook;
}

async function deposit(hook, amount) {
  await hook.result.addDeposit(7, amount);
  await settle();
}

{
  const { row, client } = database({ current_amount: 80, reward_label: 'Dinner' });
  const hook = await open();
  assert.equal(hook.result.reachedGoal, null);
  await deposit(hook, 19.99);
  assert.equal(hook.result.reachedGoal, null, 'one cent short is not reached');
  await deposit(hook, 0.01);
  assert.equal(hook.result.reachedGoal?.name, 'Trip');
  assert.equal(hook.result.reachedGoal.reward_label, 'Dinner');
  assert.ok(row.reached_at);

  hook.result.dismissReachedGoal();
  assert.equal(hook.result.reachedGoal, null);
  await deposit(hook, 50);
  assert.equal(hook.result.reachedGoal, null, 'money after the target is not a second celebration');

  row.target_amount = 500; // the goal is edited, then reached again
  const later = await open();
  await deposit(later, 400);
  assert.equal(later.result.reachedGoal, null, 'a goal is celebrated only the first time');
  assert.equal(client.log.filter((q) => q.payload && 'reached_at' in q.payload).length, 1);
  console.log('✓ a goal is celebrated once, even after more deposits, a reload and an edit');
}

{
  const { row } = database({ current_amount: 90 });
  const [first, second] = [await open(), await open()];
  await deposit(first, 10);
  assert.ok(first.result.reachedGoal);
  await deposit(second, 10); // still shows 90 here, the database has 100
  assert.equal(row.current_amount, 110);
  assert.equal(second.result.reachedGoal, null);

  const other = database({ current_amount: 90 });
  const stale = await open();
  other.row.reached_at = '2026-01-01T00:00:00Z';
  await deposit(stale, 10);
  assert.equal(stale.result.reachedGoal, null, 'the database decides who was first');
  console.log('✓ two devices never both celebrate');
}

{
  database({ current_amount: 0 });
  const hook = await open();
  await Promise.all([hook.result.addDeposit(7, 60), hook.result.addDeposit(7, 60)]);
  await settle();
  assert.ok(hook.result.reachedGoal, 'the second of two quick deposits reaches it');

  database({ current_amount: 90 }, { depositError: { code: '500', message: 'down' } });
  const failing = await open();
  await assert.rejects(() => failing.result.addDeposit(7, 10));
  await settle();
  assert.equal(failing.result.reachedGoal, null, 'a deposit that was not saved reaches nothing');
  console.log('✓ only saved deposits count');
}

{
  database({ current_amount: 90 }, { reachedError: { code: 'PGRST204', message: 'no column' } });
  const hook = await open();
  await deposit(hook, 10);
  assert.ok(hook.result.reachedGoal, 'works before migration 029');
  assert.equal(hook.result.error, null);
  hook.rerender({ userId: 'b' });
  assert.ok(hook.renders.every(({ result }) => result.reachedGoal === null), 'another account never sees it');

  globalThis.__SUPABASE__ = createSupabase((q) =>
    q.action === 'insert' ? { data: null, error: { code: 'PGRST204', message: 'no column' } } : { data: [], error: null });
  const old = await open();
  const goal = { name: 'Trip', target_amount: 100, reward_label: ' Dinner ' };
  assert.match((await old.result.addGoal(goal)).error.message, /migration 029/);
  const insert = globalThis.__SUPABASE__.log.find((q) => q.action === 'insert');
  assert.equal(insert.payload[0].reward_label, 'Dinner');
  await old.result.addGoal({ name: 'Trip', target_amount: 100, reward_label: '' });
  assert.ok(!('reward_label' in globalThis.__SUPABASE__.log.at(-1).payload[0]), 'a goal without a reward saves on an old database');
  console.log('✓ works on a database without migration 029');
}

{
  const guest = mountHook(useSavingsGoals, { userId: null });
  await guest.result.addDeposit('starter-3', 700);
  await settle();
  assert.equal(guest.result.reachedGoal?.name, 'Vacation Trip');
  console.log('✓ sample goals celebrate too');
}

{
  const goals = [
    { id: 1, name: 'Open', target_amount: 100, current_amount: 10, currency: 'NZD', reward_label: 'New bike' },
    { id: 2, name: 'Full', target_amount: 100, current_amount: 100, currency: 'NZD', reward_label: 'Night out' },
  ];
  const html = await renderPage('pages/SavingsGoalsPage.jsx', { goals, defaultCurrency: 'NZD' });
  assert.match(html, /Reward: New bike/);
  assert.match(html, /Reward earned: Night out/);

  const sql = readFileSync(new URL('../../supabase/migrations/029_goal_reached.sql', import.meta.url), 'utf8');
  assert.match(sql, /set reached_at = now\(\)\s+where reached_at is null\s+and current_amount >= target_amount/,
    'goals that are already full must not be celebrated after an edit');
  console.log('✓ goal cards show the reward');
}

console.log('All goal reached tests passed!');
