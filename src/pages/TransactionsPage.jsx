import { useMemo, useState } from 'react';
import { format, isToday, isValid, isYesterday, parseISO } from 'date-fns';
import { Download, MessageCircle, Repeat, Search, SlidersHorizontal, X } from 'lucide-react';
import PageHeader from '../components/shell/PageHeader';
import EmptyState from '../components/shell/EmptyState';
import CategoryIcon from '../components/ui/CategoryIcon';
import { CustomDatePicker, CustomInput, CustomNumberInput, CustomSelect } from '../components/ui/forms';
import {
  formatCurrency,
  formatShortDate,
  getCategoryBadgeStyle,
  getCategoryFilterOptions,
  getLocalDateString,
  isRecurringExpense,
} from '../utils/finance';
import {
  TRANSACTION_SORTS,
  buildTransactionsCsv,
  downloadTextFile,
  filterTransactions,
  sortTransactions,
  summarizeTransactions,
} from '../utils/transactionSearch';

const PAGE_SIZE = 50;
const EMPTY_FILTERS = { query: '', category: 'all', from: '', to: '', min: '', max: '' };
const DATE_SORTS = new Set(['newest', 'oldest']);

function formatDayLabel(dateKey) {
  const parsed = parseISO(dateKey);
  if (!isValid(parsed)) return 'No date';
  if (isToday(parsed)) return 'Today';
  if (isYesterday(parsed)) return 'Yesterday';
  return format(parsed, parsed.getFullYear() === new Date().getFullYear() ? 'EEE, MMM d' : 'EEE, MMM d, yyyy');
}

// Consecutive runs of the same day, so date sorts read as a day-by-day history.
function groupByDay(expenses, dayTotals) {
  const groups = [];
  for (const expense of expenses) {
    const key = String(expense.date || '').slice(0, 10);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(expense);
    else groups.push({ key, label: formatDayLabel(key), total: dayTotals.get(key) || 0, items: [expense] });
  }
  return groups;
}

