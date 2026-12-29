import { ShieldCheck, AlertTriangle, TrendingUp, HelpCircle } from 'lucide-react';
import InsightCard from '../ui/InsightCard';
import { formatCurrency } from '../../utils/finance';
import { getMonthVerdict } from '../../utils/monthVerdict';
import { describeRange } from '../../utils/insights';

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
  const { tone, headline, advice, notes, hasBudget, dailyAvg, safeDailyAllowance, budgetSpentPercent, projectedEnd, projectedRange, billsTotal, pace } =
    getMonthVerdict({ totalSpent, effectiveBudget, burnRate, recurring, currency: defaultCurrency });
  const { currentDay, daysInMonth, monthElapsedPercent, flexDailyAvg } = pace;
  const { icon, text, bar } = TONE[tone];

  return (
    <InsightCard
      label="Spending verdict"
      icon={icon}
      tone={tone}
      headline={headline}
      advice={advice}
      note={notes.join(' ')}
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
            {billsTotal > 0 ? (
              <>
                Forecast: {money(billsTotal)} in bills this month, plus other spending that has averaged{' '}
                {money(flexDailyAvg)} a day,{' '}
              </>
            ) : (
              <>Forecast: at {money(dailyAvg)} a day, spending </>
            )}
            comes to <strong className="font-semibold text-[var(--on-surface)]">{money(projectedEnd)}</strong> by month end
            {projectedRange ? `, most likely between ${describeRange(projectedRange, defaultCurrency).replace(' to ', ' and ')}` : ''}.
          </p>
        </div>
      )}
    </InsightCard>
  );
}
