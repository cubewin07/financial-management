// Search/export, forecast, merchant memory, alerts, bills, income, net worth, month report,
// splits and bank CSV import: the pure helpers behind each feature.
import assert from 'node:assert/strict';
import {
  buildTransactionsCsv,
  escapeCsvCell,
  filterTransactions,
  sortTransactions,
  summarizeTransactions,
} from '../utils/transactionSearch.js';

console.log('--- Running power feature tests ---');

const sample = [
  { id: 1, date: '2026-11-03', amount: 12.5, category: 'Food', note: 'Coffee beans' },
  { id: 2, date: '2026-11-10', amount: 210, category: 'Shopping', note: 'Desk monitor' },
  { id: 3, date: '2026-12-01', amount: 74.3, category: 'Food', note: 'Countdown groceries' },
  { id: 'sub-exp-4', date: '2026-12-05', amount: 24.99, category: 'Subscriptions', note: 'Netflix', subscription_id: 4 },
];

{
  assert.equal(filterTransactions(sample, {}).length, 4, 'empty filters match everything');
  assert.deepEqual(filterTransactions(sample, { query: 'COUNTDOWN' }).map((e) => e.id), [3], 'search is case-insensitive');
  assert.deepEqual(filterTransactions(sample, { query: 'food' }).map((e) => e.id), [1, 3], 'search matches category');
  assert.deepEqual(filterTransactions(sample, { category: 'Shopping' }).map((e) => e.id), [2]);
  assert.deepEqual(filterTransactions(sample, { from: '2026-11-10', to: '2026-12-01' }).map((e) => e.id), [2, 3], 'date range is inclusive');
  assert.deepEqual(filterTransactions(sample, { min: '20', max: '100' }).map((e) => e.id), [3, 'sub-exp-4'], 'amount range is inclusive');
  assert.deepEqual(sortTransactions(sample, 'largest').map((e) => e.id), [2, 3, 'sub-exp-4', 1]);
  assert.deepEqual(sortTransactions(sample, 'oldest').map((e) => e.id), [1, 2, 3, 'sub-exp-4']);
  assert.deepEqual(summarizeTransactions(sample), { count: 4, total: 321.79 });
  console.log('✓ transactions filter by text, category, dates and amounts, and sort');
}

{
  assert.equal(escapeCsvCell('plain'), 'plain');
  assert.equal(escapeCsvCell('Lunch, with "Sam"'), '"Lunch, with ""Sam"""');
  assert.equal(escapeCsvCell('=HYPERLINK("x")'), '"\'=HYPERLINK(""x"")"', 'formula-looking text is neutralised');
  assert.equal(escapeCsvCell('-12.50'), '-12.50', 'negative numbers are left alone');
  const csv = buildTransactionsCsv(sample.slice(2), 'NZD').split('\r\n');
  assert.equal(csv[0], 'Date,Description,Category,Amount (NZD),Type');
  assert.equal(csv[1], '2026-12-01,Countdown groceries,Food,74.30,Expense');
  assert.equal(csv[2], '2026-12-05,Netflix,Subscriptions,24.99,Subscription');
  console.log('✓ CSV export quotes cells, blocks formulas and labels subscriptions');
}

console.log('All power feature tests passed!');
