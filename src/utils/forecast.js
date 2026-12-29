import { addDays, format } from 'date-fns';
import { getForecastInputs, roundCurrency } from './finance.js';
import { getPlannedBillsDueThisMonth } from './plannedBills.js';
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
  const { recurringSpent, upcomingRecurring } = getMonthRecurringBreakdown(monthExpenses, subscriptions, now);
  const today = format(now, 'yyyy-MM-dd');
  const tomorrow = format(addDays(now, 1), 'yyyy-MM-dd');
  const monthEnd = format(new Date(now.getFullYear(), now.getMonth() + 1, 0), 'yyyy-MM-dd');

  const renewals = getUpcomingCharges(subscriptions, [], { today: now, days: 31 }).filter(
    (charge) => charge.date > today && charge.date <= monthEnd,
  );
  // An unpaid bill that is already due still has to be paid, so it counts from tomorrow.
  const bills = (plannedBills || [])
    .map((bill) => ({ name: bill?.name, amount: Number(bill?.amount) || 0, date: String(bill?.due_date || '').slice(0, 10) }))
    .filter((bill) => bill.date && bill.date <= monthEnd)
    .map((bill) => (bill.date > today ? bill : { ...bill, date: tomorrow }));

  return {
    recurringSpent,
    upcomingRecurring: roundCurrency(upcomingRecurring + getPlannedBillsDueThisMonth(plannedBills, now).total),
    upcomingBills: [...renewals, ...bills],
    ...getForecastInputs({ monthExpenses, allExpenses, monthlyBudget, now }),
  };
}
