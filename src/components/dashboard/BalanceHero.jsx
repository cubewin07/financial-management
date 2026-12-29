import { AlertTriangle, ArrowRight, ShieldCheck, TrendingUp } from 'lucide-react';
import CumulativeChart from '../charts/CumulativeChart';
import { CHART } from '../charts/chartTheme';
import { SeriesKey } from '../charts/ChartTooltip';
import { formatCurrency } from '../../utils/finance';
import { describeRange } from '../../utils/insights';
import FitAmount from '../ui/FitAmount';

const VERDICT_TONE = {
  good: { icon: ShieldCheck, text: 'text-emerald-300' },
  careful: { icon: TrendingUp, text: 'text-amber-300' },
  over: { icon: AlertTriangle, text: 'text-rose-300' },
};

function Figure({ label, value, note, tone = 'text-[var(--on-surface)]' }) {
  return (
    <div className="min-w-0 py-3 sm:py-4 sm:px-4 xl:px-6 sm:first:pl-0 sm:last:pr-0 flex sm:block items-baseline justify-between flex-wrap gap-x-3">
      <p className="stat-label">{label}</p>
      <p className={`whitespace-nowrap text-base md:text-lg xl:text-xl font-bold tabular-nums sm:mt-0.5 ${tone}`}>{value}</p>
      {note ? <p className="w-full sm:w-auto text-xs text-[var(--outline)] sm:mt-0.5">{note}</p> : null}
    </div>
  );
}