export default function TransactionsPage({ expenses = [], defaultCurrency = 'NZD', commentCounts = {}, onOpenComments, headerActions }) {
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [sort, setSort] = useState('newest');
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const categoryOptions = useMemo(() => getCategoryFilterOptions(expenses), [expenses]);
  const results = useMemo(
    () => sortTransactions(filterTransactions(expenses, filters), sort),
    [expenses, filters, sort],
  );
  const { count, total } = summarizeTransactions(results);
  const groupedByDay = DATE_SORTS.has(sort);
  const dayTotals = useMemo(() => {
    const totals = new Map();
    for (const expense of results) {
      const key = String(expense.date || '').slice(0, 10);
      totals.set(key, (totals.get(key) || 0) + (Number(expense.amount) || 0));
    }
    return totals;
  }, [results]);
  const visible = results.slice(0, visibleCount);
  const groups = groupedByDay ? groupByDay(visible, dayTotals) : [{ key: 'all', items: visible }];
  const activeFilterCount = ['category', 'from', 'to', 'min', 'max'].filter(
    (key) => filters[key] && filters[key] !== 'all',
  ).length;
  const isFiltered = activeFilterCount > 0 || filters.query.trim() !== '';

  const setFilter = (key, value) => {
    setFilters((current) => ({ ...current, [key]: value }));
    setVisibleCount(PAGE_SIZE);
  };

  const handleExport = () => {
    const csv = buildTransactionsCsv(results, defaultCurrency);
    downloadTextFile(`luminous-transactions-${getLocalDateString()}.csv`, csv);
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        eyebrow="Transactions"
        title="Every expense, searchable"
        description="Find any purchase by what it was, when, or how much, and export what you find."
        actions={
          <>
            {headerActions}
            <button
              type="button"
              onClick={handleExport}
              disabled={results.length === 0}
              className="btn-secondary min-h-[44px] px-4 rounded-xl text-sm"
            >
              <Download size={16} />
              Export CSV
            </button>
          </>
        }
      />

      <section className="glass-card p-4 sm:p-5 space-y-3" aria-label="Search and filters">
        <div className="flex flex-col sm:flex-row gap-3">
          <CustomInput
            className="flex-1"
            icon={Search}
            placeholder="Search descriptions or categories"
            aria-label="Search transactions"
            value={filters.query}
            onChange={(event) => setFilter('query', event.target.value)}
            clearable
          />
          <div className="flex gap-3">
            <CustomSelect
              className="flex-1 sm:w-44"
              ariaLabel="Sort transactions"
              options={TRANSACTION_SORTS}
              value={sort}
              onChange={setSort}
            />
            <button
              type="button"
              onClick={() => setShowMoreFilters((open) => !open)}
              aria-expanded={showMoreFilters}
              aria-controls="transaction-filters"
              className="btn-ghost h-11 px-3.5 rounded-xl text-sm shrink-0"
            >
              <SlidersHorizontal size={16} />
              Filters
              {activeFilterCount > 0 && (
                <span className="ml-0.5 min-w-[20px] h-5 px-1 rounded-full bg-[var(--primary)] text-slate-950 text-[11px] font-bold inline-flex items-center justify-center">
                  {activeFilterCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {showMoreFilters && (
          <div id="transaction-filters" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 pt-1 animate-in">
            <CustomSelect
              label="Category"
              options={categoryOptions}
              value={filters.category}
              onChange={(value) => setFilter('category', value)}
            />
            <CustomDatePicker label="From" placeholder="Any date" value={filters.from} onChange={(value) => setFilter('from', value)} />
            <CustomDatePicker label="To" placeholder="Any date" value={filters.to} onChange={(value) => setFilter('to', value)} />
            <CustomNumberInput
              label="Min amount"
              placeholder="0.00"
              currency={defaultCurrency}
              showStepper={false}
              value={filters.min}
              onChange={(event) => setFilter('min', event.target.value)}
            />
            <CustomNumberInput
              label="Max amount"
              placeholder="Any"
              currency={defaultCurrency}
              showStepper={false}
              value={filters.max}
              onChange={(event) => setFilter('max', event.target.value)}
            />
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--on-surface-variant)]">
          <p aria-live="polite">
            <span className="font-bold text-[var(--on-surface)] tabular-nums">{count}</span> transaction{count === 1 ? '' : 's'}
            {' · '}
            <span className="font-bold text-[var(--on-surface)] tabular-nums">{formatCurrency(total, defaultCurrency)}</span>
          </p>
          {isFiltered && (
            <button
              type="button"
              onClick={() => {
                setFilters(EMPTY_FILTERS);
                setVisibleCount(PAGE_SIZE);
              }}
              className="inline-flex items-center gap-1 min-h-[32px] px-2 rounded-lg font-semibold text-[var(--primary)] hover:bg-white/[0.05]"
            >
              <X size={14} /> Clear filters
            </button>
          )}
        </div>
      </section>

      {results.length === 0 ? (
        <div className="glass-card p-6">
          <EmptyState
            title={isFiltered ? 'Nothing matches these filters' : 'No transactions yet'}
            description={isFiltered ? 'Try a shorter search or widen the date and amount range.' : 'Expenses you add will show up here.'}
          />
        </div>
      ) : (
        <div className="space-y-5">
          {groups.map((group) => (
            <section key={group.key} aria-label={group.label}>
              {group.label && (
                <div className="flex items-baseline justify-between gap-3 px-1 mb-2">
                  <h2 className="text-[11px] font-bold uppercase tracking-wider text-[var(--on-surface-variant)]">{group.label}</h2>
                  <span className="text-xs font-semibold tabular-nums text-[var(--outline)]">
                    {formatCurrency(group.total, defaultCurrency)}
                  </span>
                </div>
              )}
              <ul className="space-y-2">
                {group.items.map((expense) => {
                  const recurring = isRecurringExpense(expense);
                  const comments = commentCounts?.[expense.id] || 0;
                  const title = expense.note || expense.item || expense.category || 'Expense';
                  return (
                    <li key={expense.id}>
                      <button
                        type="button"
                        disabled={recurring || !onOpenComments}
                        onClick={() => onOpenComments?.(expense)}
                        className="card-row w-full min-h-[60px] px-3 sm:px-4 py-2.5 grid grid-cols-[auto_1fr_auto] items-center gap-3 text-left disabled:cursor-default"
                      >
                        <span className="w-9 h-9 rounded-xl bg-[rgba(226,189,107,0.12)] text-[var(--primary)] border border-[rgba(226,189,107,0.25)] flex items-center justify-center shrink-0">
                          <CategoryIcon category={expense.category} size={17} />
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 min-w-0">
                            <p className="text-sm font-bold text-[var(--on-surface)] truncate">{title}</p>
                            {recurring && <Repeat size={13} className="text-[var(--secondary)] shrink-0" aria-label="Subscription" />}
                            {comments > 0 && (
                              <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[var(--tertiary)] shrink-0">
                                <MessageCircle size={12} /> {comments}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex items-center gap-2 text-xs text-[var(--on-surface-variant)]">
                            <span className="px-1.5 py-px rounded-md border text-[11px] font-semibold" style={getCategoryBadgeStyle(expense.category)}>
                              {expense.category}
                            </span>
                            {!groupedByDay && <span>{formatShortDate(expense.date)}</span>}
                          </div>
                        </div>
                        <span className="text-sm sm:text-base font-extrabold tabular-nums text-[var(--on-surface)]">
                          {formatCurrency(expense.amount, defaultCurrency)}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      {results.length > visibleCount && (
        <div className="flex justify-center">
          <button type="button" onClick={() => setVisibleCount((n) => n + PAGE_SIZE)} className="btn-secondary min-h-[44px] px-5 rounded-xl text-sm">
            Show {Math.min(PAGE_SIZE, results.length - visibleCount)} more
          </button>
        </div>
      )}
    </div>
  );
}
