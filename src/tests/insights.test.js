// Forecast, outlook and insight maths behind the page metrics.
import assert from 'node:assert/strict';
import { addDays, format } from 'date-fns';
import { getForecastInputs, getMonthPace, getProjectedDailyTrend, getDailyTrend, getPurchaseSizes } from '../utils/finance.js';
import { getForecastRecord, getMonthForecast } from '../utils/forecast.js';
import { getExpectedBills, getRepeatingBills } from '../utils/repeatingBills.js';
import { getBudgetAlerts } from '../utils/budgetAlerts.js';
import { getGoalForecast } from '../utils/goalPlan.js';
import { getMonthVerdict } from '../utils/monthVerdict.js';
import { getUpcomingCharges } from '../utils/subscriptions.js';
import { getNetWorthPace, getNetWorthSeries } from '../utils/netWorth.js';
import { filterTransactions, getTransactionsPath } from '../utils/transactionSearch.js';
import {
  getAverageMonthlySpend,
  getCashFlow,
  getCategoryOutlook,
  getPriceChanges,
  getSavingsRate,
  getSpendingDays,
  getSplitSummary,
  getTopPlaces,
  getUsualSpendBy,
  getWeekSummary,
} from '../utils/insights.js';
import { renderPage } from './helpers/harness.js';

console.log('--- Running forecast and insight tests ---');

const daily = (from, days, amountFor) =>
  Array.from({ length: days }, (_, i) => addDays(from, i))
    .map((date) => ({ date: format(date, 'yyyy-MM-dd'), amount: amountFor(date), category: 'Food', note: 'Lunch' }))
    .filter((expense) => expense.amount > 0);

{
  // Saturdays cost $70, every other day $10, over the 13 weeks to 13 December 2026 (a Sunday).
  const now = new Date(2026, 11, 13);
  const expenses = daily(new Date(2026, 8, 1), 104, (date) => (date.getDay() === 6 ? 70 : 10));
  const month = expenses.filter((expense) => expense.date >= '2026-12-01');
  const inputs = getForecastInputs({ monthExpenses: month, allExpenses: expenses, now });
  assert.ok(inputs.dayWeights[6] > 2 && inputs.dayWeights[1] < 0.8, 'Saturdays weigh more than Mondays');
  assert.ok(Math.abs(inputs.dayWeights.reduce((sum, weight) => sum + weight, 0) - 7) < 1e-9, 'an average day weighs 1');

  const spent = month.reduce((sum, expense) => sum + expense.amount, 0);
  const actual = spent + 18 * 10 + 2 * 60; // 18 days left, two of them Saturdays
  const flat = getMonthPace({ monthlyBudget: 1000, monthSpent: spent, now, historicalDailyAvg: inputs.historicalDailyAvg });
  const smart = getMonthPace({ monthlyBudget: 1000, monthSpent: spent, now, ...inputs });
  assert.ok(Math.abs(smart.projectedEndSpend - actual) < Math.abs(flat.projectedEndSpend - actual), 'knowing the weekdays ahead gets closer');
  assert.ok(smart.projectedRange.low < smart.projectedEndSpend && smart.projectedRange.high > smart.projectedEndSpend);
  assert.ok(smart.projectedRange.low >= spent, 'money already spent cannot come back');
  assert.equal(flat.projectedRange, null, 'no range without knowing how much days vary');

  const { actualTrend } = getDailyTrend(month, 'current-month', {}, expenses, now);
  const trend = getProjectedDailyTrend(actualTrend, { recurringSpent: 0, upcomingRecurring: 0, ...inputs }, now);
  assert.ok(Math.abs(trend.at(-1).total - smart.projectedEndSpend) < 0.05, 'the chart ends on the forecast figure');
  assert.ok(Math.abs(trend.at(-1).band[1] - smart.projectedRange.high) < 0.05, 'and on the same range');
  assert.ok(trend[6].total - trend[5].total > trend[5].total - trend[4].total, 'Saturday 19th climbs faster than the Friday before');
  console.log('✓ the forecast follows weekday habits and carries a likely range');
}

{
  const short = daily(new Date(2026, 11, 1), 10, () => 10);
  const inputs = getForecastInputs({ monthExpenses: short, allExpenses: short, now: new Date(2026, 11, 10) });
  assert.equal(inputs.dayWeights, null, 'ten days say nothing about weekdays');
  assert.equal(inputs.dailyDeviation, null);

  // Tracking began on 21 November: ten days at $10 are $10 a day, not $100 over the whole month.
  const started = daily(new Date(2026, 10, 21), 10, () => 10);
  assert.equal(getForecastInputs({ allExpenses: started, now: new Date(2026, 11, 3) }).historicalDailyAvg, 10);
  console.log('✓ short histories are not over-read');
}

