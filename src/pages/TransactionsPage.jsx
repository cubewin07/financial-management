import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigationType, useSearchParams } from 'react-router-dom';
import { format, isToday, isValid, isYesterday, parseISO } from 'date-fns';
import { ChevronDown, Download, MessageCircle, Repeat, Search, SlidersHorizontal, X } from 'lucide-react';
import PageHeader from '../components/shell/PageHeader';
import EmptyState from '../components/shell/EmptyState';
import MonthlyHistoryChart from '../components/charts/MonthlyHistoryChart';
import { CategoryTile } from '../components/ui/CategoryIcon';
import { CustomDatePicker, CustomInput, CustomNumberInput, CustomSelect } from '../components/ui/forms';
import {
  formatCurrency,
  formatMonthLabel,
  formatShortDate,
  getChartCategoryBreakdown,
  getCategoryFilterOptions,
  getExpenseStats,
  getLocalDateString,
  isRecurringExpense,
} from '../utils/finance';
import { getMonthlyHistory } from '../utils/monthReport';
import {
  EMPTY_TRANSACTION_FILTERS,
  TRANSACTION_SORTS,
  buildTransactionsCsv,
  downloadTextFile,
  filterTransactions,
  getMonthDateRange,
  getMonthOfDateRange,
  readTransactionFilters,
  sortTransactions,
  summarizeTransactions,
  writeTransactionFilters,
} from '../utils/transactionSearch';
import FitAmount from '../components/ui/FitAmount';
import TopPlaces from '../components/ui/TopPlaces';
import { getTopPlaces } from '../utils/insights';

