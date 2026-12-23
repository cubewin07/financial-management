// Search/export, forecast, merchant memory, alerts, bills, income, net worth, month report,
// splits and bank CSV import: the pure helpers behind each feature.
import assert from 'node:assert/strict';
import {
  buildTransactionsCsv,
  escapeCsvCell,
  filterTransactions,
  getMonthOfDateRange,
  getTransactionsPath,
  readTransactionFilters,
  writeTransactionFilters,
  sortTransactions,
  summarizeTransactions,
} from '../utils/transactionSearch.js';
import {
  getForecastConfidence,
  getForecastInputs,
  getMonthPace,
  getOneOffThreshold,
  roundCurrency,
} from '../utils/finance.js';
import { getBudgetAlerts } from '../utils/budgetAlerts.js';
import { getKnownPeople, getOpenSplitIds, getSplitBalances, planSplit } from '../utils/splits.js';
import { buildMonthReport, formatMonthReportSummary, getMonthRunningTotals, getMonthlyHistory, getReportMonths, getUsualCategorySpending } from '../utils/monthReport.js';
import { getNetWorthChange, getNetWorthSeries, shouldRecordNetWorth } from '../utils/netWorth.js';
import { getAverageLeftover, getGoalPlan } from '../utils/goalPlan.js';
import { getIncomeForMonth, getIncomeHistory, sortIncomeEntries } from '../utils/incomeLog.js';
import { describeDue, getPlannedBillsDueThisMonth, sortPlannedBills } from '../utils/plannedBills.js';
import {
  buildImportCandidates,
  detectColumns,
  detectDateOrder,
  parseAmount,
  parseBankDate,
  parseCsv,
} from '../utils/bankImport.js';
import { buildMerchantMemory, getFrequentMerchants, normalizeMerchant, suggestCategory } from '../utils/merchantMemory.js';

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
  const expenses = [
    { date: '2026-11-05', amount: 1500 },
    { date: '2026-10-05', amount: 2500 },
    { date: '2026-09-05', amount: 900 },
    { date: '2026-12-05', amount: 9999 },
  ];
  const incomeEntries = [
    { received_on: '2026-11-15', amount: 2000 },
    { received_on: '2026-10-15', amount: 2100 },
    { received_on: '2026-12-15', amount: 2000 },
  ];
  assert.deepEqual(
    getAverageLeftover({ expenses, incomeEntries, currentMonth: '2026-12' }),
    { average: 50, months: 2 },
    'averages finished months with income: 500 kept and 400 short, September and December left out',
  );
  assert.equal(getAverageLeftover({ expenses, currentMonth: '2026-12' }), null, 'no income means nothing to compare');

  const now = new Date(2026, 11, 1, 12);
  const goal = (id, target, saved, deadline) => ({ id, name: `Goal ${id}`, target_amount: target, current_amount: saved, deadline_date: deadline });
  const plan = getGoalPlan([goal(1, 300, 0, '2027-02-28'), goal(2, 100, 100, '2027-02-28'), goal(3, 600, 0, '2027-05-30'), goal(4, 50, 0, null)], now);
  assert.deepEqual(plan.series.map((item) => item.label), ['Goal 1', 'Goal 3'], 'reached goals and goals with no deadline need nothing');
  assert.deepEqual(plan.months.map((row) => row.total), [200, 200, 200, 100, 100, 100], 'the total drops when a goal is done');
  assert.equal(plan.months[0].month, '2026-12');
  assert.equal(getGoalPlan([goal(1, 90000, 0, '2040-01-01')], now).months.length, 24, 'long goals stop at two years');
  assert.deepEqual(getGoalPlan([], now), { series: [], months: [] });
  const many = getGoalPlan([1, 2, 3, 4, 5, 6].map((id) => goal(id, 300, 0, '2027-02-28')), now);
  assert.equal(many.series.at(-1).label, 'Other goals');
  assert.equal(many.months[0].other, 200, 'goals past the fourth share one series');
  console.log('✓ goal plan steps down as goals finish and compares with what is usually left');
}

