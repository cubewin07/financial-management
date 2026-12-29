import { useState, useMemo } from 'react';
import { endOfMonth, format, parseISO, subDays } from 'date-fns';
import { LayoutGrid, Clock, ListOrdered } from 'lucide-react';
import PageHeader from '../components/shell/PageHeader';
import CardHeader from '../components/ui/CardHeader';
import ChangeBars from '../components/charts/ChangeBars';
import MonthlyHistoryChart from '../components/charts/MonthlyHistoryChart';
import CategoryAnalysisTable from '../components/breakdown/CategoryAnalysisTable';
import DailyTrendChart from '../components/breakdown/DailyTrendChart';
import TopExpensesRow from '../components/breakdown/TopExpensesRow';
import VerdictBlock from '../components/breakdown/VerdictBlock';
import TimePatternVerdict from '../components/breakdown/TimePatternVerdict';
import TransactionVerdict from '../components/breakdown/TransactionVerdict';
import DayOfWeekChart from '../components/breakdown/DayOfWeekChart';
import PeriodSummary from '../components/breakdown/PeriodSummary';
import PurchaseSizes from '../components/breakdown/PurchaseSizes';
import SpendCalendar from '../components/breakdown/SpendCalendar';
import SpendHeatmap from '../components/breakdown/SpendHeatmap';
import TopPlaces from '../components/ui/TopPlaces';
import {
  PERIOD_OPTIONS,
  formatCurrency,
  getCategorySideBySideComparison,
  getChartCategoryBreakdown,
  getDailyTrend,
  getMonthOverMonthDelta,
  getMonthPace,
  getProjectedDailyTrend,
  getDailyBurnRate,
  getFixedVsDiscretionarySplit,
  getExpenseStats,
  getPeriodLabel,
  getLocalDateString,
  normalizeCustomRange,
} from '../utils/finance';
import { getCategoryOutlook, getTopPlaces } from '../utils/insights';
import { getMonthlyHistory } from '../utils/monthReport';
import { getTransactionsPath } from '../utils/transactionSearch';
import { getForecastRecord, getMonthForecast } from '../utils/forecast';
import ForecastRecord from '../components/breakdown/ForecastRecord';
import { CustomSelect, CustomDatePicker } from '../components/ui/forms';

const NO_BILLS = [];
const lastDayOf = (month) => format(endOfMonth(parseISO(`${month}-01`)), 'yyyy-MM-dd');

