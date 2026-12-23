// Switching accounts must never show, or write over, the other account's money.
import assert from 'node:assert/strict';
import {
  loadHook, mountHook, renderPage, createSupabase, deferred, settle, stubBrowser,
} from './helpers/harness.js';

stubBrowser();
console.log('--- Running user switch tests ---');

const goalRow = { id: 1, name: 'A goal', target_amount: 100, current_amount: 10 };

{
  const useSavingsGoals = await loadHook('hooks/useSavingsGoals.js');
  const held = deferred();
  globalThis.__SUPABASE__ = createSupabase((q) =>
    q.filters.user_id === 'a' ? { data: [goalRow], error: null } : held.promise);

  const hook = mountHook(useSavingsGoals, { userId: 'a' });
  await settle();
  assert.equal(hook.result.goals.length, 1);

  hook.rerender({ userId: 'b' });
  for (const { result } of hook.renders) {
    assert.deepEqual(result.goals, [], 'no render may show the previous user’s goals');
    assert.equal(result.loading, true);
  }
  held.resolve({ data: null, error: { message: 'boom' } });
  await settle();
  assert.deepEqual(hook.result.goals, []);
  assert.equal(hook.result.loadError, 'boom');
  assert.equal(hook.result.loading, false);

  const guest = mountHook(useSavingsGoals, { userId: null });
  assert.ok(guest.result.goals.length > 0);
  globalThis.__SUPABASE__ = createSupabase(() => new Promise(() => {}));
  guest.rerender({ userId: 'b' });
  assert.ok(guest.renders.every(({ result }) => result.goals.length === 0), 'sample goals must not carry over');
  console.log('✓ savings goals never leak across accounts');
}

const expenseRow = (id, userId) => ({ id, user_id: userId, amount: 5, category: 'Food', date: '2026-01-01', note: '' });

{
  const useExpenses = await loadHook('hooks/useExpenses.js');
  const held = { b: deferred(), insert: deferred(), remove: deferred() };
  globalThis.__SUPABASE__ = createSupabase((q) => {
    if (q.action === 'insert') return held.insert.promise;
    if (q.action === 'delete') return held.remove.promise;
    return q.filters.user_id === 'a' ? { data: [expenseRow(1, 'a')], error: null } : held.b.promise;
  });

  const hook = mountHook(useExpenses, { userId: 'a' });
  await settle();
  assert.equal(hook.result.expenses.length, 1);
  const adding = hook.result.addExpenses({ amount: 5, category: 'Food' });
  const removing = hook.result.deleteExpense(1);

  hook.rerender({ userId: 'b' });
  assert.ok(hook.renders.every(({ result }) => result.expenses.length === 0 && result.loading));
  held.b.resolve({ data: [expenseRow(9, 'b')], error: null });
  await settle();

  held.insert.resolve({ data: [expenseRow(2, 'a')], error: null });
  held.remove.resolve({ error: { message: 'late failure' } });
  assert.equal((await adding).length, 1, 'the caller still learns the insert succeeded');
  assert.equal(await removing, false);
  assert.deepEqual(hook.result.expenses.map((e) => e.id), [9]);
  assert.equal(hook.result.error, '');
  console.log('✓ expense loads and late mutations stay with their own account');
}

{
  const useUserSettings = await loadHook('hooks/useUserSettings.js');
  const held = deferred();
  globalThis.__SUPABASE__ = createSupabase((q) => {
    if (q.action === 'upsert') return { data: { monthly_budget: 900 }, error: null };
    if (q.filters.user_id === 'a') return { data: { monthly_budget: 500 }, error: null };
    if (q.filters.user_id === 'broken') return { data: null, error: { message: 'down' } };
    return held.promise;
  });

  const hook = mountHook(useUserSettings, { userId: 'a' });
  await settle();
  assert.equal(hook.result.settings.monthly_budget, 500);
  assert.equal(hook.result.isHydrated, true);

  hook.rerender({ userId: 'broken' });
  assert.ok(hook.renders.every(({ result }) => result.settings.monthly_budget === 0 && !result.isHydrated));
  await settle();
  assert.equal(hook.result.isHydrated, false, 'zero defaults after a failed load are not real settings');
  assert.equal(hook.result.error, 'down');

  hook.rerender({ userId: 'slow' });
  await hook.result.updateUserSettings({ monthly_budget: 900 });
  assert.equal(hook.result.isLoading, false);
  assert.equal(hook.result.error, '');
  held.resolve({ data: { monthly_budget: 1 }, error: null });
  await settle();
  assert.equal(hook.result.settings.monthly_budget, 900, 'an older load must not undo a save');
  console.log('✓ settings are per account and a save supersedes older loads');
}

{
  const saveButtons = (html) =>
    (html.match(/<button[^>]*>(?:(?!<\/button>).)*?Save[^<]*(?=<)/g) || []).map((button) => button.slice(0, button.indexOf('>') + 1));
  // Static rendering must not believe it has a DOM.
  delete globalThis.window;
  delete globalThis.document;
  const settingsPage = (props) => renderPage('pages/BudgetSettingsPage.jsx', props);

  // A budget that differs from the saved fields counts as an unsaved change, so the save bar shows.
  assert.equal(saveButtons(await settingsPage({})).length, 0, 'nothing to save, no save button');
  const ready = saveButtons(await settingsPage({ baseBudget: 500 }));
  assert.equal(ready.length, 1);
  assert.doesNotMatch(ready[0], /disabled=""/);
  assert.equal(saveButtons(await settingsPage({ baseBudget: 500, loading: true })).length, 0, 'no saving while the settings load');
  const failed = await settingsPage({ baseBudget: 500, error: 'down' });
  assert.match(saveButtons(failed)[0], /disabled=""/, 'no saving over settings that did not load');
  assert.match(failed, /Saving is disabled/);
  console.log('✓ budget settings cannot be saved before they load');

  const goalsPage = (props) => renderPage('pages/SavingsGoalsPage.jsx', { goals: [], ...props });
  assert.match(await goalsPage({}), /No savings goals created/);
  assert.doesNotMatch(await goalsPage({ loading: true }), /No savings goals created/);
  const broken = await goalsPage({ error: 'down' });
  assert.doesNotMatch(broken, /No savings goals created/);
  assert.match(broken, /down/);
  console.log('✓ the goals page shows loading and load failures instead of an empty list');
}

console.log('All user switch tests passed!');
process.exit(0);