{
  const now = new Date(2026, 11, 13);
  const forecast = getMonthForecast({
    subscriptions: [{ id: 1, label: 'Broadband', active: true, frequency: 'monthly', start_date: '2026-10-24', amount: 79 }],
    plannedBills: [
      { name: 'Rego', amount: 118, due_date: '2026-12-22' },
      { name: 'Dentist', amount: 160, due_date: '2026-12-02' },
      { name: 'Insurance', amount: 240, due_date: '2027-01-09' },
    ],
    now,
  });
  assert.equal(forecast.upcomingRecurring, 79 + 118 + 160, 'renewals, bills and overdue bills this month');
  assert.deepEqual(
    forecast.upcomingBills.map((bill) => [bill.name, bill.date]).sort(),
    [['Broadband', '2026-12-24'], ['Dentist', '2026-12-14'], ['Rego', '2026-12-22']],
    'an overdue bill counts from tomorrow',
  );
  const { actualTrend } = getDailyTrend([{ date: '2026-12-01', amount: 0 }], 'current-month', {}, [], now);
  const trend = getProjectedDailyTrend(actualTrend, forecast, now);
  const on = (date) => trend.find((row) => row.isoDate === date).total;
  assert.equal(on('2026-12-21'), 160);
  assert.equal(on('2026-12-22'), 278, 'the line steps up on the day a bill is due');
  assert.equal(on('2026-12-31'), 357);
  console.log('✓ bills land on their due dates');
}

