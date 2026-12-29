import { addDays, format } from 'date-fns';
import { getForecastInputs, getMonthPace, isRecurringExpense, roundCurrency } from './finance.js';
import { getPlannedBillsDueThisMonth } from './plannedBills.js';
import { getBillKey, getRepeatingBills } from './repeatingBills.js';
import { getMonthRecurringBreakdown, getUpcomingCharges } from './subscriptions.js';

/**
 * Everything the month-end forecast needs besides the budget and the amount spent, ready to spread
 * into getMonthPace, getMonthVerdict, getProjectedDailyTrend or classifyPace. One place, so the
 * dashboard, the breakdown, the alerts and a reviewer all see the same forecast.
 */
export function getMonthForecast({
  monthExpenses = [],
  allExpenses = [],
  subscriptions = [],
  plannedBills = [],
  monthlyBudget = 0,
  now = new Date(),
} = {}) {
  const today = format(now, 'yyyy-MM-dd');
  const tomorrow = format(addDays(now, 1), 'yyyy-MM-dd');
  const monthEnd = format(new Date(now.getFullYear(), now.getMonth() + 1, 0), 'yyyy-MM-dd');
  const sum = (items) => roundCurrency(items.reduce((total, item) => total + (Number(item?.amount) || 0), 0));
  const isLater = (expense) => String(expense?.date || '').slice(0, 10) > today;

  // Purchases already entered for a later day count once, on that day, and say nothing about the pace.
  const spentSoFar = (monthExpenses || []).filter((expense) => !isLater(expense));
  const later = (monthExpenses || []).filter(isLater);
  const { recurringSpent, upcomingRecurring } = getMonthRecurringBreakdown(spentSoFar, subscriptions, now);

  const renewals = getUpcomingCharges(subscriptions, [], { today: now, days: 31 }).filter(
    (charge) => charge.date > today && charge.date <= monthEnd,
  );
  // An unpaid bill that is already due still has to be paid, so it counts from tomorrow.
  const bills = (plannedBills || [])
    .map((bill) => ({ name: bill?.name, amount: Number(bill?.amount) || 0, date: String(bill?.due_date || '').slice(0, 10) }))
    .filter((bill) => bill.date && bill.date <= monthEnd)
    .map((bill) => (bill.date > today ? bill : { ...bill, date: tomorrow }));

  // Bills entered by hand each month are bills too: expected on their day, and kept out of the daily rate.
  const repeating = getRepeatingBills(allExpenses, { subscriptions, now });
  const billKeys = new Set(repeating.map((bill) => bill.key));
  const isBill = (expense) => !isRecurringExpense(expense) && billKeys.has(getBillKey(expense?.note));
  const alreadyPlanned = new Set(bills.map((bill) => getBillKey(bill.name)));
  const expected = repeating
    .filter((bill) => !bill.tracked && !alreadyPlanned.has(bill.key))
    .map((bill) => ({ name: bill.name, amount: bill.amount, date: bill.next > today ? bill.next : tomorrow }))
    .filter((bill) => bill.date <= monthEnd);

  return {
    recurringSpent: roundCurrency(recurringSpent + sum(spentSoFar.filter(isBill))),
    upcomingRecurring: roundCurrency(upcomingRecurring + getPlannedBillsDueThisMonth(plannedBills, now).total + sum(expected)),
    scheduledSpent: sum(later),
    upcomingBills: [
      ...renewals,
      ...bills,
      ...expected,
      ...later.map((expense) => ({ name: expense.note, amount: Number(expense.amount) || 0, date: String(expense.date).slice(0, 10), logged: true })),
    ],
    ...getForecastInputs({
      monthExpenses: spentSoFar.filter((expense) => !isBill(expense)),
      allExpenses: (allExpenses || []).filter((expense) => !isBill(expense) && !isLater(expense)),
      monthlyBudget,
      now,
    }),
  };
}

const CHECK_DAY = 15;

/**
 * How the forecast would have done halfway through each of the last `count` finished months, using only
 * what was known on that day, against what the month came to. Subscription charges later in the month
 * count as known, since they were scheduled. Oldest first; a month needs a finished one before it.
 */
export function getForecastRecord({ expenses = [], budgets = {}, now = new Date(), count = 6 } = {}) {
  const dayOf = (expense) => String(expense?.date || '').slice(0, 10);
  const first = (expenses || []).map(dayOf).filter(Boolean).sort()[0]?.slice(0, 7);
  if (!first) return null;
  const months = [];
  for (let back = 1; back <= count; back += 1) {
    const then = new Date(now.getFullYear(), now.getMonth() - back, CHECK_DAY);
    const month = format(then, 'yyyy-MM');
    if (month <= first) break;
    const cutoff = format(then, 'yyyy-MM-dd');
    const all = expenses.filter((expense) => dayOf(expense).startsWith(month));
    if (all.length === 0) continue;
    const seen = all.filter((expense) => dayOf(expense) <= cutoff);
    const total = (items) => roundCurrency(items.reduce((sum, expense) => sum + (Number(expense?.amount) || 0), 0));
    const monthlyBudget = budgets[month] || 0;
    const forecast = getMonthForecast({
      monthExpenses: seen,
      allExpenses: expenses.filter((expense) => dayOf(expense) <= cutoff),
      monthlyBudget,
      now: then,
    });
    const scheduled = total(all.filter((expense) => isRecurringExpense(expense) && dayOf(expense) > cutoff));
    const pace = getMonthPace({
      ...forecast,
      monthlyBudget,
      monthSpent: total(seen),
      now: then,
      upcomingRecurring: forecast.upcomingRecurring + scheduled,
    });
    const actual = total(all);
    months.unshift({
      month,
      forecast: pace.projectedEndSpend,
      range: pace.projectedRange,
      actual,
      miss: roundCurrency(actual - pace.projectedEndSpend),
      inRange: pace.projectedRange ? actual >= pace.projectedRange.low && actual <= pace.projectedRange.high : null,
    });
  }
  if (months.length === 0) return null;
  return {
    months,
    averageMiss: roundCurrency(months.reduce((sum, row) => sum + Math.abs(row.miss), 0) / months.length),
    over: months.filter((row) => row.miss > 0).length,
  };
}
