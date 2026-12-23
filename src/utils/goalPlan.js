import { addMonths, format, parseISO } from 'date-fns';
import { CATEGORY_COLOR_PALETTE, getCategoryColor, getGoalPace, roundCurrency } from './finance.js';
import { getIncomeForMonth } from './incomeLog.js';
import { previousMonthKey } from './monthReport.js';

const PLAN_MONTHS = 24;
const NAMED_GOALS = 4;
const OTHER = 'other';
// Blue, orange, green and purple from the category set, ordered so neighbours stay apart.
const GOAL_COLORS = [2, 4, 0, 3].map((index) => CATEGORY_COLOR_PALETTE[index]);

/**
 * What is left each month after spending, averaged over the last `count` finished months that have
 * income logged. Null when none do, because without income there is nothing to compare against.
 */
export function getAverageLeftover({ expenses = [], incomeEntries = [], currentMonth, count = 3 }) {
  const amounts = [];
  for (let i = 0, key = previousMonthKey(currentMonth); i < count; i += 1, key = previousMonthKey(key)) {
    const income = getIncomeForMonth(incomeEntries, key);
    if (income <= 0) continue;
    const month = key;
    const spent = (expenses || [])
      .filter((expense) => String(expense?.date || '').slice(0, 7) === month)
      .reduce((sum, expense) => sum + (Number(expense?.amount) || 0), 0);
    amounts.push(income - spent);
  }
  if (amounts.length === 0) return null;
  return { average: roundCurrency(amounts.reduce((sum, value) => sum + value, 0) / amounts.length), months: amounts.length };
}

/**
 * What the goals need month by month from now, in the budget currency, for up to two years. A goal
 * drops out once its deadline passes, so the total steps down as goals finish. The first four goals
 * get a series each and any others share one.
 */
export function getGoalPlan(goals = [], now = new Date()) {
  const open = (goals || [])
    .filter((goal) => !goal?.conversion_missing)
    .map((goal) => ({
      goal,
      pace: getGoalPace(
        {
          deadline_date: goal.deadline_date,
          target_amount: goal.base_target_amount ?? goal.target_amount,
          current_amount: goal.base_current_amount ?? goal.current_amount,
        },
        now,
      ),
    }))
    .filter(({ pace }) => pace?.monthlyNeeded > 0);
  if (open.length === 0) return { series: [], months: [] };

  const named = open.slice(0, NAMED_GOALS);
  const keyOf = (entry) => (named.includes(entry) ? `goal-${entry.goal.id}` : OTHER);
  const series = named.map((entry, index) => ({ key: keyOf(entry), label: entry.goal.name, color: GOAL_COLORS[index] }));
  if (open.length > named.length) series.push({ key: OTHER, label: 'Other goals', color: getCategoryColor('Other') });

  const length = Math.min(PLAN_MONTHS, Math.max(...open.map(({ pace }) => pace.monthsLeft)));
  const start = parseISO(`${format(now, 'yyyy-MM')}-01`);
  const months = Array.from({ length }, (_, index) => {
    const row = { month: format(addMonths(start, index), 'yyyy-MM'), total: 0 };
    for (const entry of open) {
      if (index >= entry.pace.monthsLeft) continue;
      row[keyOf(entry)] = roundCurrency((row[keyOf(entry)] || 0) + entry.pace.monthlyNeeded);
      row.total = roundCurrency(row.total + entry.pace.monthlyNeeded);
    }
    return row;
  });
  return { series, months };
}
