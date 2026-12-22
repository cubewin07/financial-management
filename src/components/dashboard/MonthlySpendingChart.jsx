import { formatCurrency, getCategoryColor } from '../../utils/finance';
import EmptyState from '../shell/EmptyState';
import CardHeader from '../ui/CardHeader';
import { getNiceTicks } from '../../utils/chartScale';

/**
 * This month's spending by category as labelled bars. The mark on each bar is where that category
 * stood at the same point last month, so a bar past its mark is running higher than usual.
 */
export default function MonthlySpendingChart({ data = [], defaultCurrency, previous = {} }) {
  const currency = defaultCurrency || 'NZD';
  const rows = (data || []).map((item) => ({ ...item, value: Number(item.value) || 0, before: Number(previous[item.name]) || 0 }));
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  const scale = getNiceTicks(Math.max(0, ...rows.flatMap((row) => [row.value, row.before]))).at(-1);
  const hasPrevious = rows.some((row) => row.before > 0);

  return (
    <section className="glass-card p-4 sm:p-6 flex flex-col h-full" aria-label="Spending by category">
      <CardHeader
        title="Spending by category"
        eyebrow={hasPrevious ? 'The white mark shows the same point last month' : null}
        linkTo="/breakdown"
        linkLabel="See details"
      />

      {rows.length > 0 ? (
        <ul className="flex-1 flex flex-col justify-between gap-y-3">
          {rows.map((row) => {
            const share = total > 0 ? Math.round((row.value / total) * 100) : 0;
            return (
              <li key={row.name}>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate font-medium text-[var(--on-surface)]">{row.name}</span>
                  <span className="shrink-0 tabular-nums">
                    <span className="font-semibold text-[var(--on-surface)]">{formatCurrency(row.value, currency)}</span>
                    <span className="inline-block w-11 text-right text-xs text-[var(--outline)]">{share}%</span>
                  </span>
                </div>
                <div
                  className="relative mt-1.5 h-2.5"
                  title={
                    row.before > 0
                      ? `${row.name}: ${formatCurrency(row.value, currency)} now, ${formatCurrency(row.before, currency)} at this point last month`
                      : `${row.name}: ${formatCurrency(row.value, currency)}, nothing by this point last month`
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
                      <span className="sr-only">{formatCurrency(row.before, currency)} at this point last month</span>
                    </span>
                  )}
                </div>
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
