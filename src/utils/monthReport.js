import { format, parseISO, subMonths } from 'date-fns';
import { formatCurrency, formatMonthLabel, isRecurringExpense, roundCurrency } from './finance.js';
import { getIncomeForMonth } from './incomeLog.js';

const monthOf = (value) => String(value || '').slice(0, 7);
const sum = (list) => roundCurrency(list.reduce((total, item) => total + (Number(item?.amount) || 0), 0));

export const previousMonthKey = (monthKey) => format(subMonths(parseISO(`${monthKey}-01`), 1), 'yyyy-MM');

/** Months that have spending, newest first, always including `currentMonth`. */
export function getReportMonths(expenses = [], currentMonth) {
  const months = new Set((expenses || []).map((expense) => monthOf(expense?.date)).filter((key) => /^\d{4}-\d{2}$/.test(key)));
  if (currentMonth) months.add(currentMonth);
  return [...months].filter((key) => !currentMonth || key <= currentMonth).sort().reverse();
}

/**
 * Everything the month report shows for one month ('yyyy-MM'). Category limits are matched
 * case-insensitively; categories are listed by spend, largest first.
 */
export function buildMonthReport({
  month,
  expenses = [],
  budget = 0,
  categoryLimits = {},
  incomeEntries = [],
  expectedIncome = 0,
  netWorthSnapshots = [],
}) {
  const inMonth = (expenses || []).filter((expense) => monthOf(expense?.date) === month);
  const prevKey = previousMonthKey(month);
  const inPrevious = (expenses || []).filter((expense) => monthOf(expense?.date) === prevKey);
  const spent = sum(inMonth);
  const limits = Object.fromEntries(
    Object.entries(categoryLimits || {}).map(([name, value]) => [name.trim().toLowerCase(), Number(value) || 0]),
  );

  const byCategory = (list) =>
    list.reduce((acc, expense) => {
      const name = expense?.category || 'Other';
      acc[name] = roundCurrency((acc[name] || 0) + (Number(expense?.amount) || 0));
      return acc;
    }, {});
  const current = byCategory(inMonth);
  const previous = byCategory(inPrevious);

  const categories = Object.entries(current)
    .map(([name, amount]) => {
      const limit = limits[name.toLowerCase()] || null;
      const prior = previous[name] || 0;
      return {
        name,
        spent: amount,
        limit,
        overLimit: limit !== null && amount > limit,
        previous: prior,
        change: roundCurrency(amount - prior),
      };
    })
    .sort((a, b) => b.spent - a.spent);

  const biggest = [...inMonth]
    .filter((expense) => !isRecurringExpense(expense))
    .sort((a, b) => Number(b.amount) - Number(a.amount))
    .slice(0, 5);

  const received = getIncomeForMonth(incomeEntries, month);
  const snapshotFor = (key) => (netWorthSnapshots || []).find((snapshot) => snapshot.month === key);
  const endReading = snapshotFor(month);
  const priorReading = snapshotFor(prevKey);

  return {
    month,
    spent,
    budget: roundCurrency(budget),
    remaining: roundCurrency(budget - spent),
    usedPercent: budget > 0 ? Math.round((spent / budget) * 100) : null,
    previousSpent: sum(inPrevious),
    expenseCount: inMonth.length,
    recurringSpent: sum(inMonth.filter(isRecurringExpense)),
    categories,
    overLimit: categories.filter((category) => category.overLimit),
    biggest,
    income: received > 0 ? { received, expected: roundCurrency(expectedIncome), kept: roundCurrency(received - spent) } : null,
    netWorth: endReading
      ? {
          value: roundCurrency(Number(endReading.net_worth)),
          change: priorReading ? roundCurrency(Number(endReading.net_worth) - Number(priorReading.net_worth)) : null,
        }
      : null,
  };
}

/** Plain-text recap for sharing with reviewers. */
export function formatMonthReportSummary(report, currency = 'NZD') {
  const money = (value) => formatCurrency(value, currency);
  const lines = [`${formatMonthLabel(report.month)} report`];
  if (report.budget > 0) {
    lines.push(
      report.remaining >= 0
        ? `Spent ${money(report.spent)} of ${money(report.budget)}, ${money(report.remaining)} under budget.`
        : `Spent ${money(report.spent)} of ${money(report.budget)}, ${money(-report.remaining)} over budget.`,
    );
  } else {
    lines.push(`Spent ${money(report.spent)}.`);
  }
  if (report.overLimit.length > 0) {
    lines.push(`Over limit: ${report.overLimit.map((c) => `${c.name} (${money(c.spent)} of ${money(c.limit)})`).join(', ')}.`);
  }
  if (report.categories.length > 0) {
    lines.push(`Top categories: ${report.categories.slice(0, 3).map((c) => `${c.name} ${money(c.spent)}`).join(', ')}.`);
  }
  if (report.income) {
    lines.push(`Income received ${money(report.income.received)}; kept ${money(report.income.kept)} after spending.`);
  }
  return lines.join('\n');
}
