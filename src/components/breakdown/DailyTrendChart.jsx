import { useState } from 'react';
import { differenceInCalendarDays, endOfMonth } from 'date-fns';
import CumulativeChart from '../charts/CumulativeChart';
import { SeriesKey } from '../charts/ChartTooltip';
import { CHART } from '../charts/chartTheme';
import { formatCurrency, roundCurrency } from '../../utils/finance';
import EmptyState from '../ui/EmptyState';

/** Running total for the period, with optional comparison lines that the legend switches on and off. */
function DailyTrendChart({ actualTrend, projectedTrend, previousMonthTrend, defaultCurrency = 'NZD', effectiveBudget = 0, period = 'current-month', customRange = null, periodLabel = 'This month' }) {
  const [hidden, setHidden] = useState([]);

  if (period === 'custom' && !customRange?.start && !customRange?.end) {
    return <EmptyState title="Select a date range" description="Choose a start or end date to see the running total." />;
  }

  if (!actualTrend || actualTrend.length === 0) {
    return <EmptyState title="Nothing to plot yet" description="No spending recorded for this period." />;
  }

  const isMonth = period === 'current-month';
  const hasPace = effectiveBudget > 0;
  const now = new Date();
  const daysInMonth = endOfMonth(now).getDate();
  // The even-pace line climbs once across the whole period, however many months that spans.
  const paceDays = Math.max(
    1,
    isMonth
      ? daysInMonth
      : period === 'this-year'
        ? differenceInCalendarDays(endOfMonth(now), new Date(now.getFullYear(), 0, 1)) + 1
        : actualTrend.length,
  );

  const previousByDate = new Map((previousMonthTrend || []).map((item) => [item.date, item.total]));
  const projectedByDay = new Map((projectedTrend || []).map((item) => [item.isoDate, item]));
  const lastActualIso = actualTrend[actualTrend.length - 1].isoDate;
  const days = [
    ...actualTrend.map((item) => ({ date: item.date, isoDate: item.isoDate, actual: roundCurrency(item.total) })),
    ...(projectedTrend || []).filter((item) => item.isoDate > lastActualIso).map(({ date, isoDate }) => ({ date, isoDate, actual: null })),
  ];
  const data = days.map((day, index) => ({
    ...day,
    projected: projectedByDay.get(day.isoDate)?.total ?? null,
    ...(hidden.includes('projected') ? {} : { band: projectedByDay.get(day.isoDate)?.band }),
    previous: previousByDate.get(day.date) ?? null,
    pace: hasPace ? roundCurrency((effectiveBudget / paceDays) * (index + 1)) : null,
  }));

  if (!hasPace && !data.some((row) => row.actual > 0 || row.previous > 0)) {
    return <EmptyState title="Nothing to plot yet" description="No spending or budget recorded for this period." />;
  }

  const comparisons = [
    hasPace && { key: 'pace', label: 'Even pace to budget', tooltip: 'at an even pace', color: CHART.reference, dashed: true },
    previousByDate.size > 0 && { key: 'previous', label: 'Last month', tooltip: 'last month', color: CHART.compare },
    projectedByDay.size > 0 && { key: 'projected', label: 'Forecast', tooltip: 'forecast', color: CHART.spend, dashed: true },
  ].filter(Boolean);
  const shown = comparisons.filter((item) => !hidden.includes(item.key));
  const toggle = (key) => setHidden((current) => (current.includes(key) ? current.filter((item) => item !== key) : [...current, key]));
  const total = actualTrend[actualTrend.length - 1].total;

  return (
    <div>
      <div className="flex items-center gap-x-1.5 gap-y-1 flex-wrap text-xs mb-3 -ml-2.5">
        <span className="inline-flex items-center gap-2 px-2.5 min-h-[32px] font-semibold text-[var(--on-surface)]">
          <SeriesKey color={CHART.spend} /> {periodLabel}
        </span>
        {comparisons.map((item) => {
          const isOn = !hidden.includes(item.key);
          return (
            <button
              key={item.key}
              type="button"
              aria-pressed={isOn}
              onClick={() => toggle(item.key)}
              title={isOn ? `Hide ${item.label.toLowerCase()}` : `Show ${item.label.toLowerCase()}`}
              className={`inline-flex items-center gap-2 px-2.5 min-h-[44px] sm:min-h-[32px] rounded-lg transition-colors hover:bg-white/[0.05] ${
                isOn ? 'text-[var(--on-surface-variant)]' : 'text-[var(--outline)] line-through opacity-60'
              }`}
            >
              <SeriesKey color={item.color} dashed={item.dashed} /> {item.label}
            </button>
          );
        })}
        {data.some((row) => row.band) && (
          <span className="inline-flex items-center gap-2 px-2.5 min-h-[32px] text-[var(--on-surface-variant)]">
            <SeriesKey color={CHART.spend} kind="band" /> Likely range
          </span>
        )}
      </div>

      <div className="h-60 sm:h-80 w-full">
        <CumulativeChart
          data={data}
          currency={defaultCurrency}
          isMonth={isMonth}
          series={[
            ...shown.map(({ tooltip, ...item }) => ({ ...item, label: tooltip })),
            { key: 'actual', label: 'spent', color: CHART.spend, area: true },
          ]}
          summary={`Running total for the period: ${formatCurrency(total, defaultCurrency)} spent by ${actualTrend[actualTrend.length - 1].date}.`}
        />
      </div>
    </div>
  );
}

export default DailyTrendChart;