function SpendingBreakdownPage({
  expenses = [],
  allExpenses = [],
  period = 'current-month',
  summary = { totalSpent: 0, remaining: 0, transactionCount: 0 },
  customRange,
  snapshots = [],
  subscriptions = [],
  plannedBills = NO_BILLS,
  monthBudget = 0,
  currentMonth = getLocalDateString().slice(0, 7),
  categoryLimits: categoryLimitsProp = null,
  onPeriodChange,
  onCustomRangeChange,
  onOpenComments,
  commentCounts,
  onDeleteExpense,
  canDeleteExpense,
  defaultCurrency = 'NZD',
  isLoading = false,
  error = null,
  onSaveCategoryLimits,
}) {
  const [activeTab, setActiveTab] = useState('overview');
  const [selectedCategory, setSelectedCategory] = useState(null);

  const categoryData = useMemo(() => getChartCategoryBreakdown(expenses), [expenses]);
  const activeAllExpenses = allExpenses.length > 0 ? allExpenses : expenses;
  const expenseStats = useMemo(() => getExpenseStats(expenses), [expenses]);

  const categoryLimits = useMemo(() => {
    if (categoryLimitsProp !== null && categoryLimitsProp !== undefined) {
      return categoryLimitsProp;
    }
    if (!snapshots || snapshots.length === 0) return null;
    const currentMonth = getLocalDateString().slice(0, 7);
    const currentSnapshot = snapshots.find((s) => s.month === currentMonth);
    return currentSnapshot?.category_limits || null;
  }, [categoryLimitsProp, snapshots]);

  const burnRate = useMemo(() => getDailyBurnRate(expenses, period, customRange), [expenses, period, customRange]);
  const recurring = useMemo(() => {
    if (period !== 'current-month') return null;
    return getMonthForecast({
      monthExpenses: expenses,
      allExpenses: activeAllExpenses,
      subscriptions,
      plannedBills,
      monthlyBudget: (summary.remaining || 0) + (summary.totalSpent || 0),
    });
  }, [expenses, subscriptions, plannedBills, period, activeAllExpenses, summary.remaining, summary.totalSpent]);

  const history = useMemo(
    () => getMonthlyHistory({ expenses: activeAllExpenses, snapshots, currentMonth, budget: monthBudget }),
    [activeAllExpenses, snapshots, currentMonth, monthBudget],
  );
  // Only useful beside the forecast for the month in progress.
  const forecastRecord = useMemo(
    () =>
      period === 'current-month'
        ? getForecastRecord({ expenses: activeAllExpenses, budgets: Object.fromEntries(history.map((row) => [row.month, row.budget])), budget: monthBudget })
        : null,
    [period, activeAllExpenses, history, monthBudget],
  );
  // The categories that moved most since the same point last month.
  const changes = useMemo(() => {
    if (period !== 'current-month') return [];
    const items = getCategorySideBySideComparison(expenses, period, null, activeAllExpenses);
    if (!items.some((item) => item.prevVal > 0)) return [];
    return items
      .map((item) => ({ name: item.name, change: item.diffVal }))
      .filter((item) => item.change !== 0)
      .sort((a, b) => Math.abs(b.change) - Math.abs(a.change))
      .slice(0, 6)
      .sort((a, b) => b.change - a.change);
  }, [expenses, period, activeAllExpenses]);

  // Where each category usually ends up from here, which only means something for the month in progress.
  const outlook = useMemo(
    () => (period === 'current-month' ? getCategoryOutlook({ monthExpenses: expenses, allExpenses: activeAllExpenses, monthlyBudget: monthBudget }) : null),
    [period, expenses, activeAllExpenses, monthBudget],
  );
  const places = useMemo(
    () => getTopPlaces(selectedCategory ? expenses.filter((e) => (e.category || '').toLowerCase() === selectedCategory.toLowerCase()) : expenses),
    [expenses, selectedCategory],
  );

  // A custom range that is exactly one month highlights that month's bar.
  const selectedMonth =
    period === 'current-month'
      ? currentMonth
      : period === 'custom' &&
          history.some((row) => customRange?.start === `${row.month}-01` && customRange?.end === lastDayOf(row.month))
        ? customRange.start.slice(0, 7)
        : null;
  const handleSelectMonth = (month) => {
    if (month === currentMonth) {
      onPeriodChange?.('current-month');
      return;
    }
    onCustomRangeChange?.({ start: `${month}-01`, end: lastDayOf(month) });
    onPeriodChange?.('custom');
  };

  const { actualTrend, projectedTrend, previousMonthTrend } = useMemo(() => {
    const { actualTrend: rawActual, previousMonthTrend: prevTrend } = getDailyTrend(
      expenses,
      period,
      customRange,
      activeAllExpenses,
    );

    let projected = [];
    if (period === 'current-month') {
      projected = getProjectedDailyTrend(rawActual, recurring);
    }

    // Convert rawActual to cumulative for plotting
    let runningTotal = 0;
    const cumulativeActual = rawActual.map((item) => {
      runningTotal += item.total;
      return {
        ...item,
        total: runningTotal,
      };
    });

    return { actualTrend: cumulativeActual, projectedTrend: projected, previousMonthTrend: prevTrend };
  }, [expenses, period, customRange, activeAllExpenses, recurring]);

  const momDelta = useMemo(() => {
    if (period !== 'current-month') return null;
    return getMonthOverMonthDelta(snapshots, null, activeAllExpenses);
  }, [snapshots, period, activeAllExpenses]);

  const fixedVsDisc = useMemo(() => getFixedVsDiscretionarySplit(expenses), [expenses]);
  const periodLabelText = useMemo(() => getPeriodLabel(period, customRange), [period, customRange]);

  // Compute Monthly Average Spend & limit scaling consistently across multi-month ranges
  const normalizedCustom = useMemo(
    () => (period === 'custom' ? normalizeCustomRange(customRange, activeAllExpenses) : null),
    [period, customRange, activeAllExpenses],
  );

  const monthlyAvgInfo = useMemo(() => {
    let monthsCount = 1;
    if (period === 'last-90-days') {
      monthsCount = 3;
    } else if (period === 'this-year') {
      monthsCount = Math.max(1, new Date().getMonth() + 1);
    } else if (period === 'custom' && normalizedCustom) {
      monthsCount = normalizedCustom.months;
    } else if (period === 'all-time') {
      monthsCount = Math.max(1, snapshots?.length || 1);
    }
    const avg = summary.totalSpent / monthsCount;
    const displayMonths = Math.round(monthsCount * 10) / 10;
    return { avg, monthsCount, displayMonths };
  }, [period, normalizedCustom, snapshots, summary.totalSpent]);

  // How many months of each monthly category limit this period should be measured against.
  const limitMonths = period === 'current-month' ? 1 : monthlyAvgInfo.monthsCount;

  const handleRangeChange = (edge, value) => {
    const next = { ...customRange, [edge]: value };
    // Keep the range valid: moving one end past the other brings the other end along.
    if (next.start && next.end && next.start > next.end) {
      next[edge === 'start' ? 'end' : 'start'] = value;
    }
    onCustomRangeChange?.(next);
  };

  // Day counts should cover the selected period, not just the days that have expenses
  const timePatternRange = useMemo(() => {
    if (period === 'current-month') {
      const today = getLocalDateString();
      return { start: `${today.slice(0, 7)}-01`, end: today };
    }
    if (period === 'last-90-days') {
      const today = getLocalDateString();
      return { start: getLocalDateString(subDays(parseISO(today), 89)), end: today };
    }
    if (period === 'this-year') {
      const today = getLocalDateString();
      return { start: `${today.slice(0, 4)}-01-01`, end: today };
    }
    if (period === 'custom' && normalizedCustom) {
      return {
        start: format(normalizedCustom.start, 'yyyy-MM-dd'),
        end: format(normalizedCustom.end, 'yyyy-MM-dd'),
      };
    }
    return null;
  }, [period, normalizedCustom]);

  const firstExpenseDate = useMemo(
    () => expenses.map((expense) => String(expense?.date || '').slice(0, 10)).filter(Boolean).sort()[0] || getLocalDateString(),
    [expenses],
  );

  const effectiveBudget = Math.round(((summary.remaining || 0) + (summary.totalSpent || 0)) * 100) / 100;

  // Purposeful pacing metrics for card visualizations
  const currentMonthPacing = useMemo(() => {
    const now = new Date();
    const pace = getMonthPace({
      monthlyBudget: effectiveBudget,
      monthSpent: summary.totalSpent,
      now,
      ...recurring,
    });
    const safeAllowance = pace.safeDailyAllowance;
    const largestSharePercent = expenseStats.maxTransaction && summary.totalSpent > 0
      ? Math.round((expenseStats.maxTransaction.amount / summary.totalSpent) * 100)
      : 0;

    return {
      safeAllowance,
      largestSharePercent,
    };
  }, [effectiveBudget, summary.totalSpent, recurring, expenseStats.maxTransaction]);

  const money = (value) => formatCurrency(value, defaultCurrency);

  const isCurrentMonth = period === 'current-month';
  const hasMonthBudget = isCurrentMonth && effectiveBudget > 0;
  let periodFigure = { label: 'Typical expense', value: money(expenseStats.median), note: 'Half cost more, half cost less' };
  if (hasMonthBudget) {
    periodFigure = {
      label: summary.remaining < 0 ? 'Over budget by' : 'Left to spend',
      value: money(Math.abs(summary.remaining)),
      note: `${Math.round((summary.totalSpent / effectiveBudget) * 100)}% of ${money(effectiveBudget)} used`,
      tone: summary.remaining < 0 ? 'text-[var(--error)]' : undefined,
    };
  } else if (isCurrentMonth) {
    periodFigure = { label: 'Left to spend', value: 'No budget set', note: 'Set one in Budget settings' };
  } else if (monthlyAvgInfo.monthsCount > 1) {
    periodFigure = { label: 'Average per month', value: money(monthlyAvgInfo.avg), note: `Over ${monthlyAvgInfo.displayMonths} months` };
  }
  const largest = expenseStats.maxTransaction;
  const summaryFigures = [
    periodFigure,
    {
      label: 'Average per day',
      value: money(burnRate.dailyAvg),
      note: hasMonthBudget ? `${money(currentMonthPacing.safeAllowance)} a day is safe from here` : `Over ${burnRate.daysCovered} days`,
    },
    {
      label: 'Largest expense',
      value: money(largest?.amount || 0),
      note: largest ? `${largest.note || largest.category}, ${currentMonthPacing.largestSharePercent}% of the total` : 'Nothing spent yet',
    },
  ];

  const tabs = [
    { id: 'overview', label: 'Overview', icon: LayoutGrid },
    { id: 'time-patterns', label: 'Patterns', icon: Clock },
    { id: 'transactions', label: 'Purchases and places', short: 'Places', icon: ListOrdered },
  ];

  const handleTabKeyDown = (event, index) => {
    let nextIndex = null;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = tabs.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    const nextTab = tabs[nextIndex];
    setActiveTab(nextTab.id);
    document.getElementById(`breakdown-tab-${nextTab.id}`)?.focus();
  };

  return (
    <div className="space-y-5 sm:space-y-6 pb-20">
      {/* Loading or Sync Error Callout */}
      {isLoading && (
        <div className="p-4 rounded-2xl bg-white/5 border border-white/10 text-xs text-slate-300 flex items-center gap-2">
          <div className="w-4 h-4 rounded-full border-2 border-purple-400 border-t-transparent animate-spin" />
          <span>Updating…</span>
        </div>
      )}
      {error && (
        <div role="alert" className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-300">
          <span>The breakdown didn’t load: {error}</span>
        </div>
      )}

      <PageHeader
        title="Where your money went"
        description={`${periodLabelText}: ${summary.transactionCount} expense${summary.transactionCount === 1 ? '' : 's'} in ${categoryData.length} categor${categoryData.length === 1 ? 'y' : 'ies'}`}
        actions={
          <>
            <CustomSelect
              className="min-w-0 sm:w-48"
              ariaLabel="Period"
              options={PERIOD_OPTIONS.map((opt) => ({ label: opt.label, value: opt.value }))}
              value={period}
              onChange={onPeriodChange}
            />
          {period === 'custom' && (
            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0 sm:w-44 sm:flex-none">
                <CustomDatePicker
                  placeholder="Start"
                  value={customRange?.start || ''}
                  onChange={(val) => handleRangeChange('start', val)}
                />
              </div>
              <span className="text-slate-400 text-sm">to</span>
              <div className="flex-1 min-w-0 sm:w-44 sm:flex-none">
                <CustomDatePicker
                  placeholder="End"
                  value={customRange?.end || ''}
                  onChange={(val) => handleRangeChange('end', val)}
                />
              </div>
            </div>
          )}
          </>
        }
      />

      {/* Interactive Category Filter Banner (Laptop & Mobile) */}
      {selectedCategory && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 p-3.5 rounded-2xl bg-purple-500/15 border border-purple-500/30 text-sm text-[var(--on-surface-variant)]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-purple-400 shrink-0" />
            <span className="min-w-0">
              <strong className="text-[var(--on-surface)] font-bold">{selectedCategory}</strong> selected, {expenses.filter((e) => (e.category || '').toLowerCase() === selectedCategory.toLowerCase()).length} expenses
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
            {activeTab !== 'transactions' && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('transactions');
                  window.scrollTo?.({ top: 0, behavior: 'smooth' });
                }}
                className="min-h-[44px] sm:min-h-0 px-3.5 sm:px-3 py-2 sm:py-1 rounded-xl bg-purple-500/30 hover:bg-purple-500/40 text-white font-semibold transition-colors text-xs cursor-pointer"
              >
                See expenses
              </button>
            )}
            <button
              type="button"
              onClick={() => setSelectedCategory(null)}
              className="min-h-[44px] sm:min-h-0 px-3.5 sm:px-3 py-2 sm:py-1 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold transition-colors text-xs cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      <PeriodSummary
        total={summary.totalSpent}
        delta={momDelta}
        note={`${summary.transactionCount} expense${summary.transactionCount === 1 ? '' : 's'}`}
        split={fixedVsDisc}
        figures={summaryFigures}
        currency={defaultCurrency}
      />

      {/* Navigation View Tabs */}
      <div className="border-b border-white/10">
        <div role="tablist" aria-label="Spending breakdown views" className="grid grid-cols-3 sm:flex sm:items-center sm:gap-2">
          {tabs.map((tab, idx) => {
            const Icon = tab.icon;
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                id={`breakdown-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-controls={`breakdown-panel-${tab.id}`}
                tabIndex={isSelected ? 0 : -1}
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={`min-h-[44px] -mb-px px-2 sm:px-4 text-sm font-semibold border-b-2 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer ${
                  isSelected
                    ? 'border-[var(--primary)] text-[var(--on-surface)]'
                    : 'border-transparent text-[var(--on-surface-variant)] hover:text-[var(--on-surface)]'
                }`}
              >
                <Icon size={16} className="hidden min-[22.5rem]:block shrink-0" aria-hidden="true" />
                <span className="sm:hidden">{tab.short || tab.label}</span>
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab 1: Overview & Categories */}
      {activeTab === 'overview' && (
        <div
          id="breakdown-panel-overview"
          role="tabpanel"
          aria-labelledby="breakdown-tab-overview"
          className="space-y-5 sm:space-y-6"
        >
          {period === 'current-month' && (
            <VerdictBlock
              totalSpent={summary.totalSpent}
              effectiveBudget={effectiveBudget}
              burnRate={burnRate}
              period={period}
              defaultCurrency={defaultCurrency}
              variant="detailed"
              recurring={recurring}
            />
          )}

          <section className="glass-card p-4 sm:p-6" aria-label="Running total">
            <CardHeader
              title="Running total"
              eyebrow={period === 'current-month' ? 'Tap a name to show or hide its line' : 'Spending added up across the period'}
              className="!mb-2"
            />
            <DailyTrendChart
              actualTrend={actualTrend}
              projectedTrend={projectedTrend}
              previousMonthTrend={previousMonthTrend}
              defaultCurrency={defaultCurrency}
              effectiveBudget={effectiveBudget}
              period={period}
              customRange={customRange}
              periodLabel={period === 'current-month' ? 'This month' : 'Spent'}
            />
          </section>

          <div className="grid grid-cols-1 gap-5 sm:gap-6 xl:grid-cols-12 items-start">
            <div className="xl:col-span-7 min-w-0 space-y-5 sm:space-y-6">
              <CategoryAnalysisTable
                expenses={expenses}
                period={period}
                customRange={customRange}
                categoryLimits={categoryLimits}
                allExpenses={activeAllExpenses}
                defaultCurrency={defaultCurrency}
                onSaveCategoryLimits={onSaveCategoryLimits}
                selectedCategory={selectedCategory}
                onSelectCategory={setSelectedCategory}
                limitMonths={limitMonths}
                outlook={outlook}
              />
              <ForecastRecord record={forecastRecord} currency={defaultCurrency} />
            </div>

            <div className="xl:col-span-5 min-w-0 space-y-5 sm:space-y-6">
              <section className="glass-card p-4 sm:p-6" aria-label="Spending by month">
                <CardHeader title="Month by month" eyebrow="The white line is that month’s budget. Pick a bar to open the month" />
                <div className="h-56">
                  <MonthlyHistoryChart
                    data={history}
                    currency={defaultCurrency}
                    selected={selectedMonth}
                    onSelect={handleSelectMonth}
                  />
                </div>
              </section>

              {changes.length > 0 && (
                <section className="glass-card p-4 sm:p-6" aria-label="Biggest changes since last month">
                  <CardHeader title="What changed" eyebrow="Compared with the same point last month" />
                  <ChangeBars items={changes} currency={defaultCurrency} />
                </section>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Time & Day Patterns */}
      {activeTab === 'time-patterns' && (
        <div
          id="breakdown-panel-time-patterns"
          role="tabpanel"
          aria-labelledby="breakdown-tab-time-patterns"
          className="space-y-5 sm:space-y-6"
        >
          <TimePatternVerdict expenses={expenses} defaultCurrency={defaultCurrency} range={timePatternRange} />
          {!selectedMonth && (
            <SpendHeatmap
              expenses={expenses}
              start={timePatternRange?.start || firstExpenseDate}
              end={timePatternRange?.end || getLocalDateString()}
              defaultCurrency={defaultCurrency}
            />
          )}
          <div className={selectedMonth ? 'grid gap-5 sm:gap-6 xl:grid-cols-2' : ''}>
            {selectedMonth && (
              <SpendCalendar
                expenses={expenses}
                defaultCurrency={defaultCurrency}
                month={period === 'current-month' ? undefined : parseISO(`${selectedMonth}-01`)}
              />
            )}
            <DayOfWeekChart
              expenses={expenses}
              defaultCurrency={defaultCurrency}
              period={period}
              customRange={customRange}
              range={timePatternRange}
            />
          </div>
        </div>
      )}

      {/* Tab 3: Top Expenses & Insights */}
      {activeTab === 'transactions' && (
        <div
          id="breakdown-panel-transactions"
          role="tabpanel"
          aria-labelledby="breakdown-tab-transactions"
          className="space-y-5 sm:space-y-6"
        >
          <TransactionVerdict expenses={expenses} defaultCurrency={defaultCurrency} />
          <div className="grid grid-cols-1 gap-5 sm:gap-6 lg:grid-cols-[7fr_5fr] items-start">
            <div className="min-w-0 space-y-5 sm:space-y-6">
            <div className="glass-card p-4 sm:p-6">
              <div className="flex items-center justify-between mb-3 gap-2">
                <h2 className="card-title">Biggest expenses{selectedCategory ? ` in ${selectedCategory}` : ''}</h2>
                {selectedCategory && (
                  <button
                    type="button"
                    onClick={() => setSelectedCategory(null)}
                    className="min-h-[44px] sm:min-h-0 px-2 text-xs text-[var(--primary)] hover:underline shrink-0 cursor-pointer"
                  >
                    Show all
                  </button>
                )}
              </div>
              <TopExpensesRow
                expenses={
                  selectedCategory
                    ? expenses.filter((e) => (e.category || '').toLowerCase() === selectedCategory.toLowerCase())
                    : expenses
                }
                onOpenComments={onOpenComments}
                commentCounts={commentCounts}
                onDeleteExpense={onDeleteExpense}
                canDeleteExpense={canDeleteExpense}
                defaultCurrency={defaultCurrency}
              />
            </div>
              <PurchaseSizes expenses={expenses} defaultCurrency={defaultCurrency} />
            </div>

            <TopPlaces
              places={places}
              limit={10}
              defaultCurrency={defaultCurrency}
              getPath={(place) => getTransactionsPath({ query: place.label, from: timePatternRange?.start, to: timePatternRange?.end })}
            />
          </div>
        </div>
      )}

      {/* Sticky mobile jump chip when a category is selected far down the Overview tab */}
      {selectedCategory && activeTab !== 'transactions' && (
        <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] inset-x-4 z-30 lg:hidden flex items-center justify-between gap-2 px-3.5 py-2 rounded-2xl bg-[#18201c]/95 backdrop-blur-xl border border-purple-400/40 shadow-[0_12px_32px_rgba(0,0,0,0.6)] text-xs">
          <span className="text-purple-100 font-semibold truncate">
            <strong>{selectedCategory}</strong>
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setActiveTab('transactions');
                window.scrollTo?.({ top: 0, behavior: 'smooth' });
              }}
              className="min-h-[44px] px-3 rounded-xl bg-purple-300 hover:bg-purple-200 text-[var(--on-primary)] font-bold cursor-pointer"
            >
              See expenses
            </button>
            <button
              type="button"
              onClick={() => setSelectedCategory(null)}
              aria-label="Clear category filter"
              className="min-h-[44px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 font-semibold cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default SpendingBreakdownPage;
