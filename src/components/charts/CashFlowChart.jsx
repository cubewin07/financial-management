import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatCompactCurrency, formatCurrency, formatMonthLabel } from '../../utils/finance';
import { getNiceTicks } from '../../utils/chartScale';
import { AXIS, CHART, CURSOR_BAND, GRID } from './chartTheme';
import ChartTooltip, { SeriesKey } from './ChartTooltip';

const SERIES = [
  { key: 'income', label: 'Money in', color: CHART.positive },
  { key: 'spent', label: 'Money out', color: CHART.spend },
];

/** Income beside spending for each month (rows from getCashFlow). */
export default function CashFlowChart({ data = [], currency = 'NZD' }) {
  const ticks = getNiceTicks(Math.max(0, ...data.flatMap((row) => [row.income, row.spent])));
  const money = (value) => formatCurrency(value, currency);
  const keptText = (row) => `${money(Math.abs(row.kept))} ${row.kept >= 0 ? 'left over' : 'short'}${row.rate !== null && row.kept >= 0 ? `, ${row.rate}% of income` : ''}`;

  return (
    <div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--on-surface-variant)] mb-2" aria-hidden="true">
        {SERIES.map((item) => (
          <span key={item.key} className="inline-flex items-center gap-1.5">
            <SeriesKey color={item.color} kind="bar" /> {item.label}
          </span>
        ))}
      </div>
      <ul className="sr-only">
        {data.map((row) => (
          <li key={row.month}>
            {formatMonthLabel(row.month)}: {money(row.income)} in, {money(row.spent)} out, {keptText(row)}
          </li>
        ))}
      </ul>
      <div className="h-52">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barGap={2} barCategoryGap="26%" accessibilityLayer>
            <CartesianGrid vertical={false} stroke={GRID.stroke} />
            <XAxis {...AXIS} dataKey="month" tickFormatter={(key) => data.find((row) => row.month === key)?.label || key} tickMargin={8} />
            <YAxis {...AXIS} domain={[0, ticks.at(-1)]} ticks={ticks} width={48} tickFormatter={(value) => formatCompactCurrency(value, currency)} />
            <Tooltip
              cursor={CURSOR_BAND}
              isAnimationActive={false}
              content={({ active, payload }) => {
                const row = payload?.[0]?.payload;
                if (!active || !row) return null;
                return (
                  <ChartTooltip
                    title={`${formatMonthLabel(row.month)}${row.isCurrent ? ' so far' : ''}`}
                    rows={SERIES.map((item) => ({ label: item.label.toLowerCase(), value: money(row[item.key]), color: item.color, kind: 'bar' }))}
                    note={keptText(row)}
                  />
                );
              }}
            />
            {SERIES.map((item) => (
              <Bar key={item.key} dataKey={item.key} fill={item.color} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