{
  const charge = (note, date, amount, extra = {}) => ({ note, date, amount, category: 'Bills', ...extra });
  const rent = ['2026-09-24', '2026-10-24', '2026-11-24'].map((date) => charge('Rent', date, 620));
  const power = [['2026-09-03', 110], ['2026-10-05', 150], ['2026-11-03', 130]].map(([date, amount]) => charge('Power bill', date, amount));
  const now = new Date(2026, 11, 13);
  const bills = getRepeatingBills([...rent, ...power, charge('Power bill', '2026-12-03', 140)], { now });
  assert.deepEqual(
    bills.map(({ name, amount, next, steady }) => [name, amount, next, steady]),
    [['Rent', 620, '2026-12-24', true], ['Power bill', 140, '2027-01-03', false]],
  );
  assert.equal(getRepeatingBills(rent.slice(1), { now }).length, 0, 'twice is not a habit');
  assert.equal(getRepeatingBills(rent, { now: new Date(2027, 0, 10) })[0].status, 'ended', 'a bill that stopped coming');
  assert.equal(getExpectedBills(rent, { now: new Date(2027, 0, 10) }).length, 0);
  assert.equal(getRepeatingBills(daily(new Date(2026, 8, 1), 90, () => 12), { now }).length, 0, 'a daily lunch is not a bill');
  assert.equal(getRepeatingBills(rent, { now, subscriptions: [{ label: 'Rent', active: true }] })[0].status, 'tracked');
  assert.equal(getExpectedBills(rent, { now, plannedBills: [{ name: 'rent', due_date: '2026-12-26' }] }).length, 0, 'planned for about the same day');
  assert.equal(getExpectedBills(rent, { now, plannedBills: [{ name: 'Rent', due_date: '2027-01-24' }] }).length, 1, 'next month’s plan does not cover this one');
  assert.equal(getUpcomingCharges([], [{ name: 'Dentist', amount: 160, due_date: '2026-12-02' }], { today: now })[0].date, '2026-12-13', 'overdue counts as due today');
  assert.equal(getUpcomingCharges([], [], { today: now, days: 30, expectedBills: getExpectedBills(rent, { now }) })[0].date, '2026-12-24');

  const lunches = daily(new Date(2026, 8, 1), 104, () => 10);
  const allExpenses = [...lunches, ...rent];
  const monthExpenses = lunches.filter((expense) => expense.date >= '2026-12-01');
  const project = (extra = {}) => {
    const input = { monthExpenses, allExpenses, monthlyBudget: 2000, now, ...extra };
    const forecast = getMonthForecast(input);
    const monthSpent = input.monthExpenses.reduce((sum, expense) => sum + expense.amount, 0);
    return { forecast, monthSpent, pace: getMonthPace({ monthlyBudget: 2000, monthSpent, now, ...forecast }) };
  };
  assert.ok(Math.abs(project().pace.projectedEndSpend - (310 + 620)) < 0.5, 'rent is expected on top of ten dollars a day');
  assert.equal(project({ plannedBills: [{ name: 'Rent', amount: 640, due_date: '2026-12-24' }] }).forecast.upcomingRecurring, 640, 'a planned bill replaces the guess');
  assert.equal(
    project({ subscriptions: [{ id: 1, label: 'Rent', active: true, frequency: 'monthly', start_date: '2026-12-24', amount: 620 }] }).forecast.upcomingRecurring,
    620,
    'and so does a subscription',
  );
  const gym = ['2026-08-05', '2026-09-05', '2026-10-05'].map((date) => charge('Gym', date, 40));
  assert.ok(
    Math.abs(project({ allExpenses: [...allExpenses, ...gym] }).pace.projectedEndSpend - (310 + 620)) < 0.5,
    'a bill that ended is not read as daily spending',
  );
  const verdict = getMonthVerdict({ totalSpent: project().monthSpent, effectiveBudget: 2000, recurring: project().forecast, now });
  assert.ok(
    Math.abs(project().monthSpent + verdict.billsAhead + verdict.dailyAhead * verdict.daysAhead - verdict.projectedEnd) < 0.2,
    'the explanation adds up to the forecast',
  );
  console.log('✓ bills entered by hand each month are expected again');

  const later = charge('Flights', '2026-12-28', 400);
  const withLater = project({ monthExpenses: [...monthExpenses, later], allExpenses: [...allExpenses, later] });
  assert.ok(Math.abs(withLater.pace.projectedEndSpend - (310 + 620 + 400)) < 0.5, 'an expense dated later counts once');
  const { actualTrend } = getDailyTrend([...monthExpenses, later], 'current-month', {}, allExpenses, now);
  const trend = getProjectedDailyTrend(actualTrend, withLater.forecast, now);
  assert.ok(Math.abs(trend.at(-1).total - withLater.pace.projectedEndSpend) < 0.5, 'and the chart agrees');
  console.log('✓ expenses dated later this month are not read as a faster pace');

  // $150 and $210 once each over three months of $10 days: another large purchase may well come.
  const surprises = [charge('Shoes', '2026-10-14', 150), charge('Vet', '2026-11-11', 210)];
  const allowing = project({ allExpenses: [...allExpenses, ...surprises] });
  const extra = allowing.pace.projectedEndSpend - project().pace.projectedEndSpend;
  assert.ok(extra > 60 && extra < 80, `eighteen days of about four dollars, got ${extra}`);
  const car = project({ allExpenses: [...allExpenses, charge('Car', '2026-11-11', 9000)] });
  assert.ok(car.pace.projectedEndSpend - project().pace.projectedEndSpend < 70, 'one huge purchase does not take over');
  console.log('✓ the forecast allows for the large purchases that usually come along');

  const record = getForecastRecord({ expenses: [...allExpenses, charge('Laptop', '2026-11-20', 900)], budgets: { '2026-11': 2000 }, now });
  assert.deepEqual(record.months.map((row) => row.month), ['2026-10', '2026-11'], 'the first month has nothing to learn from');
  const november = record.months[1];
  assert.equal(november.actual, 300 + 620 + 900);
  assert.ok(november.miss > 800, 'a purchase after the check day is not known in advance');
  assert.equal(getForecastRecord({ expenses: monthExpenses, now }), null);
  console.log('✓ past forecasts use only what was known at the time');
}

