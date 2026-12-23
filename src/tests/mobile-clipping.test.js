// On a 320-390px phone, money, titles and the month switcher must wrap instead of clipping.
import assert from 'node:assert/strict';
import { renderPage } from './helpers/harness.js';

console.log('--- Running mobile clipping tests ---');

const classesOf = (html, text) => {
  const escaped = text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = html.match(new RegExp(`class="([^"]*)"[^>]*>(?:<!-- -->)?${escaped}`));
  assert.ok(match, `"${text}" is rendered`);
  return match[1].split(/\s+/);
};
const has = (classes, name) => classes.includes(name);

{
  const html = await renderPage('components/breakdown/TopExpensesRow.jsx', {
    expenses: [{ id: 1, note: 'Insurance premium', category: 'Bills', date: '2026-11-12', amount: 1234.5 }],
  });
  assert.match(html, /flex flex-col sm:flex-row/, 'amount and actions drop to a second line');
  assert.ok(!has(classesOf(html, 'Insurance premium'), 'truncate'));
  console.log('✓ top expense titles get the full width');
}

{
  const html = await renderPage('components/subscriptions/SubscriptionCard.jsx', {
    onClick() {},
    subscription: { id: 1, label: 'Creative Cloud', active: true, start_date: '2026-12-01', frequency: 'monthly', amount: 12.5 },
  });
  assert.ok(!has(classesOf(html, 'Creative Cloud'), 'truncate'));
  const cost = html.match(/<span class="([^"]*)">[^<]*12\.50\/m/);
  assert.ok(cost && !has(cost[1].split(' '), 'truncate'), 'the monthly cost is never cut off');
  console.log('✓ subscription name and cost are readable');
}

{
  const html = await renderPage('components/breakdown/DayOfWeekChart.jsx', {
    expenses: [{ id: 1, date: '2026-11-12', amount: 12345, category: 'x' }],
  });
  const pill = html.match(/<div title="[^"]*" class="([^"]*)"/)[1].split(/\s+/);
  assert.ok(has(pill, 'hidden') && has(pill, 'sm:block'));
  console.log('✓ per-bar value pills are hidden on phones');
}

{
  const html = await renderPage('components/dashboard/BalanceHero.jsx', {
    remaining: 5, effectiveBudget: 200000, spent: 123456.78, budgetTopUp: 54321.5,
  });
  assert.match(html, /grid-cols-1 sm:grid-cols-4/);
  assert.ok(!has(classesOf(html, '+'), 'truncate'));
  console.log('✓ budget amounts are stacked on phones');
}

{
  const html = await renderPage('components/reviewer/CandidateRow.jsx', {
    compact: true,
    candidate: { owner_user_id: 'a', owner_email: 'alexandria@example.com' },
    overview: { status: 'none', monthSpent: 10, monthlyBudget: 20 },
  });
  assert.match(html, /flex flex-wrap items-center justify-between gap-2/);
  assert.ok(!has(classesOf(html, 'Alexandria'), 'truncate'));
  console.log('✓ compact reviewer rows wrap');
}

{
  const html = await renderPage('components/reviewer/AdviceHistory.jsx', { monthKey: '2026-09' });
  assert.match(html, /flex flex-wrap items-center justify-between gap-2/);
  assert.ok(has(classesOf(html, 'Monthly advice'), 'whitespace-nowrap'));
  console.log('✓ advice month switcher wraps below its heading');
}

{
  const expense = { id: 1, note: 'Anniversary dinner at the Harbourside', category: 'Food', date: '2026-12-01', amount: 1377500 };
  const html = await renderPage('components/dashboard/TransactionList.jsx', { expenses: [expense], defaultCurrency: 'VND' });
  assert.ok(!has(classesOf(html, 'Anniversary'), 'truncate'));
  assert.match(html, />₫1,377,500</, 'đồng has no cents');
  console.log('✓ long names wrap and đồng amounts carry no decimals');
}

{
  const html = await renderPage('components/breakdown/PeriodSummary.jsx', {
    total: 44963250,
    currency: 'VND',
    split: { fixedPercent: 0, fixedTotal: 0, discretionaryPercent: 100, discretionaryTotal: 44963250 },
  });
  assert.match(html, /class="fit-amount" style="--chars:11">₫44,963,250</, 'the headline amount shrinks by its length');
  console.log('✓ large amounts stay on one line');
}

{
  const config = (await import('../../tailwind.config.js')).default;
  assert.ok(Object.values(config.theme.screens).every((width) => width.endsWith('rem')));
  console.log('✓ breakpoints follow the reader’s text size');
}

console.log('All mobile clipping tests passed!');
