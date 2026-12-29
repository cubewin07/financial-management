import { formatCurrency, getMonthPace, roundCurrency } from './finance.js';

/**
 * What this month's numbers mean and what to do about them, in words. `tone` is 'good', 'careful',
 * 'over' or, without a budget, 'neutral'. The dashboard and the spending breakdown both show this.
 */
export function getMonthVerdict({
  totalSpent = 0,
  effectiveBudget = 0,
  burnRate = {},
  recurring = null,
  currency = 'NZD',
  now = new Date(),
}) {
  const money = (value) => formatCurrency(value, currency);
  const upcomingRecurring = recurring?.upcomingRecurring || 0;
  const pace = getMonthPace({
    monthlyBudget: effectiveBudget,
    monthSpent: totalSpent,
    now,
    ...recurring,
  });
  const { currentDay, daysRemaining, safeDailyAllowance, forecastConfidence, oneOffSpent } = pace;
  const historyMonths = recurring?.historyMonths || 0;
  const notes = [];
  if (effectiveBudget > 0 && forecastConfidence !== 'high') {
    notes.push(
      historyMonths > 0
        ? `Early estimate, blended with your last ${historyMonths} month${historyMonths === 1 ? '' : 's'}.`
        : `Early estimate from ${currentDay} day${currentDay === 1 ? '' : 's'} of spending.`,
    );
  }
  if (oneOffSpent > 0) {
    notes.push(`${money(oneOffSpent)} in one-off purchases is counted once, not as a daily habit.`);
  }

  const dailyAvg = roundCurrency(burnRate.dailyAvg ?? pace.dailyAvg);
  const projectedEnd = roundCurrency(pace.projectedEndSpend);
  const remaining = roundCurrency(pace.remaining);
  const variance = roundCurrency(projectedEnd - effectiveBudget);
  const hasBudget = effectiveBudget > 0;
  const days = daysRemaining === 1 ? 'on the last day' : `for the ${daysRemaining} days left`;

  let tone = 'good';
  let headline = `On track to finish ${money(Math.abs(variance))} under budget`;
  let advice = `You can spend up to ${money(safeDailyAllowance)} a day ${days}.`;

  if (!hasBudget) {
    tone = 'neutral';
    headline = `You are spending ${money(dailyAvg)} a day`;
    advice = 'Set a monthly budget in Budget settings to see how much is safe to spend each day.';
  } else if (remaining <= 0) {
    tone = 'over';
    headline = remaining === 0 ? 'This month’s budget is used up' : `You are ${money(Math.abs(remaining))} over budget`;
    advice = 'Hold off on anything that can wait until next month.';
  } else if (variance > 0) {
    tone = 'careful';
    headline =
      forecastConfidence === 'low'
        ? `Early signs point to ${money(variance)} over budget`
        : `Heading for ${money(variance)} over budget`;
    advice = `Keep to ${money(safeDailyAllowance)} a day ${days} to finish on budget.`;
  }

  return {
    tone,
    headline,
    advice,
    notes,
    hasBudget,
    dailyAvg,
    safeDailyAllowance,
    // Unclamped, so an over-budget month stays distinct even on its last day.
    budgetSpentPercent: hasBudget ? Math.round((totalSpent / effectiveBudget) * 100) : 0,
    projectedEnd,
    projectedRange: pace.projectedRange,
    variance,
    // The three parts the forecast adds up to: spent so far, bills still to come, and a daily amount until month end.
    billsAhead: roundCurrency(upcomingRecurring),
    daysAhead: pace.daysInMonth - currentDay,
    dailyAhead: pace.daysInMonth > currentDay ? roundCurrency(Math.max(0, projectedEnd - totalSpent - upcomingRecurring) / (pace.daysInMonth - currentDay)) : 0,
    pace,
  };
}