{
  const now = new Date(2026, 11, 10);
  const months = ['2026-09', '2026-10', '2026-11'].flatMap((month) => [
    { date: `${month}-05`, amount: 100, category: 'Groceries' },
    { date: `${month}-20`, amount: 200, category: 'Groceries' },
  ]);
  const monthExpenses = [{ date: '2026-12-04', amount: 150, category: 'Groceries' }];
  const outlook = getCategoryOutlook({ monthExpenses, allExpenses: [...months, ...monthExpenses], now });
  assert.deepEqual(outlook.Groceries, { spent: 150, usualByNow: 100, usual: 300, projected: 350 });
  assert.deepEqual(getCategoryOutlook({ monthExpenses, allExpenses: monthExpenses, now }), {}, 'no finished month, no guess');

  const alerts = getBudgetAlerts({ monthExpenses, allExpenses: [...months, ...monthExpenses], categoryLimits: { Groceries: 300 }, now });
  assert.match(alerts.find((alert) => alert.id === 'category-Groceries').title, /likely to pass its limit/);
  assert.equal(getBudgetAlerts({ monthExpenses, allExpenses: [...months, ...monthExpenses], categoryLimits: { Groceries: 330 }, now }).length, 0, 'a near miss is not worth a warning');
  const laptop = { date: '2026-11-25', amount: 900, category: 'Groceries', note: 'Laptop' };
  assert.equal(
    getCategoryOutlook({ monthExpenses, allExpenses: [...months, laptop, ...monthExpenses], monthlyBudget: 5000, now }).Groceries.projected,
    350,
    'last month’s one-off is not expected again',
  );
  console.log('✓ category outlook adds what usually follows and warns before a limit is passed');
}

{
  const places = getTopPlaces([
    { note: 'COUNTDOWN 1234 Ponsonby', amount: 40, category: 'Groceries', date: '2026-12-01' },
    { note: 'Countdown Ponsonby', amount: 60, category: 'Groceries', date: '2026-12-05' },
    { note: '星巴克', amount: 9, category: 'Food', date: '2026-12-02' },
    { note: '', amount: 500, category: 'Bills', date: '2026-12-02' },
    { note: 'Netflix', amount: 20, category: 'Entertainment', date: '2026-12-02', subscription_id: 4 },
  ]);
  assert.deepEqual(places.map(({ label, total, count, average }) => [label, total, count, average]), [
    ['Countdown Ponsonby', 100, 2, 50],
    ['星巴克', 9, 1, 9],
  ]);
  const found = filterTransactions([{ note: 'COUNTDOWN 1234 Ponsonby' }, { note: 'Countdown' }], { query: 'Countdown Ponsonby' });
  assert.equal(found.length, 1, 'searching for a place finds its other spellings');
  assert.equal(getTransactionsPath({ query: 'Flat white', from: '2026-12-01', to: '2026-12-16' }), '/transactions?q=Flat+white&from=2026-12-01&to=2026-12-16');
  console.log('✓ purchases group by place');
}

{
  const flow = getCashFlow({
    expenses: [{ date: '2026-10-03', amount: 800 }, { date: '2026-11-03', amount: 1100 }, { date: '2026-12-03', amount: 300 }],
    incomeEntries: [{ received_on: '2026-10-15', amount: 1000 }, { received_on: '2026-11-15', amount: 1000 }],
    currentMonth: '2026-12',
  });
  assert.deepEqual(flow.map((month) => [month.month, month.kept, month.rate]), [['2026-10', 200, 20], ['2026-11', -100, -10], ['2026-12', -300, null]]);
  assert.deepEqual(getSavingsRate(flow), { rate: 5, months: 2, average: 50 });
  assert.equal(getSavingsRate([]), null);
  assert.deepEqual(getSpendingDays([{ date: '2026-12-01', amount: 5 }, { date: '2026-12-01', amount: 5 }, { date: '2026-12-09', amount: 5 }], 10), { spending: 2, free: 8 });
  assert.deepEqual(getAverageMonthlySpend({ expenses: [{ date: '2026-10-03', amount: 800 }, { date: '2026-11-03', amount: 1100 }], currentMonth: '2026-12' }), { average: 950, months: 2 });
  assert.equal(getAverageMonthlySpend({ expenses: [{ date: '2026-12-03', amount: 1 }], currentMonth: '2026-12' }), null);
  console.log('✓ cash flow, savings rate and averages use finished months');
}

{
  const now = new Date(2026, 11, 16);
  const week = getWeekSummary({ expenses: daily(new Date(2026, 9, 1), 77, () => 10), now });
  assert.equal(week.days.length, 7);
  assert.equal(week.days[6].isToday, true);
  assert.deepEqual([week.total, week.usualTotal, week.change], [70, 70, 0]);
  assert.equal(getWeekSummary({ expenses: daily(new Date(2026, 11, 8), 9, () => 10), now }).change, null, 'needs two earlier weeks');
  console.log('✓ the last seven days are set against usual weekdays');
}