{
  const expenses = [
    { date: '2026-12-02', amount: 999, category: 'Food' },
    { date: '2026-11-02', amount: 100, category: 'Food' },
    { date: '2026-10-02', amount: 50, category: 'Food' },
    { date: '2026-10-09', amount: 30, category: 'Health' },
  ];
  assert.deepEqual(
    getUsualCategorySpending({ expenses, currentMonth: '2026-12' }),
    { Food: 75, Health: 15 },
    'averages the finished months there are, without the month in progress',
  );
  assert.deepEqual(getUsualCategorySpending({ expenses: expenses.slice(0, 1), currentMonth: '2026-12' }), {});
  console.log('✓ usual spending per category ignores the month in progress');
}

{
  const filters = { query: 'desk lamp', category: 'Food & drink', from: '2026-12-01', to: '2026-12-31', min: '5', max: '' };
  assert.deepEqual(readTransactionFilters(writeTransactionFilters(filters)), filters, 'filters survive a round trip through the address');
  assert.equal(writeTransactionFilters({ category: 'all', query: '' }).toString(), '', 'unset filters stay out of the address');
  assert.deepEqual(
    readTransactionFilters(new URLSearchParams('from=yesterday&to=2026-13-45&min=-5&max=lots')),
    { query: '', category: 'all', from: '', to: '', min: '', max: '' },
    'unusable values are ignored',
  );
  assert.equal(getTransactionsPath({ category: 'Food', month: '2027-02' }), '/transactions?category=Food&from=2027-02-01&to=2027-02-28');
  assert.equal(getTransactionsPath(), '/transactions');
  assert.equal(getMonthOfDateRange('2026-12-01', '2026-12-31'), '2026-12');
  assert.equal(getMonthOfDateRange('2026-12-01', '2026-12-30'), null, 'part of a month is not a month');
  assert.equal(getMonthOfDateRange('', '2026-12-31'), null);
  console.log('✓ transaction filters can be linked to and read back');
}

{
  assert.equal(escapeCsvCell('plain'), 'plain');
  assert.equal(escapeCsvCell('Lunch, with "Sam"'), '"Lunch, with ""Sam"""');
  assert.equal(escapeCsvCell('=HYPERLINK("x")'), '"\'=HYPERLINK(""x"")"', 'formula-looking text is neutralised');
  assert.equal(escapeCsvCell('-12.50'), '-12.50', 'negative numbers are left alone');
  assert.equal(escapeCsvCell('\t=1+1'), "'\t=1+1", 'a leading tab is neutralised too');
  assert.equal(escapeCsvCell('\r=1+1'), '"\'\r=1+1"', 'a leading carriage return is neutralised and quoted');
  const csv = buildTransactionsCsv(sample.slice(2), 'NZD').split('\r\n');
  assert.equal(csv[0], 'Date,Description,Category,Amount (NZD),Type');
  assert.equal(csv[1], '2026-12-01,Countdown groceries,Food,74.30,Expense');
  assert.equal(csv[2], '2026-12-05,Netflix,Subscriptions,24.99,Subscription');
  console.log('✓ CSV export quotes cells, blocks formulas and labels subscriptions');
}

