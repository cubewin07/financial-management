import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatCompactCurrency, formatCurrency, formatMonthLabel } from '../../utils/finance';
import { getNiceTicks } from '../../utils/chartScale';
import { AXIS, CHART, CURSOR_BAND, GRID } from './chartTheme';
import ChartTooltip from './ChartTooltip';

const MAX_BAR = 28;

/** A month's bar with its own budget drawn across it as a short line. */
function MonthBar({ x, y, width, height, background, payload, selected, scale }) {
  const barWidth = Math.min(width * 0.86, MAX_BAR);
  // Each budget line reaches past its own bar but never into the next one's.
  const overhang = Math.min(4, (background.width - barWidth) / 2 - 2);
  const left = x + (width - barWidth) / 2;
  const base = background.y + background.height;
  const budgetY = base - (payload.budget / scale) * background.height;
  const radius = Math.min(4, height);
  const dimmed = selected && selected !== payload.month;
  return (
    <g>
      {height > 0 && (
        <path
          d={`M${left},${base} V${y + radius} Q${left},${y} ${left + radius},${y} H${left + barWidth - radius} Q${left + barWidth},${y} ${left + barWidth},${y + radius} V${base} Z`}
          fill={CHART.spend}
          fillOpacity={dimmed ? 0.4 : 1}
        />
      )}
      {payload.budget > 0 && (
        <line
          x1={left - overhang}
          x2={left + barWidth + overhang}
          y1={budgetY}
          y2={budgetY}
          stroke="var(--on-surface)"
          strokeWidth={2}
        />
      )}
    </g>
  );
}

/**
 * Spending per month against each month's budget. With `onSelect` a click picks a month;
 * callers that offer this also have a month menu, which is the keyboard route.
 */
export default function MonthlyHistoryChart({ data = [], currency = 'NZD', selected = null, onSelect = null }) {
  const ticks = getNiceTicks(Math.max(0, ...data.flatMap((row) => [row.spent, row.budget])));
  const scale = ticks.at(-1);
  const money = (value) => formatCurrency(value, currency);

  return (
    <>
      <ul className="sr-only">
        {data.map((row) => (
          <li key={row.month}>
            {formatMonthLabel(row.month)}: {money(row.spent)} spent{row.budget > 0 ? ` of ${money(row.budget)} budget` : ''}
          </li>
        ))}
      </ul>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          margin={{ top: 8, right: 4, left: 0, bottom: 0 }}
          accessibilityLayer
          onClick={(state) => {
            const month = state?.activePayload?.[0]?.payload?.month;
            if (month) onSelect?.(month);
          }}
          className={onSelect ? 'cursor-pointer' : undefined}
        >
          <CartesianGrid vertical={false} stroke={GRID.stroke} />
          <XAxis {...AXIS} dataKey="month" tickFormatter={(key) => data.find((row) => row.month === key)?.label || key} tickMargin={8} interval="equidistantPreserveStart" minTickGap={4} />
          <YAxis {...AXIS} domain={[0, scale]} ticks={ticks} width={48} tickFormatter={(value) => formatCompactCurrency(value, currency)} />
          <Tooltip
            cursor={CURSOR_BAND}
            isAnimationActive={false}
            content={({ active, payload }) => {
              const row = payload?.[0]?.payload;
              if (!active || !row) return null;
              const gap = row.budget - row.spent;
              return (
                <ChartTooltip
                  title={`${formatMonthLabel(row.month)}${row.isCurrent ? ' so far' : ''}`}
                  rows={[
                    { label: 'spent', value: money(row.spent), color: CHART.spend, kind: 'bar' },
                    ...(row.budget > 0 ? [{ label: 'budget', value: money(row.budget), color: 'var(--on-surface)' }] : []),
                  ]}
                  note={row.budget > 0 ? `${money(Math.abs(gap))} ${gap >= 0 ? (row.isCurrent ? 'left' : 'under budget') : 'over budget'}` : null}
                />
              );
            }}
          />
          <Bar
            dataKey="spent"
            isAnimationActive={false}
            background={{ fill: 'transparent' }}
            minPointSize={0}
            shape={(props) => <MonthBar {...props} selected={selected} scale={scale} />}
          />
        </BarChart>
      </ResponsiveContainer>
    </>
  );
}
