import { CartesianGrid, Line, LineChart, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatCompactCurrency, formatCurrency, formatMonthLabel } from '../../utils/finance';
import { getNetWorthChange, getNetWorthSeries } from '../../utils/netWorth';
import { getNiceTicks } from '../../utils/chartScale';
import { AXIS, CHART, CURSOR_LINE, GRID } from '../charts/chartTheme';
import ChartTooltip from '../charts/ChartTooltip';

/**
 * Month-end net worth readings as a line. The axis doesn't start at zero, so small changes stay
 * readable; that is also why the area under the line isn't filled.
 */
export default function NetWorthHistory({ snapshots = [], currency = 'NZD' }) {
  const series = getNetWorthSeries(snapshots);
  const change = getNetWorthChange(series);
  const money = (value) => formatCurrency(value, currency);

  if (series.length < 2) {
    return (
      <div className="h-full flex flex-col justify-center" aria-label="Net worth over time" role="group">
        <h3 className="stat-label">Net worth over time</h3>
        <p className="mt-1 text-sm text-[var(--on-surface-variant)] max-w-[50ch]">
          This month&apos;s total is saved. The line appears once there are two months to compare.
        </p>
      </div>
    );
  }

  const values = series.map((point) => point.netWorth);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const step = getNiceTicks(high - low || Math.abs(high) || 1, { count: 4 })[1];
  const start = Math.floor(low / step) * step;
  const ticks = [];
  for (let tick = start; tick < high + step; tick += step) ticks.push(tick);
  const last = series[series.length - 1];
  // Past a year the same month name comes round again, so the year goes with it.
  const monthTick = (key) => `${formatMonthLabel(key).slice(0, 3)}${series.length > 12 ? ` ’${key.slice(2, 4)}` : ''}`;

  return (
    <section aria-label="Net worth over time">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 mb-1">
        <h3 className="stat-label">Net worth over time</h3>
        {change && (
          <p className="text-xs text-[var(--on-surface-variant)]">
            <span className="font-semibold text-[var(--on-surface)]">
              {change.amount >= 0 ? 'Up' : 'Down'} {money(Math.abs(change.amount))}
              {change.percent !== null ? ` (${Math.abs(change.percent)}%)` : ''}
            </span>{' '}
            since {formatMonthLabel(change.since)}
          </p>
        )}
      </div>
      <ul className="sr-only">
        {series.map((point) => (
          <li key={point.month}>
            {formatMonthLabel(point.month)}: {money(point.netWorth)}
          </li>
        ))}
      </ul>
      <div className="h-44 sm:h-56">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={series} margin={{ top: 14, right: 14, left: 0, bottom: 0 }} accessibilityLayer>
            <CartesianGrid vertical={false} stroke={GRID.stroke} />
            <XAxis {...AXIS} dataKey="month" tickFormatter={monthTick} tickMargin={8} minTickGap={24} padding={{ left: 8, right: 8 }} />
            <YAxis
              {...AXIS}
              width={56}
              domain={[ticks[0], ticks[ticks.length - 1]]}
              ticks={ticks}
              tickFormatter={(value) => formatCompactCurrency(value, currency)}
            />
            <Tooltip
              cursor={CURSOR_LINE}
              isAnimationActive={false}
              content={({ active, payload }) => {
                const point = payload?.[0]?.payload;
                if (!active || !point) return null;
                return (
                  <ChartTooltip
                    title={formatMonthLabel(point.month)}
                    rows={[{ label: 'net worth', value: money(point.netWorth), color: CHART.spend }]}
                    note={`${money(point.liquid)} of it easy to reach`}
                  />
                );
              }}
            />
            <Line
              type="linear"
              dataKey="netWorth"
              stroke={CHART.spend}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 5, fill: CHART.spend, stroke: CHART.surface, strokeWidth: 2 }}
              isAnimationActive={false}
            />
            <ReferenceDot x={last.month} y={last.netWorth} r={5} fill={CHART.spend} stroke={CHART.surface} strokeWidth={2} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