{
  const now = new Date(2026, 11, 2, 12);
  const month = [
    { id: 1, date: '2026-12-01', amount: 74.3, category: 'Food', note: 'Groceries' },
    { id: 2, date: '2026-12-02', amount: 126, category: 'Shopping', note: 'Running shoes' },
    { id: 'sub-exp-1', date: '2026-12-01', amount: 120, category: 'Subscriptions', subscription_id: 1 },
  ];
  const history = [
    ...Array.from({ length: 20 }, (_, i) => ({ id: 100 + i, date: `2026-11-${String(i + 1).padStart(2, '0')}`, amount: 31, category: 'Food' })),
    { id: 11, date: '2026-11-20', amount: 400, category: 'Shopping', note: 'Monitor' },
    ...Array.from({ length: 19 }, (_, i) => ({ id: 200 + i, date: `2026-10-${String(i + 1).padStart(2, '0')}`, amount: 31, category: 'Food' })),
  ];
  assert.equal(getOneOffThreshold(1800), 90, 'one-offs start at 5% of the budget');
  assert.equal(getOneOffThreshold(400), 50, 'with a floor of 50');
  assert.equal(getOneOffThreshold(0), null);

  const inputs = getForecastInputs({ monthExpenses: month, allExpenses: [...month, ...history], monthlyBudget: 1800, now });
  assert.equal(inputs.oneOffSpent, 126, 'the shoes are a one-off; subscriptions are not');
  assert.equal(inputs.historyMonths, 2);
  assert.equal(inputs.historicalDailyAvg, roundCurrency((620 + 589) / (30 + 31)), 'history skips one-offs');

  const naive = getMonthPace({ monthlyBudget: 1800, monthSpent: 200.3, now });
  const smart = getMonthPace({ monthlyBudget: 1800, monthSpent: 200.3, now, ...inputs });
  assert.ok(naive.projectedEndSpend > 3000, 'two days of spending times 31 looks alarming');
  assert.ok(smart.projectedEndSpend < 1800, `with the one-off held out and history blended in, the month looks fine (${smart.projectedEndSpend})`);
  assert.equal(smart.forecastConfidence, 'medium');
  assert.equal(getMonthPace({ monthlyBudget: 1800, monthSpent: 200.3, now }).forecastConfidence, 'low');
  assert.equal(getForecastConfidence(12, null), 'high');

  // Without forecast inputs the projection is unchanged from before.
  const mid = new Date(2026, 11, 15, 12);
  assert.equal(getMonthPace({ monthlyBudget: 1000, monthSpent: 300, now: mid }).projectedEndSpend, roundCurrency((300 / 15) * 31));
  console.log('✓ forecast counts one-offs once and leans on history early in the month');
}

{
  assert.equal(normalizeMerchant('POS 1234 COUNTDOWN PONSONBY NZ'), 'countdown ponsonby');
  assert.equal(normalizeMerchant('The Coffee Club'), 'coffee club');
  const memory = buildMerchantMemory([
    { id: 1, date: '2026-11-01', note: 'Countdown weekly shop', category: 'Groceries' },
    { id: 2, date: '2026-11-08', note: 'Countdown weekly shop', category: 'Groceries' },
    { id: 3, date: '2026-11-15', note: 'Countdown weekly shop', category: 'Food' },
    { id: 4, date: '2026-11-03', note: 'Uber', category: 'Transport' },
    { id: 5, date: '2026-11-04', note: 'Gift', category: 'Shopping' },
    { id: 6, date: '2026-11-05', note: 'Gift', category: 'Other' },
    { id: 'sub-exp-1', date: '2026-11-01', note: 'Netflix', category: 'Subscriptions', subscription_id: 1 },
  ]);
  assert.deepEqual(suggestCategory(memory, 'countdown weekly shop'), { category: 'Groceries', count: 3 });
  assert.deepEqual(suggestCategory(memory, 'Countdown Ponsonby'), { category: 'Groceries', count: 3 }, 'falls back to the first word');
  assert.equal(suggestCategory(memory, 'Gift'), null, 'split history suggests nothing');
  assert.equal(suggestCategory(memory, 'Netflix'), null, 'subscriptions are not remembered');
  assert.equal(suggestCategory(memory, ''), null);
  assert.deepEqual(getFrequentMerchants(memory).map((m) => m.label), ['Countdown weekly shop', 'Gift'], 'only repeated merchants without a query');
  assert.deepEqual(getFrequentMerchants(memory, 'ub').map((m) => m.label), ['Uber']);
  assert.deepEqual(getFrequentMerchants(memory, 'uber'), [], 'an exact match is not offered back');
  console.log('✓ merchant memory suggests categories and frequent descriptions');
}

