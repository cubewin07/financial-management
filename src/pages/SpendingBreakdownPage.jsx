import { useState, useMemo } from 'react';
import { format, parseISO, subDays } from 'date-fns';
import { CreditCard, ShieldCheck, Calendar, Zap, PieChart, ArrowUpRight, LayoutGrid, Clock, ListOrdered } from 'lucide-react';
import SummaryMetricCard from '../components/SummaryMetricCard';
import CategoryBarChart from '../components/breakdown/CategoryBarChart';
import CategoryAnalysisTable from '../components/breakdown/CategoryAnalysisTable';
import DailyTrendChart from '../components/breakdown/DailyTrendChart';
import TopExpensesRow from '../components/breakdown/TopExpensesRow';
import VerdictBlock from '../components/breakdown/VerdictBlock';
import TimePatternVerdict from '../components/breakdown/TimePatternVerdict';
import TransactionVerdict from '../components/breakdown/TransactionVerdict';
import DayOfWeekChart from '../components/breakdown/DayOfWeekChart';
import {
  PERIOD_OPTIONS,
  formatCurrency,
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
  getForecastInputs,
} from '../utils/finance';
import { getMonthRecurringBreakdown } from '../utils/subscriptions';
import { CustomSelect, CustomDatePicker } from '../components/ui/forms';