{
  const sub = (id, amount, history, extra = {}) => ({ id, label: `S${id}`, amount, currency: 'NZD', frequency: 'monthly', price_history: history, ...extra });
  const changes = getPriceChanges([
    sub(1, 18, [{ amount: 15, currency: 'NZD', until: '2026-08-20' }, { amount: 10, currency: 'NZD', until: '2025-08-20' }]),
    sub(2, 9, [{ amount: 9.5, currency: 'USD', until: '2026-08-20' }]),
    sub(3, 20, [{ amount: 10, currency: 'NZD', until: '2026-08-20' }], { active: false }),
    sub(4, 11, [{ amount: 10, currency: 'NZD', until: '2026-08-20' }], { frequency: 'weekly' }),
  ]);
  assert.deepEqual(changes.map(({ id, percent, perYear }) => [id, percent, perYear]), [[4, 10, 52], [1, 20, 36]], 'newest price only, paused and re-currencied ones left out');
  console.log('✓ price changes report their yearly effect');
}

{
  const summary = getSplitSummary(
    [
      { person: 'Alex', amount: 210, date: '2026-10-25' },
      { person: 'alex', amount: -42, date: '2026-12-07' },
      { person: 'Mia', amount: -90, date: '2026-11-26' },
      { person: 'Sam', amount: 19, date: '2026-01-01', settled_at: '2026-02-01' },
    ],
    new Date(2026, 11, 16),
  );
  assert.deepEqual([summary.owedToYou, summary.youOwe, summary.net, summary.longestWait], [168, 90, 78, 52]);
  assert.deepEqual(summary.waited, { alex: 52, mia: 20 });
  console.log('✓ split balances add up and show how long they have waited');
}

{
  const now = new Date(2026, 11, 1);
  const goal = (id, left, deadline_date, priority = 'medium') => ({ id, target_amount: left, current_amount: 0, deadline_date, priority });
  const forecast = getGoalForecast([goal(1, 600, '2027-05-20'), goal(2, 1000, null, 'high'), goal(3, 0, null)], 200, now);
  assert.deepEqual(forecast[1], { month: '2027-05', monthsAway: 5, onTime: true }, 'a deadline gets just what it needs');
  assert.deepEqual(forecast[2], { month: '2027-07', monthsAway: 7, onTime: null }, 'and the rest goes by priority');
  assert.equal(forecast[3], undefined, 'reached goals need no forecast');
  assert.equal(getGoalForecast([goal(1, 600, '2027-01-20')], 200, now)[1].onTime, false);
  assert.equal(getGoalForecast([goal(1, 1e9, null)], 200, now)[1].month, null, 'too far off to name a month');
  assert.deepEqual(getGoalForecast([goal(1, 600, null)], 0, now), {});
  console.log('✓ goals get a finish month from what is usually left over');
}

{
  const series = getNetWorthSeries([
    { month: '2025-01', net_worth: 100 },
    { month: '2025-12', net_worth: 1000 },
    { month: '2026-10', net_worth: 2000 },
    { month: '2026-12', net_worth: 2200 },
  ]);
  assert.deepEqual(getNetWorthPace(series), { latest: { amount: 200, since: '2026-10' }, average: 100, months: 12 });
  assert.equal(getNetWorthPace(series.slice(0, 1)), null);
  console.log('✓ net worth pace averages over calendar months, gaps included');
}

{
  assert.deepEqual(getPurchaseSizes([], 'NZD').map((band) => band.label), ['Under $20', '$20 to $50', '$50 to $100', '$100 to $250', '$250 and up']);
  assert.match(getPurchaseSizes([{ amount: 55000 }], 'VND')[0].label, /200K/i, 'đồng bands are in the hundreds of thousands');
  assert.equal(getPurchaseSizes([{ amount: 55000 }], 'VND')[0].count, 1);
  console.log('✓ purchase sizes suit the currency');
}

{
  const today = format(new Date(), 'yyyy-MM-dd');
  const html = await renderPage('components/dashboard/SubscriptionWidget.jsx', {
    subscriptions: [],
    plannedBills: [{ id: 1, name: 'Dentist', amount: 160, due_date: format(addDays(new Date(), -4), 'yyyy-MM-dd') }],
  });
  assert.match(html, /Dentist[\s\S]*4 days overdue/, 'one-off bills appear among the next bills');
  assert.match(html, /\$160\.00 due in the next 30 days/, 'and an overdue one still counts as due');
  const week = await renderPage('components/dashboard/WeekCard.jsx', { expenses: [{ date: today, amount: 12, note: 'Lunch' }] });
  assert.match(week, /\$12\.00/);
  assert.match(week, /1 purchase, bills left out/);
  console.log('✓ dashboard shows one-off bills and the last seven days');
}