{
  const now = new Date(2026, 11, 20, 12);
  const month = [
    { id: 1, date: '2026-12-02', amount: 300, category: 'Food', note: 'Groceries' },
    { id: 2, date: '2026-12-10', amount: 120, category: 'Transport', note: 'Fuel' },
    { id: 3, date: '2026-12-15', amount: 30, category: 'Food', note: 'Lunch' },
  ];
  const ids = (alerts) => alerts.map((a) => `${a.level}:${a.id}`);
  assert.deepEqual(
    ids(getBudgetAlerts({ monthExpenses: month, monthlyBudget: 400, categoryLimits: { food: 300, transport: 140 }, now })),
    ['over:budget-over', 'over:category-Food', 'warning:category-Transport'],
    'over-budget alerts come before warnings',
  );
  assert.deepEqual(ids(getBudgetAlerts({ monthExpenses: month, monthlyBudget: 500, now })), ['warning:budget-warning'], '90% used');
  const steady = Array.from({ length: 20 }, (_, i) => ({ id: 50 + i, date: `2026-12-${String(i + 1).padStart(2, '0')}`, amount: 25, category: 'Food' }));
  assert.deepEqual(ids(getBudgetAlerts({ monthExpenses: steady, monthlyBudget: 700, now })), ['warning:budget-pace'], '$25 a day heads past 700');
  assert.deepEqual(getBudgetAlerts({ monthExpenses: month, monthlyBudget: 2000, now }), [], 'comfortably under');
  assert.deepEqual(getBudgetAlerts({ monthExpenses: month, monthlyBudget: 0, now }), [], 'no budget, no budget alerts');
  const over = getBudgetAlerts({ monthExpenses: month, monthlyBudget: 400, currency: 'NZD', now })[0];
  assert.match(over.detail, /\$450\.00 of \$400\.00, \$50\.00 over/);
  console.log('✓ budget alerts flag spent budgets, category limits and an over-budget pace');
}

{
  const now = new Date(2026, 11, 10, 12);
  const bills = [
    { id: 1, name: 'Car rego', amount: 104.5, due_date: '2026-12-20' },
    { id: 2, name: 'Dentist', amount: 180, due_date: '2026-12-08' },
    { id: 3, name: 'Insurance', amount: 420, due_date: '2027-01-15' },
  ];
  assert.deepEqual(sortPlannedBills(bills, now).map((b) => [b.id, b.daysUntil]), [[2, -2], [1, 10], [3, 36]]);
  assert.deepEqual(getPlannedBillsDueThisMonth(bills, now), { count: 2, total: 284.5 }, 'overdue and later-this-month bills count; next month does not');
  assert.equal(describeDue(-2), '2 days overdue');
  assert.equal(describeDue(0), 'Due today');
  assert.equal(describeDue(10), 'Due in 10 days');
  console.log('✓ planned bills sort by due date and count toward this month');
}

{
  const now = new Date(2026, 11, 10, 12);
  const entries = [
    { id: 1, amount: 2100, received_on: '2026-11-14', source: 'Salary' },
    { id: 2, amount: 340.5, received_on: '2026-11-28', source: 'Tutoring' },
    { id: 3, amount: 2100, received_on: '2026-12-05', source: 'Salary' },
  ];
  assert.equal(getIncomeForMonth(entries, '2026-11'), 2440.5);
  const history = getIncomeHistory(entries, 2400, { months: 3, now });
  assert.deepEqual(history.map((m) => m.month), ['2026-10', '2026-11', '2026-12'], 'oldest first, ending this month');
  assert.deepEqual(history.map((m) => m.difference), [-2400, 40.5, -300]);
  assert.deepEqual(sortIncomeEntries(entries).map((e) => e.id), [3, 2, 1]);
  console.log('✓ income log compares received income with what the budget expects');
}