function SpendingBreakdownPage({
  expenses = [],
  allExpenses = [],
  period = 'current-month',
  summary = { totalSpent: 0, remaining: 0, transactionCount: 0 },
  customRange,
  snapshots = [],
  subscriptions = [],
  categoryLimits: categoryLimitsProp = null,
  onBack,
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
  const recurring = useMemo(
    () =>
      period === 'current-month'
        ? {
            ...getMonthRecurringBreakdown(expenses, subscriptions),
            ...getForecastInputs({
              monthExpenses: expenses,
              allExpenses: activeAllExpenses,
              monthlyBudget: (summary.remaining || 0) + (summary.totalSpent || 0),
            }),
          }
        : null,
    [expenses, subscriptions, period, activeAllExpenses, summary.remaining, summary.totalSpent],
  );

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
      monthsCount = Math.max(1, normalizedCustom.diffDays / 30);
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

  const effectiveBudget = Math.round(((summary.remaining || 0) + (summary.totalSpent || 0)) * 100) / 100;

  // Purposeful pacing metrics for card visualizations
  const currentMonthPacing = useMemo(() => {
    const now = new Date();
    const pace = getMonthPace({
      monthlyBudget: effectiveBudget,
      monthSpent: summary.totalSpent,
      now,
      recurringSpent: recurring?.recurringSpent,
      upcomingRecurring: recurring?.upcomingRecurring,
      oneOffSpent: recurring?.oneOffSpent,
      historicalDailyAvg: recurring?.historicalDailyAvg ?? null,
    });
    const safeAllowance = pace.safeDailyAllowance;
    const isBurnUnderSafe = effectiveBudget > 0 ? !pace.isPacingOver : true;
    const remainingPercent = effectiveBudget > 0
      ? Math.max(0, Math.round(((summary.remaining || 0) / effectiveBudget) * 100))
      : 0;
    const largestSharePercent = expenseStats.maxTransaction && summary.totalSpent > 0
      ? Math.round((expenseStats.maxTransaction.amount / summary.totalSpent) * 100)
      : 0;

    return {
      daysInMonth: pace.daysInMonth,
      currentDay: pace.currentDay,
      daysRemaining: pace.daysRemaining,
      safeAllowance,
      isBurnUnderSafe,
      remainingPercent,
      largestSharePercent,
    };
  }, [effectiveBudget, summary.remaining, summary.totalSpent, recurring, expenseStats.maxTransaction]);

  const tabs = [
    { id: 'overview', label: 'Overview & Categories', short: 'Overview', icon: LayoutGrid },
    { id: 'time-patterns', label: 'Time & Day Patterns', short: 'Patterns', icon: Clock },
    { id: 'transactions', label: 'Top Expenses & Insights', short: 'Top spend', icon: ListOrdered },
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
          <span>Updating spending analytics...</span>
        </div>
      )}
      {error && (
        <div role="alert" className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-300">
          <span>Error loading breakdown: {error}</span>
        </div>
      )}

      {/* Header & Controls */}
      <div className="flex flex-col gap-3 sm:gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="text-sm text-[var(--primary)] hover:underline mb-1 xl:hidden flex w-fit items-center gap-1 font-medium min-h-[44px] py-2 px-1 -ml-1 cursor-pointer"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m15 18-6-6 6-6" />
            </svg>
            Back
          </button>
          <p className="page-eyebrow">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary)]" aria-hidden="true" />
            Spending breakdown
          </p>
          <h2 className="page-title mt-1.5">Where your money went</h2>
          <p className="page-lede mt-1.5">
            {periodLabelText} • {summary.transactionCount} transactions across {categoryData.length} categories
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
          <button
            type="button"
            onClick={onBack}
            className="btn-secondary hidden xl:inline-flex h-11 px-4 rounded-xl text-sm"
          >
            Back to dashboard
          </button>

          <div className="w-full sm:w-48">
            <CustomSelect
              options={PERIOD_OPTIONS.map((opt) => ({ label: opt.label, value: opt.value }))}
              value={period}
              onChange={onPeriodChange}
            />
          </div>

          {period === 'custom' && (
            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0 sm:w-36 sm:flex-none">
                <CustomDatePicker
                  placeholder="Start"
                  value={customRange?.start || ''}
                  onChange={(val) => handleRangeChange('start', val)}
                />
              </div>
              <span className="text-slate-400 text-sm">to</span>
              <div className="flex-1 min-w-0 sm:w-36 sm:flex-none">
                <CustomDatePicker
                  placeholder="End"
                  value={customRange?.end || ''}
                  onChange={(val) => handleRangeChange('end', val)}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Interactive Category Filter Banner (Laptop & Mobile) */}
      {selectedCategory && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 p-3.5 rounded-2xl bg-purple-500/15 border border-purple-500/30 text-xs text-purple-200 animate-in fade-in shadow-md">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-purple-400 shrink-0" />
            <span className="min-w-0">
              <strong className="text-white font-bold">{selectedCategory}</strong> selected for Top Expenses ({expenses.filter((e) => (e.category || '').toLowerCase() === selectedCategory.toLowerCase()).length} transactions)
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
                View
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

      {/* Tiered Metrics Section: Primary Hero Metrics */}
      <div className="space-y-2.5 sm:space-y-3">
        {/* Tier 1: Core Primary Metrics (2 Columns) */}
        <div className="grid gap-2.5 sm:gap-3 grid-cols-2">
          <SummaryMetricCard
            featured={true}
            variant="cyan"
            icon={CreditCard}
            label="Total Spent"
            value={formatCurrency(summary.totalSpent, defaultCurrency)}
            delta={momDelta ? `${momDelta.isIncrease ? '+' : ''}${momDelta.percent}% vs last month` : undefined}
            invertDeltaColor={true}
            hint={`${summary.transactionCount} transactions recorded`}
          />

          {period === 'current-month' ? (
            <SummaryMetricCard
              featured={true}
              variant={effectiveBudget <= 0 ? 'sky' : summary.remaining < 0 ? 'rose' : 'emerald'}
              icon={ShieldCheck}
              circularGauge={{
                percent: effectiveBudget <= 0 ? 0 : currentMonthPacing.remainingPercent,
                color:
                  effectiveBudget <= 0
                    ? 'text-slate-400'
                    : summary.remaining < 0
                      ? 'text-rose-400'
                      : currentMonthPacing.remainingPercent < 20
                        ? 'text-amber-400'
                        : 'text-emerald-400',
                label:
                  effectiveBudget <= 0
                    ? '—'
                    : summary.remaining < 0
                      ? '0%'
                      : `${currentMonthPacing.remainingPercent}%`,
              }}
              label="Budget Remaining"
              value={formatCurrency(summary.remaining, defaultCurrency)}
              statusBadge={
                effectiveBudget <= 0
                  ? { text: 'No Budget Set', color: 'bg-white/5 text-slate-300 border-white/15' }
                  : summary.remaining < 0
                    ? { text: 'Over Budget', color: 'bg-rose-500/20 text-rose-300 border-rose-500/30' }
                    : { text: 'Within Budget', color: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' }
              }
              hint={effectiveBudget > 0 ? `${Math.round((summary.totalSpent / effectiveBudget) * 100)}% used of ${formatCurrency(effectiveBudget, defaultCurrency)} limit` : undefined}
            />
          ) : (
            <SummaryMetricCard
              featured={true}
              variant="sky"
              icon={Calendar}
              label="Monthly Average"
              value={`${formatCurrency(monthlyAvgInfo.avg, defaultCurrency)} / mo`}
              hint={`Averaged across ${monthlyAvgInfo.displayMonths} month${monthlyAvgInfo.displayMonths === 1 ? '' : 's'}`}
            />
          )}
        </div>

        {/* Tier 2: Secondary Supporting Metrics (3 Columns) */}
        <div className="grid gap-2 sm:gap-3 grid-cols-2 sm:grid-cols-3">
          <SummaryMetricCard
            variant="amber"
            icon={Zap}
            label="Daily Burn Rate"
            value={`${formatCurrency(burnRate.dailyAvg, defaultCurrency)}`}
            statusBadge={
              period === 'current-month' && effectiveBudget > 0
                ? {
                    text: currentMonthPacing.isBurnUnderSafe ? 'Safe Pace' : 'High Pace',
                    color: currentMonthPacing.isBurnUnderSafe
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : 'bg-amber-500/15 text-amber-300 border-amber-500/30',
                  }
                : undefined
            }
            hint={
              period === 'current-month' && effectiveBudget > 0
                ? `Cap: ${formatCurrency(currentMonthPacing.safeAllowance, defaultCurrency)}/d (${burnRate.daysCovered}d avg)`
                : `Avg across ${burnRate.daysCovered} days`
            }
          />

          <SummaryMetricCard
            variant="purple"
            icon={PieChart}
            label="Fixed vs Discretionary"
            value={`${fixedVsDisc.fixedPercent}% Fixed`}
            segmentedRatio={{
              segments: [
                {
                  label: 'Fixed',
                  percent: fixedVsDisc.fixedPercent,
                  bgColor: 'bg-purple-500',
                  dotColor: 'bg-purple-400',
                  amount: formatCurrency(fixedVsDisc.fixedTotal, defaultCurrency),
                },
                {
                  label: 'Flex',
                  percent: fixedVsDisc.discretionaryPercent,
                  bgColor: 'bg-teal-400',
                  dotColor: 'bg-teal-300',
                  amount: formatCurrency(fixedVsDisc.discretionaryTotal, defaultCurrency),
                },
              ],
            }}
            hint={`Fixed: ${formatCurrency(fixedVsDisc.fixedTotal, defaultCurrency)} • Flex: ${formatCurrency(fixedVsDisc.discretionaryTotal, defaultCurrency)}`}
          />

          <div className="col-span-2 sm:col-span-1 h-full">
            <SummaryMetricCard
              variant="sky"
              icon={ArrowUpRight}
              label="Largest Transaction"
              value={formatCurrency(expenseStats.maxTransaction?.amount || 0, defaultCurrency)}
              statusBadge={
                expenseStats.maxTransaction && summary.totalSpent > 0
                  ? {
                      text: `${currentMonthPacing.largestSharePercent}% of total`,
                      color: 'bg-sky-500/15 text-sky-300 border-sky-500/30 font-semibold',
                    }
                  : undefined
              }
              hint={
                expenseStats.maxTransaction
                  ? `${expenseStats.maxTransaction.category}${expenseStats.maxTransaction.note ? ` • ${expenseStats.maxTransaction.note}` : ''}`
                  : `Median: ${formatCurrency(expenseStats.median, defaultCurrency)}`
              }
            />
          </div>
        </div>
      </div>

      {/* Navigation View Tabs */}
      <div className="border-b border-white/10 pb-1">
        <div role="tablist" aria-label="Spending breakdown views" className="grid grid-cols-3 gap-1.5 sm:flex sm:items-center sm:gap-2 sm:overflow-x-auto hide-scrollbar">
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
                className={`min-h-[44px] sm:min-h-0 px-2 sm:px-4 py-2 sm:py-2.5 rounded-xl font-semibold text-xs sm:text-sm transition-all inline-flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 shrink-0 cursor-pointer ${
                  isSelected
                    ? 'bg-purple-500/25 text-purple-100 border border-purple-500/40 shadow-lg shadow-purple-500/15'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                }`}
              >
                <Icon size={16} />
                <span className="sm:hidden">{tab.short}</span>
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
          className="space-y-5 sm:space-y-6 animate-in fade-in duration-300"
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

          {/* Daily Cumulative Trend Chart */}
          <div className="glass-card p-4 sm:p-6">
            <h2 className="text-headline-md font-headline-md text-[var(--on-surface)] mb-1">
              Daily Cumulative Trend
            </h2>
            <p className="text-xs text-[var(--on-surface-variant)] mb-4">
              {period === 'current-month'
                ? 'Compare cumulative spending trajectory against past month pace'
                : 'Cumulative spending across the selected period'}
            </p>
            <DailyTrendChart
              actualTrend={actualTrend}
              projectedTrend={projectedTrend}
              previousMonthTrend={previousMonthTrend}
              defaultCurrency={defaultCurrency}
              effectiveBudget={effectiveBudget}
              period={period}
              customRange={customRange}
              periodLabel={period === 'current-month' ? 'This Month' : 'Spending'}
            />
          </div>

          {/* Consolidated Category Analysis Table & Category Bar Chart Grid */}
          <div className="grid gap-5 sm:gap-6 xl:grid-cols-12">
            <div className="xl:col-span-7 min-w-0">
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
              />
            </div>

            <div className="xl:col-span-5 glass-card p-4 sm:p-6 flex flex-col justify-between min-w-0">
              <div>
                <h2 className="text-headline-md font-headline-md text-[var(--on-surface)] mb-1">
                  Category Spending Distribution
                </h2>
                <p className="text-xs text-[var(--on-surface-variant)] mb-4">
                  Visual proportion across spending categories
                </p>
              </div>
              <CategoryBarChart data={categoryData} categoryLimits={categoryLimits} defaultCurrency={defaultCurrency} limitMonths={limitMonths} />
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
          className="space-y-5 sm:space-y-6 animate-in fade-in duration-300"
        >
          <TimePatternVerdict expenses={expenses} defaultCurrency={defaultCurrency} range={timePatternRange} />
          <DayOfWeekChart expenses={expenses} defaultCurrency={defaultCurrency} period={period} customRange={customRange} />
        </div>
      )}

      {/* Tab 3: Top Expenses & Insights */}
      {activeTab === 'transactions' && (
        <div
          id="breakdown-panel-transactions"
          role="tabpanel"
          aria-labelledby="breakdown-tab-transactions"
          className="space-y-5 sm:space-y-6 animate-in fade-in duration-300"
        >
          <div className="grid gap-5 sm:gap-6 lg:grid-cols-2">
            <div className="glass-card p-4 sm:p-6 flex flex-col justify-between min-w-0">
              <div className="flex items-center justify-between mb-3 gap-2">
                <h2 className="text-headline-md font-headline-md text-[var(--on-surface)] truncate">
                  Top Expenses {selectedCategory ? `(${selectedCategory})` : ''}
                </h2>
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

            <TransactionVerdict expenses={expenses} defaultCurrency={defaultCurrency} />
          </div>
        </div>
      )}

      {/* Sticky mobile jump chip when a category is selected far down the Overview tab */}
      {selectedCategory && activeTab !== 'transactions' && (
        <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] inset-x-4 z-30 lg:hidden flex items-center justify-between gap-2 px-3.5 py-2 rounded-2xl bg-[#18201c]/95 backdrop-blur-xl border border-purple-400/40 shadow-[0_12px_32px_rgba(0,0,0,0.6)] text-xs">
          <span className="text-purple-100 font-semibold truncate">
            Filtered: <strong className="text-white">{selectedCategory}</strong>
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setActiveTab('transactions');
                window.scrollTo?.({ top: 0, behavior: 'smooth' });
              }}
              className="min-h-[44px] px-3 rounded-xl bg-purple-500 hover:bg-purple-400 text-white font-bold cursor-pointer"
            >
              View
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
