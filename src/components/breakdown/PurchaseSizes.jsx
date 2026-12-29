import { formatCurrency, getPurchaseSizes } from '../../utils/finance';
import CardHeader from '../ui/CardHeader';

/** Where the money goes by size of purchase: many small ones, or a few large ones. */
export default function PurchaseSizes({ expenses = [], defaultCurrency = 'NZD' }) {
  const bands = getPurchaseSizes(expenses, defaultCurrency);
  const max = Math.max(...bands.map((band) => band.total), 1);

  return (
    <section className="glass-card p-4 sm:p-6" aria-label="Spending by purchase size">
      <CardHeader title="By purchase size" eyebrow="Total spent in each size of expense" />
      <ul className="space-y-4">
        {bands.map((band) => (
          <li key={band.label}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="text-[var(--on-surface)]">{band.label}</span>
              <span>
                <span className="font-semibold tabular-nums text-[var(--on-surface)]">{formatCurrency(band.total, defaultCurrency)}</span>
                <span className="text-xs text-[var(--outline)]"> from {band.count}</span>
              </span>
            </div>
            <div className="mt-1.5 h-2.5">
              <div className="h-full rounded-r bg-[var(--primary)]" style={{ width: `${(band.total / max) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