{
  const now = new Date(2026, 11, 10, 12);
  const snapshots = [
    { month: '2026-12', net_worth: '60500.00', liquid: '31000' },
    { month: '2026-10', net_worth: 55000, liquid: 28000 },
    { month: '2026-11', net_worth: 57200.4, liquid: 29500 },
  ];
  const series = getNetWorthSeries(snapshots);
  assert.deepEqual(series.map((p) => [p.month, p.netWorth]), [['2026-10', 55000], ['2026-11', 57200.4], ['2026-12', 60500]], 'oldest first, numbers parsed');
  assert.deepEqual(getNetWorthChange(series), { amount: 5500, percent: 10, since: '2026-10' });
  assert.equal(getNetWorthChange(series.slice(0, 1)), null);
  const base = { snapshots, liquid: 31000, assetCount: 4, missingConversionCount: 0, now };
  assert.equal(shouldRecordNetWorth({ ...base, netWorth: 60500 }), false, 'unchanged totals are not rewritten');
  assert.equal(shouldRecordNetWorth({ ...base, netWorth: 61000 }), true);
  assert.equal(shouldRecordNetWorth({ ...base, netWorth: 61000, missingConversionCount: 1 }), false, 'skips totals missing a rate');
  assert.equal(shouldRecordNetWorth({ ...base, snapshots: [], netWorth: 1000 }), true, 'first reading of the month');
  assert.equal(shouldRecordNetWorth({ ...base, assetCount: 0, netWorth: 0 }), false);
  console.log('✓ net worth history keeps one reading per month');
}

{
  const expenses = [
    { id: 1, date: '2026-10-04', amount: 80, category: 'Food', note: 'Groceries' },
    { id: 2, date: '2026-11-02', amount: 120, category: 'Food', note: 'Groceries' },
    { id: 3, date: '2026-11-09', amount: 260, category: 'Shopping', note: 'Jacket' },
    { id: 4, date: '2026-11-20', amount: 45, category: 'Transport', note: 'Fuel' },
    { id: 'sub-exp-1', date: '2026-11-05', amount: 400, category: 'Subscriptions', note: 'Gym', subscription_id: 1 },
  ];
  assert.deepEqual(getReportMonths(expenses, '2026-12'), ['2026-12', '2026-11', '2026-10']);
  const report = buildMonthReport({
    month: '2026-11',
    expenses,
    budget: 800,
    categoryLimits: { shopping: 200, Food: 300 },
    incomeEntries: [{ amount: 1000, received_on: '2026-11-15' }],
    expectedIncome: 1200,
    netWorthSnapshots: [{ month: '2026-10', net_worth: 50000 }, { month: '2026-11', net_worth: 51250 }],
  });
  assert.equal(report.spent, 825);
  assert.equal(report.remaining, -25);
  assert.equal(report.previousSpent, 80);
  assert.equal(report.recurringSpent, 400);
  assert.deepEqual(report.categories.map((c) => c.name), ['Subscriptions', 'Shopping', 'Food', 'Transport'], 'largest first');
  assert.deepEqual(report.overLimit.map((c) => c.name), ['Shopping'], 'limits match regardless of case');
  assert.equal(report.categories.find((c) => c.name === 'Food').change, 40);
  assert.deepEqual(report.biggest.map((e) => e.id), [3, 2, 4], 'subscriptions are left out of biggest purchases');
  assert.deepEqual(report.income, { received: 1000, expected: 1200, kept: 175 });
  assert.deepEqual(report.netWorth, { value: 51250, change: 1250 });
  const summary = formatMonthReportSummary(report, 'NZD');
  assert.match(summary, /^November 2026 report\nSpent \$825\.00 of \$800\.00, \$25\.00 over budget\./);
  assert.match(summary, /Over limit: Shopping \(\$260\.00 of \$200\.00\)/);
  console.log('✓ month report sums the month against its budget, limits, income and net worth');
}

