import { ShieldCheck, AlertTriangle, TrendingUp, HelpCircle } from 'lucide-react';
import InsightCard from '../ui/InsightCard';
import { formatCurrency, getMonthPace, roundCurrency } from '../../utils/finance';

const TONE = {
  good: { icon: ShieldCheck, text: 'text-emerald-300', bar: 'bg-emerald-400' },
  careful: { icon: TrendingUp, text: 'text-amber-300', bar: 'bg-amber-400' },
  over: { icon: AlertTriangle, text: 'text-rose-300', bar: 'bg-rose-400' },
  neutral: { icon: HelpCircle, text: 'text-[var(--on-surface)]', bar: 'bg-slate-400' },
};

/** What the month's numbers mean and what to do about them. */
export default function VerdictBlock({
  totalSpent = 0,
  effectiveBudget = 0,
  burnRate = {},
  period = 'current-month',
  defaultCurrency = 'NZD',
  variant = 'compact',
  recurring = null,
}) {
  if (period !== 'current-month') {
    return null;
  }

  const money = (value) => formatCurrency(value, defaultCurrency);
  const recurringSpent = recurring?.recurringSpent || 0;
  const upcomingRecurring = recurring?.upcomingRecurring || 0;
  const hasRecurring = recurringSpent > 0 || upcomingRecurring > 0;

  const {
    daysInMonth,
    currentDay,
    daysRemaining,
    monthElapsedPercent,
    dailyAvg: rawDailyAvg,
    flexDailyAvg,
    projectedEndSpend: rawProjectedEnd,
    remaining: rawRemaining,
    safeDailyAllowance,
    forecastConfidence,
    oneOffSpent,
  } = getMonthPace({
    monthlyBudget: effectiveBudget,
    monthSpent: totalSpent,
    now: new Date(),
    recurringSpent,
    upcomingRecurring,
    oneOffSpent: recurring?.oneOffSpent,
    historicalDailyAvg: recurring?.historicalDailyAvg ?? null,
  });
  const historyMonths = recurring?.historyMonths || 0;
  const forecastNotes = [];
  if (effectiveBudget > 0 && forecastConfidence !== 'high') {
    forecastNotes.push(
      historyMonths > 0
        ? `Early estimate, blended with your last ${historyMonths} month${historyMonths === 1 ? '' : 's'}.`
        : `Early estimate from ${currentDay} day${currentDay === 1 ? '' : 's'} of spending.`,
    );
  }
  if (oneOffSpent > 0) {
    forecastNotes.push(`${money(oneOffSpent)} in one-off purchases is counted once, not projected forward.`);
  }

  const dailyAvg = roundCurrency(burnRate.dailyAvg ?? rawDailyAvg);
  const projectedEndMonthTotal = roundCurrency(rawProjectedEnd);
  const remainingBudget = roundCurrency(rawRemaining);
  const variance = roundCurrency(projectedEndMonthTotal - effectiveBudget);
  const hasBudget = effectiveBudget > 0;
  const days = daysRemaining === 1 ? 'on the last day' : `for the ${daysRemaining} days left`;
  // Keep actual percentage unclamped so over-budget states stay distinct even on day 30/31
  const budgetSpentPercent = hasBudget ? Math.round((totalSpent / effectiveBudget) * 100) : 0;

  let tone = 'good';
  let headline = `On track to finish ${money(Math.abs(variance))} under budget`;
  let advice = `You can spend up to ${money(safeDailyAllowance)} a day ${days}.`;

  if (!hasBudget) {
    tone = 'neutral';
    headline = `You are spending ${money(dailyAvg)} a day`;
    advice = 'Set a monthly budget in Budget settings to see how much is safe to spend each day.';
  } else if (remainingBudget <= 0) {
    tone = 'over';
    headline = remainingBudget === 0 ? 'This month’s budget is used up' : `You are ${money(Math.abs(remainingBudget))} over budget`;
    advice = 'Hold off on anything that can wait until next month.';
  } else if (variance > 0) {
    tone = 'careful';
    headline =
      forecastConfidence === 'low'
        ? `Early signs point to ${money(variance)} over budget`
        : `Heading for ${money(variance)} over budget`;
    advice = `Keep to ${money(safeDailyAllowance)} a day ${days} to finish on budget.`;
  }

  const { icon, text, bar } = TONE[tone];

  return (
    <InsightCard
      label="Spending verdict"
      icon={icon}
      tone={tone}
      headline={headline}
      advice={advice}
      note={forecastNotes.join(' ')}
      figures={[
        ...(hasBudget ? [{ label: 'Safe to spend', value: money(safeDailyAllowance), unit: 'a day', tone: text }] : []),
        { label: 'Average so far', value: money(dailyAvg), unit: 'a day' },
      ]}
    >
      {variant === 'detailed' && hasBudget && (
        <div className="mt-5 pt-5 border-t border-white/10 space-y-4">
          <div>
            <div className="relative h-2 rounded-full bg-white/10">
              <div className={`h-full rounded-full ${bar}`} style={{ width: `${Math.min(100, Math.max(0, budgetSpentPercent))}%` }} />
              <span
                aria-hidden="true"
                className="absolute -top-1 -bottom-1 w-0.5 rounded-full bg-[var(--on-surface)] ring-2 ring-[var(--surface-container)]"
                style={{ left: `calc(${monthElapsedPercent}% - 1px)` }}
              />
            </div>
            <div className="mt-2.5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-xs text-[var(--on-surface-variant)]">
              <span>
                <strong className="font-semibold text-[var(--on-surface)]">{money(totalSpent)}</strong> spent, {budgetSpentPercent}% of{' '}
                {money(effectiveBudget)}
              </span>
              <span>
                The marker is today, day {currentDay} of {daysInMonth}
              </span>
            </div>
          </div>

          <p className="text-sm text-[var(--on-surface-variant)] max-w-[90ch] text-pretty">
            {hasRecurring ? (
              <>
                Forecast: {money(recurringSpent + upcomingRecurring)} in bills this month, plus other spending that has averaged{' '}
                {money(flexDailyAvg)} a day,{' '}
              </>
            ) : (
              <>Forecast: at {money(dailyAvg)} a day, spending </>
            )}
            comes to <strong className="font-semibold text-[var(--on-surface)]">{money(projectedEndMonthTotal)}</strong> by month end.
          </p>
        </div>
      )}
    </InsightCard>
  );
}
