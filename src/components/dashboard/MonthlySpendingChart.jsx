import { Link } from 'react-router-dom';
import { formatCurrency, getCategoryColor } from '../../utils/finance';
import EmptyState from '../shell/EmptyState';
import CardHeader from '../ui/CardHeader';
import { getNiceTicks } from '../../utils/chartScale';
import { getTransactionsPath } from '../../utils/transactionSearch';

/**
 * This month's spending by category as labelled bars. The mark on each bar is where that category
 * was at the comparison point (last month, or the usual amount by now), so a bar past its mark runs high.
 * With `differenceNoun` ('usual by now') each row also says how far off it is.
 * Each row opens that category's transactions for `month` ('yyyy-MM').
 */
export default function MonthlySpendingChart({
  data = [],
  defaultCurrency,
  previous = {},
  previousLabel = 'at this point last month',
  previousNote = 'The white mark shows the same point last month',
  differenceNoun = null,
  month = null,
}) {
  const currency = defaultCurrency || 'NZD';
  const rows = (data || []).map((item) => ({ ...item, value: Number(item.value) || 0, before: Number(previous[item.name]) || 0 }));
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  const scale = getNiceTicks(Math.max(0, ...rows.flatMap((row) => [row.value, row.before]))).at(-1);
  const hasPrevious = rows.some((row) => row.before > 0);

  return (
    <section className="glass-card p-4 sm:p-6 flex flex-col h-full" aria-label="Spending by category">
      <CardHeader
        title="Spending by category"
        eyebrow={hasPrevious ? previousNote : null}
        linkTo="/breakdown"
        linkLabel="See details"
      />

      {rows.length > 0 ? (
        <ul className="flex-1 flex flex-col justify-between gap-y-3">
          {rows.map((row) => {
            const share = total > 0 ? Math.round((row.value / total) * 100) : 0;
            return (
              <li key={row.name}>
                <Link
                  to={getTransactionsPath({ category: row.name, month })}
                  className="block -mx-2 px-2 py-1 -my-1 rounded-lg hover:bg-white/[0.04] transition-colors"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                    <span className="font-medium text-[var(--on-surface)]">{row.name}</span>
                    <span className="ml-auto tabular-nums">
                      <span className="font-semibold text-[var(--on-surface)]">{formatCurrency(row.value, currency)}</span>
                      <span className="inline-block w-11 text-right text-xs text-[var(--outline)]">{share}%</span>
                    </span>
                  </div>
                  <div
                    className="relative mt-1.5 h-2.5"
                    title={
                      row.before > 0
                        ? `${row.name}: ${formatCurrency(row.value, currency)} now, ${formatCurrency(row.before, currency)} ${previousLabel}`
                        : `${row.name}: ${formatCurrency(row.value, currency)}`
                    }
                  >
                    <div
                      className="h-full rounded-r"
                      style={{ width: `${(row.value / scale) * 100}%`, backgroundColor: row.color || getCategoryColor(row.name) }}
                    />
                    {row.before > 0 && (
                      <span
                        className="absolute -top-0.5 -bottom-0.5 w-0.5 rounded-full bg-[var(--on-surface)] ring-2 ring-[var(--surface-container)]"
                        style={{ left: `calc(${(row.before / scale) * 100}% - 1px)` }}
                      >
                        <span className="sr-only">{formatCurrency(row.before, currency)} {previousLabel}</span>
                      </span>
                    )}
                  </div>
                  {row.before > 0 && differenceNoun && Math.abs(row.value - row.before) >= 1 && (
                    <p className="mt-1 hidden sm:block text-xs text-[var(--outline)] tabular-nums">
                      {formatCurrency(Math.abs(row.value - row.before), currency)} {row.value > row.before ? 'more' : 'less'} than {differenceNoun}
                    </p>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="flex-1 flex items-center justify-center min-h-[200px]">
          <EmptyState type="category" />
        </div>
      )}
    </section>
  );
}