/** The month in one card: what is left, how the running total is tracking, and where it is heading. */
export default function BalanceHero({
  remaining = 0,
  effectiveBudget = 0,
  spent = 0,
  carryOverAmount = 0,
  budgetTopUp = 0,
  onClick,
  defaultCurrency,
  trend = [],
  verdict = null,
  monthName = 'this month',
}) {
  const currency = defaultCurrency || 'NZD';
  const money = (value) => formatCurrency(value, currency);
  const hasBudget = effectiveBudget > 0;
  const isOverBudget = hasBudget && remaining < 0;
  const spentPercent = hasBudget ? Math.max(0, Math.round((spent / effectiveBudget) * 100)) : 0;
  const pace = verdict?.pace ?? null;
  const elapsedPercent = pace?.monthElapsedPercent ?? null;
  // Effective budget = base budget + allocated top-up (unallocated reserve stays outside effective budget).
  const baseBudget = Math.max(0, Math.round((effectiveBudget - (Number(budgetTopUp) || 0)) * 100) / 100);
  const hasTopUp = budgetTopUp > 0;
  const signed = (value) => `${value > 0 ? '+' : ''}${money(value)}`;

  const projectedEnd = verdict?.projectedEnd;
  const projectedGap = verdict && hasBudget ? verdict.variance : null;
  const { icon: VerdictIcon, text: verdictText } = VERDICT_TONE[verdict?.tone] || {};

  return (
    <section className="glass-card h-full p-4 sm:p-7 sm:pb-3 pb-1 flex flex-col" aria-label="Budget this month">
      <div className="grid grid-cols-1 gap-5 lg:gap-8 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)]">
        <div className="min-w-0 flex flex-col">
          <h2 className="stat-label">
            {!hasBudget ? `Spent in ${monthName}` : isOverBudget ? `Over budget in ${monthName}` : `Left to spend in ${monthName}`}
          </h2>
          <p
            className={`mt-1 text-4xl sm:text-5xl lg:text-4xl xl:text-6xl font-bold tracking-tight tabular-nums leading-none ${
              isOverBudget ? 'text-[var(--error)]' : 'text-[var(--on-surface)]'
            }`}
          >
            <FitAmount>{money(!hasBudget ? spent : isOverBudget ? Math.abs(remaining) : remaining)}</FitAmount>
          </p>
          <p className="mt-2 text-sm text-[var(--on-surface-variant)]">
            {hasBudget ? `of ${money(effectiveBudget)} budget` : 'Set a monthly budget to see what is left.'}
          </p>

          {hasBudget && verdict && (
            <div className="mt-5">
              <p className={`flex items-start gap-2 text-base font-semibold ${verdictText}`}>
                <VerdictIcon size={18} className="mt-[3px] shrink-0" aria-hidden="true" />
                <span className="text-balance">{verdict.headline}</span>
              </p>
              <p className="mt-1 text-sm text-[var(--on-surface-variant)] text-pretty">{verdict.advice}</p>
            </div>
          )}

          {hasBudget && (
            <div className="mt-5 lg:mt-auto lg:pt-6">
              <div className="relative h-2 rounded-full bg-white/10">
                <div
                  className={`h-full rounded-full ${isOverBudget ? 'bg-[var(--error)]' : 'bg-[var(--primary)]'}`}
                  style={{ width: `${Math.min(spentPercent, 100)}%` }}
                />
                {elapsedPercent !== null && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-1 -bottom-1 w-0.5 rounded-full bg-[var(--on-surface)] ring-2 ring-[var(--surface-container)]"
                    style={{ left: `calc(${Math.min(elapsedPercent, 100)}% - 1px)` }}
                  />
                )}
              </div>
              <p className="mt-2.5 text-xs text-[var(--on-surface-variant)]">
                {spentPercent}% spent
                {elapsedPercent !== null ? `, with ${elapsedPercent}% of the month gone` : ''}
              </p>
            </div>
          )}
        </div>

        {trend.length > 1 && (
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--on-surface-variant)] mb-1">
              <span className="inline-flex items-center gap-1.5">
                <SeriesKey color={CHART.spend} /> Spent so far
              </span>
              <span className="inline-flex items-center gap-1.5">
                <SeriesKey color={CHART.spend} dashed /> Forecast
              </span>
              {verdict?.projectedRange && (
                <span className="inline-flex items-center gap-1.5">
                  <SeriesKey color={CHART.spend} kind="band" /> Likely range
                </span>
              )}
              {onClick && (
                <button
                  type="button"
                  onClick={onClick}
                  className="ml-auto -mr-2 min-h-[44px] sm:min-h-[32px] px-2 inline-flex items-center gap-1 rounded-lg font-semibold text-[var(--primary)] hover:bg-white/[0.05]"
                >
                  Open breakdown <ArrowRight size={14} aria-hidden="true" />
                </button>
              )}
            </div>
            <div className="h-44 sm:h-56">
              <CumulativeChart
                data={trend}
                currency={currency}
                limit={effectiveBudget}
                isMonth
                series={[
                  { key: 'projected', label: 'forecast', color: CHART.spend, dashed: true },
                  { key: 'actual', label: 'spent', color: CHART.spend, area: true },
                ]}
                summary={`Running total for ${monthName}: ${money(spent)} spent so far${pace ? `, heading for ${money(projectedEnd)} by month end${verdict.projectedRange ? `, likely between ${money(verdict.projectedRange.low)} and ${money(verdict.projectedRange.high)}` : ''}` : ''}.`}
              />
            </div>
          </div>
        )}
      </div>

      <div className="ledger-row mt-4 sm:mt-6 grid grid-cols-1 sm:grid-cols-4">
        <Figure
          label="Spent so far"
          value={money(spent)}
          note={verdict ? `${money(verdict.dailyAvg)} a day on average` : null}
        />
        {hasBudget && verdict && (
          <Figure
            label="Safe to spend a day"
            value={money(verdict.safeDailyAllowance)}
            note={pace.daysRemaining === 1 ? 'Today is the last day' : `For the ${pace.daysRemaining} days left`}
          />
        )}
        {pace ? (
          <Figure
            label="Forecast for month end"
            value={money(projectedEnd)}
            tone={projectedGap > 0 ? 'text-amber-300' : 'text-[var(--on-surface)]'}
            note={
              verdict.projectedRange
                ? `Likely ${describeRange(verdict.projectedRange, currency)}`
                : projectedGap === null
                ? null
                : projectedGap > 0
                  ? `${money(projectedGap)} over budget`
                  : `${money(-projectedGap)} under budget`
            }
          />
        ) : (
          <Figure label="Monthly budget" value={money(baseBudget)} />
        )}
        <Figure
          label={hasTopUp ? 'Topped up from carry-over' : 'Carry-over in reserve'}
          value={signed(hasTopUp ? budgetTopUp : carryOverAmount)}
          tone={!hasTopUp && carryOverAmount < 0 ? 'text-[var(--error)]' : 'text-[var(--on-surface)]'}
          note={
            hasTopUp
              ? `On a base of ${money(baseBudget)}${carryOverAmount ? `, ${money(carryOverAmount)} left` : ''}`
              : 'Not counted in the budget'
          }
        />
      </div>
    </section>
  );
}
