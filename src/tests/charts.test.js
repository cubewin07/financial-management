// Chart foundations: category colours stay distinct and axes land on round numbers.
import assert from 'node:assert/strict';
import { CATEGORIES, CATEGORY_COLOR_PALETTE, getCategoryColor, getGoalPace, getMonthlySavingsNeeded, getPurchaseSizes, getWeekdayAverages, normalizeCustomRange } from '../utils/finance.js';
import { getUpcomingCharges } from '../utils/subscriptions.js';
import { getNiceTicks } from '../utils/chartScale.js';

console.log('--- Running chart tests ---');

{
  const colors = CATEGORIES.map(getCategoryColor);
  assert.equal(new Set(colors).size, CATEGORIES.length, 'no two built-in categories share a colour');
  assert.equal(getCategoryColor(' FOOD '), getCategoryColor('Food'));
  assert.ok(CATEGORY_COLOR_PALETTE.includes(getCategoryColor('Pets')), 'custom categories get a palette hue');
  assert.equal(getCategoryColor('Pets'), getCategoryColor('pets'), 'and keep it');
  console.log('✓ category colours are distinct and stable');
}

{
  assert.deepEqual(getNiceTicks(1681.56), [0, 500, 1000, 1500, 2000]);
  assert.deepEqual(getNiceTicks(100), [0, 25, 50, 75, 100]);
  assert.deepEqual(getNiceTicks(34200, { min: 30100 }), [30000, 32000, 34000, 36000]);
  assert.deepEqual(getNiceTicks(0), [0, 1], 'an empty chart still has an axis');
  for (const max of [0.8, 7, 63, 419, 9999, 123456]) {
    const ticks = getNiceTicks(max);
    assert.equal(ticks[0], 0);
    assert.ok(ticks.at(-1) >= max && ticks.length <= 6, `${max} fits in ${ticks}`);
  }
  console.log('✓ axis ticks are round and cover the data');
}

{
  // December 2026 starts on a Tuesday, so 1-9 December holds two Tuesdays and Wednesdays, one of the rest.
  const days = getWeekdayAverages(
    [{ date: '2026-12-01', amount: 30 }, { date: '2026-12-08', amount: 10 }, { date: '2026-12-05', amount: 25 }],
    { start: '2026-12-01', end: '2026-12-09' },
  );
  assert.deepEqual(days.map((day) => day.count), [1, 2, 2, 1, 1, 1, 1]);
  assert.equal(days[1].average, 20, 'two Tuesdays share their total');
  assert.equal(days[5].average, 25, 'one Saturday keeps its own');
  assert.ok(getWeekdayAverages([]).every((day) => day.average === 0 && day.count === 0));
  console.log('✓ weekday averages divide by how often each day occurs');
}

{
  const sizes = getPurchaseSizes([{ amount: 19.99 }, { amount: 20 }, { amount: 250 }, { amount: 300 }, { amount: 'x' }]);
  assert.deepEqual(sizes.map((band) => band.count), [1, 1, 0, 0, 2], 'edges belong to the higher band');
  assert.equal(sizes[4].total, 550);
  console.log('✓ purchases are grouped by size');
}

{
  const months = (start, end) => normalizeCustomRange({ start, end }).months;
  assert.equal(months('2026-08-01', '2026-08-31'), 1, 'a 31-day month is one month of budget');
  assert.equal(months('2026-02-01', '2026-02-28'), 1);
  assert.equal(months('2025-12-01', '2026-02-28'), 3, 'whole months count across a year end');
  assert.equal(months('2026-08-02', '2026-09-30'), 2, 'other ranges use 30-day months');
  assert.equal(months('2026-08-05', '2026-08-09'), 1);
  console.log('✓ custom ranges of whole months get exactly that many monthly budgets');
}

{
  const today = new Date(2026, 11, 22);
  const charges = getUpcomingCharges(
    [
      { id: 1, label: 'Gym', active: true, frequency: 'weekly', start_date: '2026-12-04', amount: 10 },
      { id: 2, label: 'Phone', active: true, frequency: 'monthly', start_date: '2026-11-28', amount: 40, skipped_dates: ['2026-12-28'] },
      { id: 3, label: 'Paused', active: false, frequency: 'weekly', start_date: '2026-12-04', amount: 99, ended_on: '2026-12-31' },
      { id: 4, label: 'No rate', active: true, frequency: 'weekly', start_date: '2026-12-04', amount: 99, conversion_missing: true },
    ],
    [{ name: 'Rego', amount: '118', due_date: '2026-12-25' }, { name: 'Overdue', amount: 5, due_date: '2026-12-01' }],
    { today, days: 14 },
  );
  assert.deepEqual(
    charges.map((charge) => [charge.date, charge.name, charge.kind]),
    [['2026-12-22', 'Overdue', 'bill'], ['2026-12-25', 'Rego', 'bill'], ['2026-12-25', 'Gym', 'subscription'], ['2027-01-01', 'Gym', 'subscription']],
    'weekly charges repeat; an overdue bill counts as due today; skipped, paused and unpriced ones are left out',
  );
  console.log('✓ upcoming charges cover subscriptions and planned bills');
}

{
  const now = new Date(2026, 11, 1);
  const goal = (extra) => ({ target_amount: 1000, current_amount: 400, deadline_date: '2027-01-30', ...extra });
  assert.equal(getGoalPace(goal(), now).monthlyNeeded, 300, '600 over 60 days is 300 a month');
  assert.equal(getGoalPace(goal({ deadline_date: null }), now), null);
  assert.equal(getGoalPace(goal({ deadline_date: '2026-11-30' }), now).monthlyNeeded, 0, 'a missed deadline has no pace');
  assert.equal(
    getMonthlySavingsNeeded(
      [goal(), goal({ base_target_amount: 2000, base_current_amount: 800 }), goal({ conversion_missing: true }), goal({ deadline_date: null }), goal({ current_amount: 1000 })],
      now,
    ),
    900,
    'converted goals use the budget currency; open, reached and unpriced ones add nothing',
  );
  console.log('✓ savings pace adds up across goals');
}

console.log('All chart tests passed!');
process.exit(0);