{
  const expenses = [
    { id: 1, date: '2026-10-05', amount: 30, category: 'Food' },
    { id: 2, date: '2026-11-10', amount: 100, category: 'Food' },
    { id: 3, date: '2026-11-28', amount: 400, category: 'Food' },
    { id: 4, date: '2026-12-09', amount: 120, category: 'Food' },
  ];
  const partMonth = buildMonthReport({ month: '2026-12', expenses, budget: 500, asOf: '2026-12-10' });
  assert.equal(partMonth.previousSpent, 100, 'a month in progress is compared with the same days of the month before');
  assert.equal(partMonth.categories[0].change, 20);
  const finished = buildMonthReport({ month: '2026-11', expenses, budget: 500, asOf: '2026-12-10' });
  assert.equal(finished.previousSpent, 30, 'a finished month is compared with the whole month before');
  assert.equal(finished.spent, 500);

  const history = getMonthlyHistory({
    expenses, currentMonth: '2026-12', budget: 600, snapshots: [{ month: '2026-11', budget: 450 }],
  });
  assert.deepEqual(
    history.map((row) => [row.month, row.spent, row.budget]),
    [['2026-10', 30, 0], ['2026-11', 500, 450], ['2026-12', 120, 600]],
    'starts at the first month with spending and uses each month\'s own budget',
  );
  assert.equal(getMonthlyHistory({ expenses: [], currentMonth: '2026-12' }).length, 1, 'no spending still gives the current month');
  assert.equal(getMonthlyHistory({ expenses: [{ date: '2024-01-01', amount: 5 }, { date: '2026-12-01', amount: 5 }], currentMonth: '2026-12' }).length, 1);

  const running = getMonthRunningTotals({ expenses, month: '2026-12', asOf: '2026-12-10' });
  assert.equal(running.length, 31);
  assert.equal(running[9].actual, 120);
  assert.equal(running[10].actual, null, 'days to come are left blank');
  assert.equal(running[29].previous, 500);
  assert.equal(running[30].previous, null, 'November has no 31st');
  console.log('✓ months are compared like for like, and history uses each month\'s own budget');
}

{
  assert.deepEqual(planSplit({ total: 90, myShare: 30, paidBy: 'me' }), { myShare: 30, balance: 60 }, 'they owe the rest');
  assert.deepEqual(planSplit({ total: 90, myShare: 30, paidBy: 'them' }), { myShare: 30, balance: -30 }, 'I owe my share');
  assert.deepEqual(planSplit({ total: 50, myShare: 0, paidBy: 'me' }), { myShare: 0, balance: 50 }, 'covering someone fully');
  assert.ok(planSplit({ total: 50, myShare: 60 }).error, 'share above the total');
  assert.ok(planSplit({ total: 50, myShare: 50, paidBy: 'me' }).error, 'nothing owed');
  assert.ok(planSplit({ total: 0, myShare: 0 }).error);
  const splits = [
    { id: 1, person: 'Sam', amount: 60 },
    { id: 2, person: 'sam ', amount: -25 },
    { id: 3, person: 'Ana', amount: -40 },
    { id: 4, person: 'Sam', amount: 100, settled_at: '2026-11-30T00:00:00Z' },
    { id: 5, person: 'Lee', amount: 20 },
    { id: 6, person: 'Lee', amount: -20 },
  ];
  assert.deepEqual(getSplitBalances(splits), [
    { person: 'Ana', balance: -40, count: 1 },
    { person: 'Sam', balance: 35, count: 2 },
  ], 'names match loosely, settled rows and zero balances drop out');
  assert.deepEqual(getOpenSplitIds(splits, 'SAM'), [1, 2]);
  assert.deepEqual(getKnownPeople(splits), ['Sam', 'Ana', 'Lee']);
  console.log('✓ splits record your share and keep a balance per person');
}

