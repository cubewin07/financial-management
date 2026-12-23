import { useState, useEffect } from 'react';
import { MessageCircle, Repeat } from 'lucide-react';
import { formatCurrency, isRecurringExpense } from '../../utils/finance';
import { CategoryTile } from '../ui/CategoryIcon';
import { FOCUS } from './styles';

export default function TransactionList({
  groups = [],
  getComments,
  onOpenExpense,
  currency = 'NZD',
  onClearFilters,
  hasFilters = false,
  pageSize = 60,
  resetKey = '',
}) {
  const [visibleLimit, setVisibleLimit] = useState(pageSize);

  useEffect(() => {
    setVisibleLimit(pageSize);
  }, [pageSize, resetKey, hasFilters]);

  // Calculate total items across all groups
  const totalItemCount = groups.reduce((acc, g) => acc + (g.items?.length || 0), 0);

  if (totalItemCount === 0) {
    return (
      <div className="py-12 text-center space-y-3">
        <p className="text-sm text-[var(--on-surface-variant)]">
          {hasFilters ? 'No transactions match these filters.' : 'Nothing spent in this period.'}
        </p>
        {hasFilters && onClearFilters && (
          <button
            type="button"
            onClick={onClearFilters}
            className="btn-secondary min-h-[44px] px-5 rounded-xl text-sm"
          >
            Clear filters
          </button>
        )}
      </div>
    );
  }

  // Slice groups and items up to visibleLimit
  let itemsCounted = 0;
  const paginatedGroups = [];

  for (const group of groups) {
    if (itemsCounted >= visibleLimit) break;
    const remainingSlots = visibleLimit - itemsCounted;
    const itemsToTake = group.items.slice(0, remainingSlots);
    itemsCounted += itemsToTake.length;

    paginatedGroups.push({
      ...group,
      items: itemsToTake,
    });
  }

  const hasMore = totalItemCount > visibleLimit;

  return (
    <div className="space-y-6" aria-label="Transaction audit list">
      {paginatedGroups.map((group) => (
        <section
          key={group.date}
          className="space-y-2 [content-visibility:auto] [contain-intrinsic-size:auto_56px]"
          aria-label={`${group.label} spending`}
        >
          <div className="flex items-baseline justify-between px-1 text-sm">
            <h3 className="font-semibold text-[var(--on-surface)]">{group.label}</h3>
            <span className="tabular-nums text-[var(--on-surface-variant)]">{formatCurrency(group.total, currency)}</span>
          </div>

          <ul className="glass-card ruled-list px-3 sm:px-5">
            {group.items.map((expense) => {
              const recurring = isRecurringExpense(expense);
              const commentCount = (!recurring && getComments ? getComments(expense.id) : [])?.length || 0;
              const title = expense.note || expense.item || expense.category || 'Expense';

              return (
                <li key={expense.id}>
                  <button
                    type="button"
                    disabled={recurring}
                    onClick={() => onOpenExpense && onOpenExpense(expense)}
                    className={`w-full min-h-[60px] py-2.5 grid grid-cols-[auto_minmax(0,1fr)_auto] max-[18rem]:grid-cols-[auto_minmax(0,1fr)] gap-3 items-center text-left rounded-lg enabled:hover:bg-white/[0.03] enabled:cursor-pointer disabled:cursor-default ${FOCUS}`}
                  >
                    <CategoryTile category={expense.category} />
                    <span className="min-w-0">
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="min-w-0 text-sm font-semibold break-words line-clamp-3 text-[var(--on-surface)]">{title}</span>
                        {recurring && <Repeat size={13} className="text-[var(--secondary)] shrink-0" aria-label="Subscription" />}
                      </span>
                      <span className="block text-xs text-[var(--on-surface-variant)] mt-0.5">
                        {[expense.category, expense.payment_method].filter(Boolean).join(', ')}
                      </span>
                    </span>
                    <span className="text-right max-[18rem]:col-start-2 max-[18rem]:text-left">
                      <span className="block text-sm sm:text-base font-bold tabular-nums text-[var(--on-surface)]">
                        {formatCurrency(expense.amount, currency)}
                      </span>
                      {commentCount > 0 && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--info)]" aria-label={`${commentCount} comment${commentCount === 1 ? '' : 's'}`}>
                          <MessageCircle size={12} aria-hidden="true" /> {commentCount}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {/* Show More Pagination */}
      {hasMore && (
        <div className="pt-2 flex justify-center">
          <button
            type="button"
            onClick={() => setVisibleLimit((curr) => curr + pageSize)}
            className="btn-secondary min-h-[44px] px-5 rounded-xl text-sm"
          >
            Show {Math.min(pageSize, totalItemCount - visibleLimit)} more
          </button>
        </div>
      )}
    </div>
  );
}