{
  const now = new Date(2026, 11, 16);
  const shop = (date, amount, note) => ({ date, amount, note, category: 'Groceries' });
  const weekly = Array.from({ length: 12 }, (_, i) => shop(format(addDays(now, -7 * i), 'yyyy-MM-dd'), 180, 'Countdown Newmarket'));
  const rent = ['2026-10-03', '2026-11-03', '2026-12-03'].map((date) => shop(date, 600, 'Landlord'));
  const allExpenses = [...weekly, ...rent, shop('2026-12-06', 389, 'Headphones')];
  const monthExpenses = allExpenses.filter((expense) => expense.date >= '2026-12-01');
  const inputs = getForecastInputs({ monthExpenses, allExpenses, monthlyBudget: 2000, now });
  assert.equal(inputs.oneOffSpent, 989, 'rent and headphones count once, the weekly shop is routine');
  assert.ok(inputs.historicalDailyAvg > 20, 'and the weekly shop shapes the usual day');
  console.log('✓ a large weekly shop is projected, a monthly payment or a single purchase is not');
}

{
  const expenses = [
    { date: '2026-10-05', amount: 100 }, { date: '2026-10-25', amount: 300 },
    { date: '2026-11-05', amount: 200 }, { date: '2026-12-01', amount: 999 },
  ];
  assert.equal(getUsualSpendBy({ expenses, month: '2026-12', throughDay: 10 }), 150, 'only what was spent by the same day');
  assert.equal(getUsualSpendBy({ expenses, month: '2026-12' }), 300);
  assert.equal(getUsualSpendBy({ expenses, month: '2026-10' }), null, 'nothing earlier to compare with');
  console.log('✓ a month is compared with what is usually spent by the same day');
}

{
  const due = (days) => format(addDays(new Date(), days), 'yyyy-MM-dd');
  const plannedBills = [
    { id: 1, name: 'Dentist', amount: 160, due_date: due(-4) },
    { id: 2, name: 'Rego', amount: 118, due_date: due(6) },
    { id: 3, name: 'Insurance', amount: 400, due_date: due(20) },
  ];
  const page = await renderPage('pages/NotificationsPage.jsx', { plannedBills });
  assert.match(page, /Overdue[\s\S]*Dentist[\s\S]*This week[\s\S]*Rego/, 'bills are grouped by when they are due');
  assert.match(page, /\$278\.00 due soon/);
  assert.equal(page.includes('Insurance'), false, 'a bill weeks away is not a reminder yet');
  const bell = await renderPage('components/shell/Topbar.jsx', { subscriptions: [], plannedBills });
  assert.match(bell, />2<\/span>/, 'the bell counts the same bills the page shows');
  console.log('✓ unpaid bills show up as reminders');
}

{
  const forecast = { a: { month: '2027-07', monthsAway: 7, onTime: false } };
  const html = await renderPage('components/savings/GoalTimeline.jsx', {
    goals: [{ id: 'a', name: 'Japan', deadline_date: '2027-06-16' }, { id: 'b', name: 'Reached already' }],
    forecast,
    monthly: 400,
  });
  assert.match(html, /Japan[\s\S]*July 2027[\s\S]*1 month late/);
  assert.equal(html.includes('Reached already'), false);
  const dong = await renderPage('pages/SavingsGoalsPage.jsx', {
    goals: [{ id: 'a', name: 'Xe', target_amount: 50000000, current_amount: 0, currency: 'VND' }],
    defaultCurrency: 'VND',
  });
  assert.match(dong, /500,000/, 'quick deposits suit the currency');
  console.log('✓ goals show when they are reached, with deposits scaled to the currency');
}

{
  const html = await renderPage('pages/SplitsPage.jsx', {
    splits: [{ id: 1, person: 'Alex', amount: 100, total: 200, date: format(addDays(new Date(), -40), 'yyyy-MM-dd'), description: 'Airbnb' }],
  });
  assert.match(html, /Owed to you overall[\s\S]*\$100\.00/);
  assert.match(html, /open for 40 days/);
  const empty = await renderPage('pages/SplitsPage.jsx', { splits: [] });
  assert.match(empty, /Add a shared expense/);
  assert.equal(empty.includes('Owed to you'), false);
  console.log('✓ splits lead with the balance and how long it has been open');
}