{
  assert.deepEqual(parseCsv('\uFEFFDate,Payee\r\n01/11/2026,"Ima, ""Cuisine"""\n\n'), [['Date', 'Payee'], ['01/11/2026', 'Ima, "Cuisine"']], 'BOM, quotes, CRLF and blank lines');
  for (const [text, value] of [['$1,234.50', 1234.5], ['-12.00', -12], ['(12.00)', -12], ['12.00 DR', -12], ['5.00 CR', 5], ['', null], ['n/a', null]]) {
    assert.equal(parseAmount(text), value, text);
  }
  assert.equal(parseBankDate('2026-11-03'), '2026-11-03');
  assert.equal(parseBankDate('03/11/2026'), '2026-11-03', 'day first by default');
  assert.equal(parseBankDate('11/03/26', 'mdy'), '2026-11-03');
  assert.equal(parseBankDate('3 Nov 2026'), '2026-11-03');
  assert.equal(parseBankDate('31/02/2026'), null, 'not a real date');
  assert.equal(detectDateOrder(['11/03/2026', '11/25/2026']), 'mdy');
  assert.equal(detectDateOrder(['25/11/2026', '03/11/2026']), 'dmy');
  assert.equal(detectDateOrder(['03/11/2026']), 'dmy', 'ambiguous stays day first');

  // A statement with account details above the header and separate money out / money in columns.
  const statement = parseCsv([
    'Account,12-3456-7890123-00',
    'Date,Payee,Particulars,Withdrawal,Deposit,Balance',
    '01/11/2026,Countdown Ponsonby,Groceries,54.20,,900',
    '02/11/2026,Employer Ltd,Salary,,2500,3400',
    '03/11/2026,Z Energy,Fuel,80.00,,3320',
    '03/11/2026,Z Energy,Fuel,80.00,,3240',
    'pending,Mystery,,10.00,,',
  ].join('\n'));
  const detected = detectColumns(statement);
  assert.equal(detected.headerIndex, 1);
  assert.deepEqual(detected.columns, { date: 0, description: 1, amount: -1, debit: 3, credit: 4 });
  const memory = buildMerchantMemory([
    { note: 'Countdown Ponsonby', category: 'Food' },
    { note: 'Countdown Ponsonby', category: 'Food' },
  ]);
  const imported = buildImportCandidates(statement, { ...detected, dateOrder: 'dmy' }, {
    memory,
    existing: [{ date: '2026-11-03', amount: 80 }],
  });
  assert.equal(imported.skippedIncome, 1);
  assert.equal(imported.unreadable, 1);
  assert.deepEqual(
    imported.candidates.map(({ date, description, amount, category, duplicate, include }) => [date, description, amount, category, duplicate, include]),
    [
      ['2026-11-01', 'Countdown Ponsonby', 54.2, 'Food', false, true],
      ['2026-11-03', 'Z Energy', 80, 'Other', true, false],
      ['2026-11-03', 'Z Energy', 80, 'Other', false, true],
    ],
    'remembered category; only the first identical row matches the saved expense',
  );

  // One signed amount column: negatives are spending when the file has both signs.
  const signed = parseCsv('Transaction Date,Description,Amount\n2026-11-04,Cafe,-6.50\n2026-11-05,Refund,12.00\n');
  const signedCols = detectColumns(signed);
  assert.deepEqual(signedCols.columns, { date: 0, description: 1, amount: 2, debit: -1, credit: -1 });
  const signedResult = buildImportCandidates(signed, signedCols);
  assert.deepEqual(signedResult.candidates.map((c) => [c.description, c.amount]), [['Cafe', 6.5]]);
  assert.equal(signedResult.skippedIncome, 1);
  // A card export with only positive amounts is all spending.
  const card = parseCsv('Date,Details,Amount\n04/11/2026,Cafe,6.50\n05/11/2026,Books,20\n');
  assert.equal(buildImportCandidates(card, detectColumns(card)).candidates.length, 2);
  console.log('✓ bank CSV import reads statements, skips money in and flags duplicates');
}

console.log('All power feature tests passed!');