const PAGE_SIZE = 50;
const ANY_DATE = { from: '', to: '' };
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
  // Filters are copied to the address, so other pages can link to a view and a reload keeps it. The fields
  // read from state, because the address updates a moment after each keystroke.
  const [searchParams, setSearchParams] = useSearchParams();
  const [filters, setFilters] = useState(() => readTransactionFilters(searchParams));
  const { key: locationKey } = useLocation();
  const navigationType = useNavigationType();
  useEffect(() => {
    // Our own updates replace the address; anything else is a link or Back, which sets the filters.
    if (navigationType !== 'REPLACE') setFilters(readTransactionFilters(searchParams));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per navigation
  }, [locationKey]);
  const [sort, setSort] = useState('newest');
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const [showPlaces, setShowPlaces] = useState(false); // phones and tablets; wide screens always show them
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const categoryOptions = useMemo(() => getCategoryFilterOptions(expenses), [expenses]);
  const results = useMemo(
    () => sortTransactions(filterTransactions(expenses, filters), sort),
    [expenses, filters, sort],
  );
  const { count, total } = summarizeTransactions(results);
  const stats = useMemo(() => getExpenseStats(results), [results]);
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

  const updateFilters = (changes) => {
    const next = { ...filters, ...changes };
    setFilters(next);
    setSearchParams(writeTransactionFilters(next), { replace: true });
    setVisibleCount(PAGE_SIZE);
  };
  const setFilter = (key, value) => updateFilters({ [key]: value });

  // Each part of the summary ignores its own filter, so the other months and categories stay in view.
  const history = useMemo(
    () =>
      getMonthlyHistory({
        expenses: filterTransactions(expenses, { ...filters, ...ANY_DATE }),
        currentMonth: getLocalDateString().slice(0, 7),
      }),
    [expenses, filters],
  );
  const categories = useMemo(
    () => getChartCategoryBreakdown(filterTransactions(expenses, { ...filters, category: 'all' })),
    [expenses, filters],
  );
  // Ignores the search text for the same reason: picking a place searches for it.
  const places = useMemo(() => getTopPlaces(filterTransactions(expenses, { ...filters, query: '' })), [expenses, filters]);
  const finishedMonths = history.filter((month) => !month.isCurrent);
  const monthlyAverage = finishedMonths.length > 1 ? finishedMonths.reduce((sum, month) => sum + month.spent, 0) / finishedMonths.length : null;
  const selectedMonth = getMonthOfDateRange(filters.from, filters.to);
  const money = (value) => formatCurrency(value, defaultCurrency);
  const dateLabel = selectedMonth
    ? formatMonthLabel(selectedMonth)
    : filters.from && filters.to
      ? `${formatDayLabel(filters.from)} to ${formatDayLabel(filters.to)}`
      : filters.from
        ? `From ${formatDayLabel(filters.from)}`
        : filters.to
          ? `Up to ${formatDayLabel(filters.to)}`
          : null;
  const amountLabel =
    filters.min && filters.max
      ? `${money(filters.min)} to ${money(filters.max)}`
      : filters.min
        ? `${money(filters.min)} or more`
        : filters.max
          ? `${money(filters.max)} or less`
          : null;
  const activeFilters = [
    filters.query.trim() && { label: `“${filters.query.trim()}”`, clear: { query: '' } },
    dateLabel && { label: dateLabel, clear: ANY_DATE },
    filters.category !== 'all' && { label: filters.category, clear: { category: 'all' } },
    amountLabel && { label: amountLabel, clear: { min: '', max: '' } },
  ].filter(Boolean);
  const isFiltered = activeFilters.length > 0;
  // The search box shows its own text, so the badge counts only what the panel below it sets.
  const panelFilterCount = activeFilters.length - (filters.query.trim() ? 1 : 0);

  const handleExport = () => {
    const csv = buildTransactionsCsv(results, defaultCurrency);
    downloadTextFile(`luminous-transactions-${getLocalDateString()}.csv`, csv);
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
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
            placeholder="Name or category"
            aria-label="Search transactions"
            value={filters.query}
            onChange={(event) => setFilter('query', event.target.value)}
            clearable
          />
          <div className="flex flex-wrap gap-3">
            <CustomSelect
              className="flex-[1_1_8rem] sm:w-44"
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
              {panelFilterCount > 0 && (
                <span className="ml-0.5 min-w-[20px] h-5 px-1 rounded-full bg-[var(--primary)] text-slate-950 text-[11px] font-bold inline-flex items-center justify-center">
                  {panelFilterCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {showMoreFilters && (
          <div id="transaction-filters" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5 pt-1 animate-in">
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

        {isFiltered && (
          <div className="flex flex-wrap items-center gap-2">
            {activeFilters.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => updateFilters(item.clear)}
                aria-label={`Remove filter ${item.label}`}
                className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[32px] max-w-full pl-3 pr-2 rounded-full bg-[rgba(226,189,107,0.14)] text-xs font-semibold text-[var(--primary)] hover:bg-[rgba(226,189,107,0.22)]"
              >
                <span className="truncate">{item.label}</span> <X size={13} aria-hidden="true" className="shrink-0" />
              </button>
            ))}
            {activeFilters.length > 1 && (
              <button
                type="button"
                onClick={() => updateFilters(EMPTY_TRANSACTION_FILTERS)}
                className="min-h-[44px] sm:min-h-[32px] px-2 rounded-lg text-xs font-semibold text-[var(--on-surface-variant)] hover:text-[var(--on-surface)] hover:bg-white/[0.05]"
              >
                Clear all
              </button>
            )}
          </div>
        )}
      </section>

      {expenses.length > 0 && (
        <section className="glass-card p-4 sm:p-6" aria-label="Summary of these transactions">
          <div className="grid grid-cols-1 gap-5 lg:gap-8 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)]">
            <div className="min-w-0">
              <h2 className="stat-label">{isFiltered ? 'Matching these filters' : 'All spending'}</h2>
              <p aria-live="polite">
                <span className="block mt-1 text-3xl sm:text-4xl font-bold tracking-tight tabular-nums leading-none text-[var(--on-surface)]">
                  <FitAmount>{money(total)}</FitAmount>
                </span>
                <span className="block mt-2 text-sm text-[var(--on-surface-variant)]">
                  {count} transaction{count === 1 ? '' : 's'}
                </span>
              </p>
              {count > 1 && (
                <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-3">
                  <div>
                    <dt className="stat-label">Typical</dt>
                    <dd className="text-base font-bold tabular-nums text-[var(--on-surface)]">{money(stats.median)}</dd>
                  </div>
                  <div>
                    <dt className="stat-label">Largest</dt>
                    <dd className="text-base font-bold tabular-nums text-[var(--on-surface)]">{money(stats.maxTransaction?.amount || 0)}</dd>
                  </div>
                  {monthlyAverage !== null && (
                    <div>
                      <dt className="stat-label">Average a month</dt>
                      <dd className="text-base font-bold tabular-nums text-[var(--on-surface)]">{money(monthlyAverage)}</dd>
                    </div>
                  )}
                </dl>
              )}
            </div>
            {history.length > 1 && (
              <div className="min-w-0">
                <p className="text-xs text-[var(--on-surface-variant)] mb-1">
                  {history.length === 12 ? 'Last 12 months' : 'By month'}. Pick a bar to see only that month
                </p>
                <div className="h-36">
                  <MonthlyHistoryChart
                    data={history}
                    currency={defaultCurrency}
                    selected={selectedMonth}
                    onSelect={(month) => updateFilters(month === selectedMonth ? ANY_DATE : getMonthDateRange(month))}
                  />
                </div>
              </div>
            )}
          </div>

          {categories.length > 1 && (
            <div className="mt-5 pt-5 border-t border-[var(--rule)]">
              <div className="flex gap-0.5 h-2.5 rounded-full overflow-hidden" aria-hidden="true">
                {categories.map((item) => (
                  <div
                    key={item.name}
                    title={`${item.name}: ${money(item.value)}`}
                    className={filters.category !== 'all' && filters.category !== item.name ? 'opacity-30' : undefined}
                    style={{ flexGrow: item.value, flexBasis: 0, backgroundColor: item.color }}
                  />
                ))}
              </div>
              <div className="mt-2 sm:mt-3 -mx-4 px-2 sm:-mx-2 sm:px-0 flex sm:flex-wrap overflow-x-auto hide-scrollbar" role="group" aria-label="Filter by category">
                {categories.map((item) => {
                  const selected = filters.category === item.name;
                  return (
                    <button
                      key={item.name}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setFilter('category', selected ? 'all' : item.name)}
                      className={`inline-flex items-center gap-2 shrink-0 min-h-[44px] sm:min-h-[32px] px-2 rounded-lg text-xs hover:bg-white/[0.05] ${selected ? 'bg-white/[0.08]' : ''}`}
                    >
                      <span className="w-2.5 h-2.5 rounded-[3px] shrink-0" style={{ backgroundColor: item.color }} aria-hidden="true" />
                      <span className="text-[var(--on-surface-variant)]">{item.name}</span>
                      <span className="font-semibold tabular-nums text-[var(--on-surface)]">{money(item.value)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {results.length === 0 ? (
        <div className="glass-card p-6">
          <EmptyState
            title={isFiltered ? 'Nothing matches these filters' : 'No transactions yet'}
            description={isFiltered ? 'Try a shorter search or widen the date and amount range.' : 'Expenses you add will show up here.'}
          />
        </div>
      ) : (
        <div className="xl:grid xl:grid-cols-[minmax(0,8fr)_minmax(0,4fr)] xl:gap-6 items-start">
        <div className="xl:hidden mb-5">
          <button
            type="button"
            aria-expanded={showPlaces}
            onClick={() => setShowPlaces((open) => !open)}
            className="btn-secondary w-full min-h-[44px] px-4 rounded-xl text-sm justify-between"
          >
            Top places
            <ChevronDown size={16} aria-hidden="true" className={`transition-transform ${showPlaces ? 'rotate-180' : ''}`} />
          </button>
          {showPlaces && (
            <TopPlaces className="mt-2" places={places} limit={6} defaultCurrency={defaultCurrency} selected={filters.query} onSelect={(query) => setFilter('query', query)} />
          )}
        </div>
        <div className="space-y-5 min-w-0">
          {groups.map((group) => (
            <section key={group.key} aria-label={group.label}>
              {group.label && (
                <div className="flex items-baseline justify-between gap-3 px-1 mb-2">
                  <h2 className="text-sm font-semibold text-[var(--on-surface)]">{group.label}</h2>
                  <span className="text-sm tabular-nums text-[var(--on-surface-variant)]">
                    {formatCurrency(group.total, defaultCurrency)}
                  </span>
                </div>
              )}
              <ul className="glass-card ruled-list px-3 sm:px-5">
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
                        className="w-full min-h-[60px] py-2.5 grid grid-cols-[auto_minmax(0,1fr)_auto] max-[18rem]:grid-cols-[auto_minmax(0,1fr)] items-center gap-3 text-left rounded-lg enabled:hover:bg-white/[0.03] disabled:cursor-default"
                      >
                        <CategoryTile category={expense.category} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 min-w-0">
                            <p className="min-w-0 text-sm font-semibold text-[var(--on-surface)] break-words line-clamp-3">{title}</p>
                            {recurring && <Repeat size={13} className="text-[var(--secondary)] shrink-0" aria-label="Subscription" />}
                            {comments > 0 && (
                              <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[var(--info)] shrink-0">
                                <MessageCircle size={12} /> {comments}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex items-center gap-2 text-xs text-[var(--on-surface-variant)]">
                            <span>{groupedByDay ? expense.category : `${expense.category}, ${formatShortDate(expense.date)}`}</span>
                          </div>
                        </div>
                        <span className="max-[18rem]:col-start-2 text-sm sm:text-base font-bold tabular-nums text-[var(--on-surface)]">
                          {formatCurrency(expense.amount, defaultCurrency)}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          {results.length > visibleCount && (
            <div className="flex justify-center">
              <button type="button" onClick={() => setVisibleCount((n) => n + PAGE_SIZE)} className="btn-secondary min-h-[44px] px-5 rounded-xl text-sm">
                Show {Math.min(PAGE_SIZE, results.length - visibleCount)} more
              </button>
            </div>
          )}
        </div>
        <aside className="hidden xl:block sticky top-24">
          <TopPlaces places={places} limit={6} defaultCurrency={defaultCurrency} selected={filters.query} onSelect={(query) => setFilter('query', query)} />
        </aside>
        </div>
      )}
    </div>
  );
}
