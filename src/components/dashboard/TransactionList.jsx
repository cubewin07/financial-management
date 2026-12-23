import { MessageCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { isValid, parseISO } from 'date-fns';
import { formatCurrency, formatShortDate } from '../../utils/finance';
import EmptyState from '../shell/EmptyState';
import CardHeader from '../ui/CardHeader';
import { CategoryTile } from '../ui/CategoryIcon';

const safeFormatShortDate = (dateStr) => {
  if (!dateStr || typeof dateStr !== 'string') return 'No date';
  return isValid(parseISO(dateStr)) ? formatShortDate(dateStr) : 'No date';
};

export default function TransactionList({ expenses, maxItems = 3, onOpenComments, commentCounts, defaultCurrency }) {
  const displayExpenses = (expenses || []).slice(0, maxItems);

  return (
    <motion.div
      layout
      className="glass-card p-4 sm:p-6 flex flex-col justify-start relative h-full"
    >
      <CardHeader title="Recent transactions" linkTo="/transactions" linkLabel="View all" className="shrink-0" />

      {displayExpenses.length > 0 ? (
        <div className="ruled-list -mx-2">
          <AnimatePresence mode="popLayout">
            {displayExpenses.map((expense, idx) => {
              const count = commentCounts?.[expense.id] || 0;
              const title = expense.note || expense.item || expense.category || 'Expense';
              const formattedAmount = formatCurrency(expense.amount, defaultCurrency || 'NZD');
              return (
                <motion.div
                  key={expense.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2, delay: idx * 0.04 }}
                  onClick={() => onOpenComments?.(expense)}
                  role="button"
                  tabIndex={0}
                  aria-label={`Open comments for ${title}, ${formattedAmount}${count > 0 ? `, ${count} comments` : ''}`}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onOpenComments?.(expense);
                    }
                  }}
                  className="flex flex-wrap items-center justify-between gap-y-1 px-2 py-3 transition-colors cursor-pointer hover:bg-white/[0.04]"
                >
                  <div className="flex flex-[1_1_9.5rem] items-center gap-3 sm:gap-3.5 min-w-0">
                    <CategoryTile category={expense.category} />
                    <div className="min-w-0 flex flex-col justify-center">
                      <div className="flex items-center gap-2 min-w-0">
                        <p className="min-w-0 text-label-md text-white break-words line-clamp-2 font-bold">{title}</p>
                        {count > 0 && (
                          <span className="badge-pill bg-[color-mix(in_srgb,var(--info)_20%,transparent)] text-[var(--info)] border border-[color-mix(in_srgb,var(--info)_30%,transparent)] shrink-0">
                            <MessageCircle size={10} /> {count}
                          </span>
                        )}
                      </div>
                      <p className="text-label-sm text-[var(--on-surface-variant)]">{expense.category}</p>
                    </div>
                  </div>
                  <div className="text-right shrink-0 ml-auto pl-3 sm:pl-4">
                    <span className="text-label-md text-[var(--on-surface)] font-bold inline-block tabular-nums">
                      {formattedAmount}
                    </span>
                    <p className="text-[11px] text-[var(--outline)] mt-0.5 font-medium">{safeFormatShortDate(expense.date)}</p>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      ) : (
        <div className="py-2 flex items-center justify-center">
          <EmptyState type="transactions" />
        </div>
      )}
    </motion.div>
  );
}
