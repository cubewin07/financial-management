import { Plus } from 'lucide-react';
import { formatCurrency, formatShortDate, roundCurrency } from '../../utils/finance';
import CardHeader from '../ui/CardHeader';

/**
 * Bills entered by hand each month (from getRepeatingBills) that no subscription covers. A subscription
 * logs the same amount every month, so only bills that barely change are offered as one.
 */
export default function RepeatingBills({ bills = [], today, currency = 'NZD', onAdd }) {
  if (bills.length === 0) return null;
  const money = (value) => formatCurrency(value, currency);
  const total = roundCurrency(bills.reduce((sum, bill) => sum + bill.amount, 0));

  return (
    <section className="glass-card p-4 sm:p-6" aria-label="Bills you add by hand">
      <CardHeader
        title={`${money(total)} a month in bills you add by hand`}
        eyebrow="Spotted in your expenses. The month-end forecast already expects them"
        className="!mb-2"
      />
      <ul className="ruled-list">
        {bills.map((bill) => (
          <li key={bill.key} className="py-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[var(--on-surface)] break-words">{bill.name}</p>
              <p className="text-xs text-[var(--on-surface-variant)] tabular-nums">
                {bill.next > today ? `Expected around ${formatShortDate(bill.next)}` : `Was expected around ${formatShortDate(bill.next)}`}
                {!bill.steady && `, between ${money(bill.low)} and ${money(bill.high)}`}
              </p>
            </div>
            <div className="ml-auto flex items-center gap-3">
              <span className="text-sm font-semibold tabular-nums text-[var(--on-surface)]">
                {!bill.steady && <span className="font-normal text-[var(--outline)]">about </span>}
                {money(bill.amount)}
              </span>
              {bill.steady && onAdd && (
                <button
                  type="button"
                  onClick={() => onAdd(bill)}
                  className="btn-secondary min-h-[44px] sm:min-h-[36px] px-3 rounded-xl text-xs"
                  aria-label={`Log ${bill.name} automatically`}
                >
                  <Plus size={13} aria-hidden="true" /> Log it for me
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
