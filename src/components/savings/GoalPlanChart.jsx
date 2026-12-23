import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatCompactCurrency, formatCurrency, formatMonthLabel } from '../../utils/finance';
import { getNiceTicks } from '../../utils/chartScale';
import { AXIS, CURSOR_BAND, GRID } from '../charts/chartTheme';
import ChartTooltip, { SeriesKey } from '../charts/ChartTooltip';

// January carries the year, so a plan that runs past December stays readable.
const monthTick = (key) => (key.endsWith('-01') ? key.slice(0, 4) : formatMonthLabel(key).slice(0, 3));

/** What the goals need each month until their deadlines, against what is usually left over. */
export default function GoalPlanChart({ plan, leftover = null, currency = 'NZD' }) {
  const { series, months } = plan;
  const money = (value) => formatCurrency(value, currency);
  const usual = leftover && leftover.average > 0 ? leftover.average : null;
  const ticks = getNiceTicks(Math.max(usual || 0, ...months.map((row) => row.total)));

  return (
    <div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--on-surface-variant)] mb-2">
        {series.map((item) => (
          <li key={item.key} className="inline-flex items-center gap-1.5">
            <SeriesKey color={item.color} kind="bar" /> {item.label}
          </li>
        ))}
        {usual !== null && (
          <li className="inline-flex items-center gap-1.5">
            <SeriesKey color="var(--on-surface)" dashed /> Usually left over
          </li>
        )}
      </ul>
      <ul className="sr-only">
        {months.map((row) => (
          <li key={row.month}>
            {formatMonthLabel(row.month)}: {money(row.total)} needed
          </li>
        ))}
      </ul>
      <div className="h-44 sm:h-52">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={months} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barCategoryGap="18%" accessibilityLayer>
            <CartesianGrid vertical={false} stroke={GRID.stroke} />
            <XAxis {...AXIS} dataKey="month" tickFormatter={monthTick} tickMargin={8} interval="equidistantPreserveStart" minTickGap={8} />
            <YAxis {...AXIS} domain={[0, ticks.at(-1)]} ticks={ticks} width={48} tickFormatter={(value) => formatCompactCurrency(value, currency)} />
            <Tooltip
              cursor={CURSOR_BAND}
              isAnimationActive={false}
              content={({ active, payload }) => {
                const row = payload?.[0]?.payload;
                if (!active || !row) return null;
                return (
                  <ChartTooltip
                    title={formatMonthLabel(row.month)}
                    rows={series
                      .filter((item) => row[item.key])
                      .map((item) => ({ label: item.label, value: money(row[item.key]), color: item.color, kind: 'bar' }))}
                    note={`${money(row.total)} in all`}
                  />
                );
              }}
            />
            {series.map((item) => (
              <Bar key={item.key} dataKey={item.key} stackId="goals" fill={item.color} stroke="var(--surface-container)" strokeWidth={1} maxBarSize={28} isAnimationActive={false} />
            ))}
            {usual !== null && <ReferenceLine y={usual} stroke="var(--on-surface)" strokeWidth={1.5} strokeDasharray="4 4" />}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
