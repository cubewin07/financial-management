import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { LineChart as LineChartIcon } from 'lucide-react';
import { formatCompactCurrency, formatCurrency, formatMonthLabel } from '../../utils/finance';
import { getNetWorthChange, getNetWorthSeries } from '../../utils/netWorth';

const LINE = '#d0bcff';

function NetWorthTooltip({ active, payload, currency }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-xl border border-white/10 bg-[var(--surface-container-high)] px-3 py-2 shadow-xl text-xs">
      <p className="text-slate-400">{formatMonthLabel(point.month)}</p>
      <p className="mt-0.5 text-sm font-bold tabular-nums text-slate-100">{formatCurrency(point.netWorth, currency)}</p>
      <p className="text-slate-400 tabular-nums">{formatCurrency(point.liquid, currency)} liquid</p>
    </div>
  );
}

/** Month-end net worth readings as a single line, with the change since the first one. */
export default function NetWorthHistory({ snapshots = [], currency = 'NZD' }) {
  const series = getNetWorthSeries(snapshots);
  const change = getNetWorthChange(series);

  return (
    <section className="glass-card p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-white/10 space-y-3" aria-label="Net worth over time">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h3 className="text-xs sm:text-sm font-bold text-slate-100 uppercase tracking-wider flex items-center gap-2">
          <LineChartIcon size={16} className="text-purple-400 shrink-0" /> Net worth over time
        </h3>
        {change && (
          <p className="text-xs text-slate-400 tabular-nums">
            <span className="font-bold text-slate-100">
              {change.amount >= 0 ? '+' : '−'}
              {formatCurrency(Math.abs(change.amount), currency)}
            </span>
            {change.percent !== null && ` (${change.amount >= 0 ? '+' : '−'}${Math.abs(change.percent)}%)`} since {formatMonthLabel(change.since)}
          </p>
        )}
      </div>

      {series.length < 2 ? (
        <p className="text-sm text-slate-400">
          This month&apos;s total is saved. The trend appears once there are two months to compare.
        </p>
      ) : (
        <div className="h-48 sm:h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="net-worth-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={LINE} stopOpacity={0.22} />
                  <stop offset="100%" stopColor={LINE} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
              <XAxis dataKey="label" stroke="var(--on-surface-variant)" fontSize={11} tickLine={false} axisLine={false} />
              <YAxis
                tickFormatter={(value) => formatCompactCurrency(value, currency)}
                stroke="var(--on-surface-variant)"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                width={56}
                domain={['auto', 'auto']}
              />
              <Tooltip content={<NetWorthTooltip currency={currency} />} cursor={{ stroke: 'rgba(255,255,255,0.2)', strokeWidth: 1 }} />
              <Area
                type="monotone"
                dataKey="netWorth"
                name="Net worth"
                stroke={LINE}
                strokeWidth={2}
                fill="url(#net-worth-fill)"
                dot={{ r: 4, fill: LINE, stroke: 'var(--surface-container)', strokeWidth: 2 }}
                activeDot={{ r: 5, fill: LINE, stroke: 'var(--surface-container)', strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
