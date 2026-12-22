import { CheckCircle2 } from 'lucide-react';
import { formatCurrency } from '../../utils/finance';
import { CARD, FOCUS } from './styles';

/** Expenses and categories that stand out from this person's usual spending. */
export default function WorthALookStrip({ items = [], currency = 'NZD', onOpenExpense, onOpenCategory }) {
  const open = (item) => {
    if (item.type === 'category') onOpenCategory?.(item.category);
    else if (item.expense) onOpenExpense?.(item.expense);
  };

  return (
    <section className={`${CARD} p-4 sm:p-6`} aria-label="Worth a look">
      <h3 className="card-title">Worth a look</h3>
      {items.length === 0 ? (
        <p className="mt-2 flex items-center gap-2 text-sm text-[var(--on-surface-variant)]">
          <CheckCircle2 size={16} className="text-emerald-300 shrink-0" aria-hidden="true" />
          Nothing unusual this month.
        </p>
      ) : (
        <ul className="ruled-list mt-2">
          {items.map((item, idx) => (
            <li key={item.expense?.id || `${item.category}-${idx}`}>
              <button
                type="button"
                onClick={() => open(item)}
                className={`w-full min-h-[52px] py-2.5 flex items-center justify-between gap-3 text-left rounded-lg hover:bg-white/[0.03] cursor-pointer ${FOCUS}`}
              >
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-[var(--on-surface)] break-words">{item.title}</span>
                  <span className="block text-xs text-amber-300 mt-0.5">{item.detail}</span>
                </span>
                <span className="text-sm font-semibold tabular-nums text-[var(--on-surface)] shrink-0">{formatCurrency(item.amount, currency)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
