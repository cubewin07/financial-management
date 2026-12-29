import { Area, CartesianGrid, ComposedChart, Line, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatCompactCurrency, formatCurrency } from '../../utils/finance';
import { getNiceTicks } from '../../utils/chartScale';
import { AXIS, CHART, CURSOR_LINE, GRID } from './chartTheme';
import ChartTooltip from './ChartTooltip';

/** Day labels that read as weeks: the 1st, 8th, 15th, 22nd and the last day of a single month. */
function getMonthTicks(data) {
  const last = data.length - 1;
  const weekly = data.filter((_, index) => index % 7 === 0 && last - index >= 4).map((row) => row.date);
  return [...weekly, data[last]?.date].filter(Boolean);
}

/**
 * Running total of spending against one or more comparison lines.
 * `series`: [{ key, label, color, dashed, area }], drawn in order, so the main line goes last.
 * Rows may carry a `band` ([low, high]), the likely range around the forecast, shaded behind the lines.
 */
export default function CumulativeChart({ data = [], series = [], currency = 'NZD', limit = 0, limitLabel = 'Budget', isMonth = false, summary }) {
  const hasBand = data.some((row) => row.band);
  const values = data.flatMap((row) => [...series.map((item) => Number(row[item.key]) || 0), row.band?.[1] || 0]);
  const ticks = getNiceTicks(Math.max(...values, limit, 0), { count: 5 });
  const main = series.find((item) => item.area);
  const lastRow = main ? [...data].reverse().find((row) => row[main.key] !== null && row[main.key] !== undefined) : null;

  return (
    <>
      {summary ? <p className="sr-only">{summary}</p> : null}
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 14, right: 22, left: 0, bottom: 0 }} accessibilityLayer>
          <CartesianGrid vertical={false} stroke={GRID.stroke} />
          <XAxis
            {...AXIS}
            dataKey="date"
            ticks={isMonth ? getMonthTicks(data) : undefined}
            interval={isMonth ? 0 : 'preserveStartEnd'}
            minTickGap={36}
            tickMargin={8}
          />
          <YAxis
            {...AXIS}
            domain={[0, ticks.at(-1)]}
            ticks={ticks}
            width={48}
            tickFormatter={(value) => formatCompactCurrency(value, currency)}
          />
          <Tooltip
            cursor={CURSOR_LINE}
            isAnimationActive={false}
            content={({ active, payload, label }) => {
              const row = payload?.[0]?.payload;
              if (!active || !row) return null;
              const rows = [...series]
                .reverse()
                .filter((item) => row[item.key] !== null && row[item.key] !== undefined)
                // Today carries both the real total and the start of the forecast; show the real one.
                .filter((item) => !(item.key === 'projected' && row.actual !== null && row.actual !== undefined))
                .map((item) => ({ label: item.label, value: formatCurrency(row[item.key], currency), color: item.color, dashed: item.dashed }));
              const note = row.band && row.band[1] > row.band[0] ? `Likely ${formatCurrency(row.band[0], currency)} to ${formatCurrency(row.band[1], currency)}` : null;
              return <ChartTooltip title={label} rows={rows} note={note} />;
            }}
          />
          {hasBand && (
            <Area type="linear" dataKey="band" stroke="none" fill={CHART.spend} fillOpacity={0.14} dot={false} activeDot={false} isAnimationActive={false} />
          )}
          {limit > 0 && (
            <ReferenceLine
              y={limit}
              stroke={CHART.reference}
              strokeWidth={1.5}
              strokeDasharray="5 4"
              label={{ value: `${limitLabel} ${formatCompactCurrency(limit, currency)}`, position: 'insideBottomLeft', fill: 'var(--on-surface-variant)', fontSize: 12 }}
            />
          )}
          {series.map((item) =>
            item.area ? (
              <Area
                key={item.key}
                type="linear"
                dataKey={item.key}
                stroke={item.color}
                strokeWidth={2}
                fill={item.color}
                fillOpacity={0.1}
                dot={false}
                activeDot={{ r: 5, fill: item.color, stroke: CHART.surface, strokeWidth: 2 }}
                isAnimationActive={false}
              />
            ) : (
              <Line
                key={item.key}
                type="linear"
                dataKey={item.key}
                stroke={item.color}
                strokeWidth={item.dashed ? 1.5 : 2}
                strokeDasharray={item.dashed ? '5 4' : undefined}
                dot={false}
                activeDot={{ r: 4, fill: item.color, stroke: CHART.surface, strokeWidth: 2 }}
                isAnimationActive={false}
              />
            ),
          )}
          {lastRow && (
            <ReferenceDot x={lastRow.date} y={lastRow[main.key]} r={5} fill={main.color} stroke={CHART.surface} strokeWidth={2} />
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </>
  );
}
