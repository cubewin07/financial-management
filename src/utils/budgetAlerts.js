import { formatCurrency, getCategoryHealthAlerts, getMonthPace, roundCurrency } from './finance.js';
import { getMonthForecast } from './forecast.js';
import { getCategoryOutlook, isLikelyOver } from './insights.js';

/**
 * Budget warnings for the current month, most urgent first:
 * - the whole budget is spent, or 80% of it is,
 * - a category is over its limit, at 80% of it, or likely to pass it going by earlier months,
 * - the forecast says the month will finish over budget (only while it isn't over yet).
 * Each alert: { id, level: 'over' | 'warning', title, detail, to }.
 */
export function getBudgetAlerts({
  monthExpenses = [],
  allExpenses = [],
  monthlyBudget = 0,
  categoryLimits = null,
  subscriptions = [],
  plannedBills = [],
  currency = 'NZD',
  now = new Date(),
} = {}) {
  const alerts = [];
  const budget = roundCurrency(Number(monthlyBudget) || 0);
  const spent = roundCurrency(monthExpenses.reduce((sum, e) => sum + (Number(e?.amount) || 0), 0));
  const money = (value) => formatCurrency(value, currency);

  if (budget > 0) {
    const used = Math.round((spent / budget) * 100);
    if (spent > budget) {
      alerts.push({
        id: 'budget-over',
        level: 'over',
        title: 'Monthly budget is spent',
        detail: `${money(spent)} of ${money(budget)}, ${money(roundCurrency(spent - budget))} over`,
        to: '/breakdown',
      });
    } else if (used >= 80) {
      alerts.push({
        id: 'budget-warning',
        level: 'warning',
        title: `${used}% of this month's budget used`,
        detail: `${money(roundCurrency(budget - spent))} left of ${money(budget)}`,
        to: '/breakdown',
      });
    } else {
      const pace = getMonthPace({
        monthlyBudget: budget,
        monthSpent: spent,
        now,
        ...getMonthForecast({ monthExpenses, allExpenses, subscriptions, plannedBills, monthlyBudget: budget, now }),
      });
      if (pace.projectedEndSpend > budget && pace.forecastConfidence !== 'low') {
        alerts.push({
          id: 'budget-pace',
          level: 'warning',
          title: 'On pace to go over budget',
          detail: `Heading for ${money(pace.projectedEndSpend)} against ${money(budget)}`,
          to: '/',
        });
      }
    }
  }

  const { items = [] } = getCategoryHealthAlerts(monthExpenses, categoryLimits) || {};
  const outlook = getCategoryOutlook({ monthExpenses, allExpenses, monthlyBudget: budget, now });
  for (const item of items) {
    if (!item.isOverBudget && !item.isWarning) {
      const projected = outlook[item.name]?.projected || 0;
      if (!isLikelyOver(projected, item.limit)) continue;
      alerts.push({
        id: `category-${item.name}`,
        level: 'warning',
        title: `${item.name} is likely to pass its limit`,
        detail: `Heading for about ${money(projected)}, limit ${money(item.limit)}`,
        to: '/breakdown',
      });
      continue;
    }
    alerts.push({
      id: `category-${item.name}`,
      level: item.isOverBudget ? 'over' : 'warning',
      title: item.isOverBudget ? `${item.name} is over its limit` : `${item.name} is at ${Math.round(item.utilization)}% of its limit`,
      detail: `${money(item.value)} of ${money(item.limit)}`,
      to: '/breakdown',
    });
  }

  return alerts.sort((a, b) => (a.level === b.level ? 0 : a.level === 'over' ? -1 : 1));
}
